package com.ahmetefe.lumen.reading

import org.json.JSONArray
import org.json.JSONObject

/**
 * Translation of reading-mode paragraphs, the way the web app's translate.js does it: paragraphs go in numbered groups of
 * about 1700 characters, the reply must hold exactly as many strings as were sent (otherwise once more, then the group as one
 * block). Through the Efai proxy (the Groq key never touches the phone).
 */
object Translate {
    /** language code, its own name, its English name (for the instruction) */
    val LANGS = listOf(Triple("tr", "Türkçe", "Turkish"), Triple("en", "English", "English"), Triple("de", "Deutsch", "German"), Triple("fr", "Français", "French"), Triple("es", "Español", "Spanish"),
        Triple("it", "Italiano", "Italian"), Triple("pt", "Português", "Portuguese"), Triple("ru", "Русский", "Russian"), Triple("ar", "العربية", "Arabic"), Triple("zh", "中文", "Chinese (Simplified)"),
        Triple("ja", "日本語", "Japanese"), Triple("ko", "한국어", "Korean"), Triple("hi", "हिन्दी", "Hindi"), Triple("nl", "Nederlands", "Dutch"))
    fun system(lang: String) = "You are a professional translator. Translate every numbered paragraph into $lang. Keep the meaning, tone, names, numbers, units, formulas and list markers; do not summarise, explain or add anything. Reply with ONLY JSON {\"t\":[\"...\",\"...\"]} with exactly as many strings as paragraphs, in the same order."
    fun blockSystem(lang: String) = "Translate the user's text into $lang. Keep names, numbers and formulas. Reply with the translation only."
    /** indices of paragraphs in groups of at most ~1700 characters */
    fun groups(paras: List<String>): List<List<Int>> { val g = ArrayList<List<Int>>(); var cur = ArrayList<Int>(); var n = 0
        paras.forEachIndexed { i, p -> if (cur.isNotEmpty() && n + p.length > 1700) { g.add(cur); cur = ArrayList(); n = 0 }; cur.add(i); n += p.length }; if (cur.isNotEmpty()) g.add(cur); return g }
    fun request(paras: List<String>) = JSONObject().put("p", JSONArray(paras)).toString()
    fun maxTokens(chars: Int, block: Boolean) = minOf(1500, Math.round(chars / (if (block) 2.0 else 2.2)).toInt() + 250)
    /** the strings of a reply when there are exactly [n] of them (with the web app's JSON repair), else null */
    fun parse(reply: String, n: Int): List<String>? {
        val j = parseJson(reply) ?: return null; val t = j.optJSONArray("t") ?: return null
        if (t.length() != n) return null; val out = ArrayList<String>(); for (i in 0 until n) { val v = t.opt(i); if (v !is String) return null; out.add(v) }; return out
    }
    /** a block reply split back into [n] paragraphs when it has that many, else all in the first */
    fun splitBlock(reply: String, n: Int): List<String> { val parts = reply.split(Regex("\\n{2,}")); return if (parts.size == n) parts else listOf(reply) + List(n - 1) { "" } }
    /** a single paragraph whose reply was not JSON: the reply with any JSON shell stripped */
    fun loose(reply: String) = reply.replace(Regex("^\\{?\\s*\"t\"\\s*:\\s*\\[?\\s*\"?|\"?\\s*\\]?\\s*\\}?$"), "")

    /**
     * Translates [texts] into the language named [lang] (English name) with [client], group by group; [onGroup] gets each group's
     * paragraph indices and translations as they arrive. A group whose reply has the wrong number of strings is asked once more,
     * then sent as one block.
     */
    fun run(client: com.ahmetefe.lumen.efai.EfaiClient, texts: List<String>, lang: String, model: String, installId: String, version: String, cancelled: () -> Boolean,
            onProgress: (Int, Int) -> Unit = { _, _ -> }, onGroup: (List<Int>, List<String>) -> Unit) {
        val gs = groups(texts)
        for ((gi, g) in gs.withIndex()) {
            if (cancelled()) return; onProgress(gi + 1, gs.size)
            val part = g.map { texts[it] }; val chars = part.sumOf { it.length }; var got: List<String>? = null
            for (t in 0 until 2) { if (got != null) break
                val reply = client.groq(model, system(lang), listOf(com.ahmetefe.lumen.efai.EfaiClient.Msg("user", request(part))), installId, version, maxTokens(chars, false), 0.1, if (model.endsWith("120b")) "medium" else "low", cancelled)
                got = parse(reply, part.size) ?: if (t == 1 && part.size == 1) listOf(loose(reply)) else null }
            val out = got ?: splitBlock(client.groq(model, blockSystem(lang), listOf(com.ahmetefe.lumen.efai.EfaiClient.Msg("user", part.joinToString("\n\n"))), installId, version, maxTokens(chars, true), 0.1, "low", cancelled), part.size)
            onGroup(g, out.map { it.trim() })
        }
    }

    /** StudyCore.parseJson: the first {...} in a reply, repaired when a model cut it short or left a trailing comma */
    fun parseJson(text: String?): JSONObject? {
        if (text.isNullOrEmpty()) return null; val a = text.indexOf('{'); if (a < 0) return null; var s = text.substring(a); val b = s.lastIndexOf('}')
        if (b >= 0) try { return JSONObject(s.substring(0, b + 1)) } catch (_: Exception) { }
        s = s.replace(Regex(",\\s*([}\\]])"), "$1")
        var cut = s.lastIndexOf('}')
        while (cut > 0) { val head = s.substring(0, cut + 1)
            for (tail in listOf("]}", "],\"cards\":[]}", "]}]}", "}]}", "]}]}")) try { return JSONObject(head + tail) } catch (_: Exception) { }
            cut = s.lastIndexOf('}', cut - 1) }
        return null
    }
}
