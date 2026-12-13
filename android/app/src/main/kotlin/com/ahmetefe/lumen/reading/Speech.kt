package com.ahmetefe.lumen.reading

/** Reading aloud's text work, as the web app's tts.js does it (tested against it): pieces of at most a few sentences, and the language. */
object Speech {
    private const val WS = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"   // JavaScript's \\s
    private val PARTS = Regex("[^.!?…]+[.!?…]+[\"'”’)\\]]*$WS*|[^.!?…]+$")
    /**
     * Splits a text into pieces of at most [max] characters, at sentence ends when possible (a long sentence at a space).
     * Each piece comes with where it starts and ends in the text after spaces were folded ([fold]), so it can be highlighted.
     */
    fun chunks(text: String, max: Int = 360): List<String> {
        val t = fold(text); val parts = PARTS.findAll(t).map { it.value }.toList().ifEmpty { listOf(text) }
        val out = ArrayList<String>(); var cur = ""
        for (p in parts) {
            if ((cur + p).length <= max) { cur += p; continue }
            if (cur.isNotEmpty()) out.add(ReflowCore.jsTrim(cur)); cur = ""
            if (p.length <= max) { cur = p; continue }
            var i = 0
            while (i < p.length) { val cut = p.substring(i, minOf(p.length, i + max)); val sp = if (i + max < p.length) cut.lastIndexOf(' ') else -1
                if (sp > max * 0.5) { out.add(ReflowCore.jsTrim(cut.substring(0, sp))); i -= max - sp - 1 } else out.add(ReflowCore.jsTrim(cut)); i += max }
        }
        if (ReflowCore.jsTrim(cur).isNotEmpty()) out.add(ReflowCore.jsTrim(cur))
        return out.filter { it.isNotEmpty() }
    }
    /** spaces folded as the web app folds them before splitting */
    fun fold(text: String) = ReflowCore.jsTrim(text.replace(Regex("$WS+"), " "))
    /** where each piece sits in [fold]ed text (start, end), found in order */
    fun spans(text: String, pieces: List<String>): List<IntRange> { val f = fold(text); var from = 0
        return pieces.map { p -> val i = f.indexOf(p, from).let { if (it < 0) from.coerceAtMost(f.length) else it }; from = i + p.length; i until minOf(f.length, i + p.length) } }

    private fun n(s: String, re: Regex) = re.findAll(s).count()
    private val EN = setOf("the", "and", "of", "to", "is", "in", "that", "it", "with", "for", "as", "was")
    /** best-effort language of a text as a BCP-47 tag, "" = let the engine use the phone's language */
    fun guess(text: String): String {
        val s = text.take(1500)
        if (n(s, Regex("[ğüşıöçĞÜŞİÖÇ]")) >= 2) return "tr-TR"
        if (n(s, Regex("[\\u0400-\\u04FF]")) > 8) return "ru-RU"
        if (n(s, Regex("[\\u0600-\\u06FF]")) > 8) return "ar"
        if (n(s, Regex("[\\u4E00-\\u9FFF]")) > 8) return "zh-CN"
        if (n(s, Regex("[\\u3040-\\u30FF]")) > 8) return "ja-JP"
        val w = Regex("[a-z']+").findAll(s.lowercase()).map { it.value }.toList()
        if (w.size > 12) { val en = w.count { it in EN }; if (en.toDouble() / w.size > 0.14) return "en-US" }
        return ""
    }
}
