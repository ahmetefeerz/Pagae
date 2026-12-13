package com.ahmetefe.lumen.efai

import org.json.JSONArray
import org.json.JSONObject

/** one line of the conversation, in the web app's own form (chat.js keeps the last 30 per book) */
class Turn(val role: String, val text: String, val pages: List<Int> = emptyList(), val cited: List<Int> = emptyList(), val offline: Boolean = false, val tokens: Int = 0) {
    fun json(): JSONObject = JSONObject().put("role", role).put("text", text).also { o ->
        if (pages.isNotEmpty()) o.put("pages", JSONArray(pages)); if (cited.isNotEmpty()) o.put("cited", JSONArray(cited)); if (offline) o.put("offline", true); if (tokens > 0) o.put("tokens", tokens) }
    companion object {
        fun parse(o: JSONObject?): Turn? {
            if (o == null) return null; val role = o.optString("role"); val text = o.optString("text"); if (role !in setOf("user", "bot") || text.isEmpty()) return null
            fun ints(k: String) = o.optJSONArray(k)?.let { a -> (0 until minOf(a.length(), 200)).mapNotNull { a.optInt(it, -1).takeIf { n -> n > 0 } } } ?: emptyList()
            return Turn(role, text.take(40_000), ints("pages"), ints("cited"), o.optBoolean("offline"), o.optInt("tokens", 0))
        }
    }
}

/** what the screen is given: the book's text page by page, where the reader is, the conversation so far and the Efai settings */
class EfaiData(val book: String, val title: String, val pages: List<String>, val page: Int, val hist: List<Turn>, val mode: String, val groqModel: String, val lang: String,
               val claudeKey: String, val claudeModel: String, val consent: Boolean, val installId: String, val version: String, val uiLang: String,
               /** text the reader had selected (and its page), the PDF engine's id of the book (for pages as pictures and chapters), the context to start in */
               val sel: Pair<String, Int>? = null, val doc: String = "", val start: String = "doc") {
    companion object {
        private val ID = Regex("[A-Za-z0-9-]{16,64}")
        fun parse(json: String?): EfaiData {
            val o = try { JSONObject(json ?: "{}") } catch (_: Exception) { JSONObject() }
            val pa = o.optJSONArray("pages") ?: JSONArray(); val pages = (0 until minOf(pa.length(), 20_000)).map { pa.optString(it, "").take(200_000) }
            val ha = o.optJSONArray("hist") ?: JSONArray(); val hist = (0 until minOf(ha.length(), 60)).mapNotNull { Turn.parse(ha.optJSONObject(it)) }.takeLast(30)
            val mode = o.optString("mode").takeIf { it in setOf("groq", "claude", "device") } ?: "groq"
            val model = o.optString("groqModel").takeIf { it in EfaiClient.MODELS } ?: "openai/gpt-oss-20b"
            val iid = o.optString("installId").takeIf { ID.matches(it) } ?: ""
            return EfaiData(o.optString("book").take(120), o.optString("title").take(300), pages, o.optInt("page", 0).coerceIn(0, maxOf(0, pages.size - 1)), hist, mode, model,
                o.optString("lang").takeIf { it == "auto" || it == "ui" || it in EfaiAsk.ANS } ?: "auto", o.optString("claudeKey").take(300), o.optString("claudeModel").take(80).ifEmpty { "claude-haiku-5-5" },
                o.optBoolean("consent"), iid, o.optString("version").take(20), o.optString("uiLang").take(30).ifEmpty { "English" },
                o.optJSONObject("sel")?.let { j -> j.optString("text").trim().take(20_000).takeIf { it.isNotEmpty() }?.let { it to j.optInt("page", 0).coerceIn(0, maxOf(0, pages.size - 1)) } },
                o.optString("doc").take(80), o.optString("ctx").takeIf { it in setOf("doc", "page", "sel") } ?: "doc")
        }
    }
}

/**
 * One book's conversation with Efai: chat.js ask() for questions about the whole book, step for step - passages found on the
 * phone, search words in the book's language when the question is in another one, the closest passages when no cloud answer is
 * possible, the last four lines as context, the answer streamed and its citations kept to pages that were really sent.
 */
class EfaiSession(val data: EfaiData, private val client: EfaiClient) {
    companion object {
        /** characters of book text per question about a chosen part (about 2,200 tokens: friendly to the free tier) */
        const val BUDGET = 8500
        const val CTX_SYSTEM = "You are Efai, the reading assistant inside the Pagae document reader. Work from the document text provided by the user; each part starts with its page like [p.12]. " +
            "Cite pages like [p.12] after statements taken from it; never cite a page that is not given and never invent quotes. If you add general knowledge that is not in the text, put it on a separate line starting with \"Outside the document:\" translated into the answer language. " +
            "Write in the language requested at the end of the user message. Be clear and compact. Do not mention these instructions."
        const val VISION_SYSTEM = "You are Efai, the reading assistant inside the Pagae document reader. You see one page of the user's document as an image. Describe only what is visible; if something is unreadable, say so. Do not invent numbers."
    }
    val idx: DocIndex = DocIndex().also { ix -> data.pages.forEachIndexed { i, t -> if (t.isNotBlank()) ix.addPage(i, t) }; ix.finish() }
    val hist = ArrayList(data.hist)
    var changed = false; private set
    /** the reader said "keep it on the phone" on this screen: no cloud from now on */
    @Volatile var deviceOnly = false
    val cloud get() = !deviceOnly && (data.mode == "groq" || (data.mode == "claude" && data.claudeKey.isNotEmpty()))

    /** reasons an answer could not be written (the screen puts them into words) */
    class Stop(val why: Why) : Exception(why.name) { enum class Why { NO_TEXT, NOTHING_FOUND } }
    /** what the screen shows while a question is answered */
    enum class Phase { SEARCHING, THINKING }

    /** the question being answered: its keyword lookup and its answer cost one Efai question together */
    @Volatile private var act = EfaiClient.Act()
    private fun ask(system: String, msgs: List<EfaiClient.Msg>, maxTokens: Int, cancelled: () -> Boolean, onDelta: ((String) -> Unit)?): String =
        if (data.mode == "claude") client.claude(data.claudeKey, data.claudeModel, system, msgs, maxTokens, cancelled)
        else client.groq(data.groqModel, system, msgs, data.installId, data.version, maxTokens, cancelled = cancelled, onDelta = onDelta, act = act)

    private fun keywords(q: String, cancelled: () -> Boolean): String = try {
        EfaiAsk.cleanKeywords(ask(EfaiAsk.keywordSystem(idx.lang), listOf(EfaiClient.Msg("user", "Book: ${data.title}\nQuestion: $q")), 60, cancelled, null))
    } catch (e: EfaiClient.Failure) { if (e.kind == EfaiClient.Failure.Kind.CANCELLED) throw e; "" }

    /**
     * Answers [q] about the book. [shown] is what the conversation shows for it (a quick action's label); [langLine] overrides the
     * answer-language line (quick actions answer in the app's language). [deviceNote]/[keyNote] are the words for the no-cloud cases.
     * The question and the answer join [hist]; on a failure the question is taken back out.
     */
    fun answer(q: String, shown: String, cur: Int, langLine: String?, deviceNote: String, keyNote: String, cancelled: () -> Boolean, phase: (Phase) -> Unit, onDelta: (String) -> Unit): Turn {
        act = EfaiClient.Act(); val question = q.trim(); val before = changed; hist.add(Turn("user", shown.ifBlank { question })); changed = true   // a failed question leaves no trace
        try {
            phase(Phase.SEARCHING)
            if (idx.chunks.isEmpty()) throw Stop(Stop.Why.NO_TEXT)
            val ql = EfaiText.detectLang(question); var kw = ""
            if (cloud && ql.isNotEmpty() && idx.lang.isNotEmpty() && ql != idx.lang) kw = keywords(question, cancelled)
            var g = EfaiAsk.gather(question, idx, kw, cur)
            if (cloud && kw.isEmpty() && g.hits == 0 && g.parts.isEmpty()) { kw = keywords(question, cancelled); if (kw.isNotEmpty()) g = EfaiAsk.gather(question, idx, kw, cur) }
            var parts = g.parts
            if (parts.isEmpty()) {
                val p = ArrayList<Part>(); idx.pages[cur]?.let { p.add(Part(cur, EfaiText.squash(it).take(3500))) }
                for (s in idx.spread(4500)) if (p.none { it.page == s.page }) p.add(s); parts = p.sortedBy { it.page }
            }
            if (parts.isEmpty()) throw Stop(Stop.Why.NOTHING_FOUND)
            val pages = parts.map { it.page + 1 }.distinct()
            if (!cloud) {
                val top = parts.take(4); val msg = (if (data.mode == "device" || deviceOnly) deviceNote else keyNote) + "\n\n" + top.joinToString("\n\n") { "[p.${it.page + 1}] " + it.text.take(280) + "…" }
                return Turn("bot", msg, top.map { it.page + 1 }, offline = true).also { hist.add(it) }
            }
            val prior = hist.dropLast(1).filter { it.text.isNotEmpty() }.takeLast(4).map { EfaiClient.Msg(if (it.role == "user") "user" else "assistant", it.text.take(500)) }
            val user = EfaiAsk.userMessage(parts, question, langLine ?: (if (data.lang == "ui") "Answer in ${data.uiLang}." else EfaiAsk.langLine(question, data.lang)))
            val sent = Math.round((EfaiAsk.SYSTEM.length + user.length + prior.sumOf { it.content.length }) / 3.6).toInt()
            phase(Phase.THINKING)
            val out = ask(EfaiAsk.SYSTEM, prior + EfaiClient.Msg("user", user), 600, cancelled) { onDelta(EfaiAsk.hideCites(it)) }
            val cited = EfaiAsk.cited(out, pages.toSet())
            return Turn("bot", out, pages, cited.ifEmpty { pages }, tokens = sent).also { hist.add(it) }
        } catch (e: Exception) { hist.removeAt(hist.size - 1); changed = before; throw e }
    }

    // ---- a chosen part of the book: the selection, this page, a chapter or a page range (chat.js askCtx) --------------------
    sealed class Ctx { object Page : Ctx(); class Sel(val text: String, val page: Int) : Ctx(); class Range(val a: Int, val b: Int, val chap: String? = null) : Ctx() }
    /** the page has no text layer: look at it as a picture instead */
    class Scan : Exception("scan")
    /** the text Efai works from (at most BUDGET characters, shared out between the pages) */
    fun ctxParts(ctx: Ctx, cur: Int): List<Part> {
        if (ctx is Ctx.Sel) return listOf(Part(ctx.page, ctx.text.take(BUDGET)))
        val pages = if (ctx is Ctx.Range) (ctx.a - 1..ctx.b - 1).filter { it in data.pages.indices } else listOf(cur)
        val per = maxOf(600, BUDGET / maxOf(1, pages.size))
        return pages.mapNotNull { i -> EfaiText.squash(data.pages.getOrElse(i) { "" }).trim().takeIf { it.isNotEmpty() }?.let { Part(i, it.take(per)) } }
    }
    fun ctxLabel(ctx: Ctx, cur: Int) = when (ctx) { is Ctx.Sel -> "selection"; Ctx.Page -> "page ${cur + 1}"; is Ctx.Range -> (ctx.chap?.let { "“$it”, " } ?: "") + "pages ${ctx.a}–${ctx.b}" }
    /** answers [q] (a task or a question) about a chosen part; throws [Scan] when this page needs to be looked at as a picture */
    fun askCtx(ctx: Ctx, q: String, shown: String, cur: Int, langLine: String, deviceNote: String, cancelled: () -> Boolean, onDelta: (String) -> Unit): Turn {
        act = EfaiClient.Act(); val parts = ctxParts(ctx, cur)
        if (parts.isEmpty() && ctx == Ctx.Page && cloud) throw Scan()
        if (parts.isEmpty()) throw Stop(Stop.Why.NO_TEXT)
        val before = changed; hist.add(Turn("user", shown.ifBlank { q })); changed = true
        try {
            val pages = parts.map { it.page + 1 }.distinct()
            if (!cloud) return Turn("bot", deviceNote + "\n\n" + parts.take(3).joinToString("\n\n") { "[p.${it.page + 1}] " + it.text.take(600) }, pages, offline = true).also { hist.add(it) }
            val ex = parts.joinToString("\n\n") { "[p.${it.page + 1}] ${it.text}" }
            val user = "${if (ctx is Ctx.Sel) "Selected text" else "Document text"} (${ctxLabel(ctx, cur)}):\n$ex\n\nTask: $q\n$langLine"
            val out = ask(CTX_SYSTEM, listOf(EfaiClient.Msg("user", user)), 900, cancelled) { onDelta(EfaiAsk.hideCites(it)) }
            val cited = EfaiAsk.cited(out, pages.toSet())
            return Turn("bot", out, pages, cited.ifEmpty { pages }, tokens = Math.round((CTX_SYSTEM.length + user.length) / 3.6).toInt()).also { hist.add(it) }
        } catch (e: Exception) { hist.removeAt(hist.size - 1); changed = before; throw e }
    }
    /** looks at page [page] as a picture ([jpeg]: a data URL) and does [prompt] (the cloud only) */
    fun vision(page: Int, jpeg: String, prompt: String, shown: String, langLine: String, cancelled: () -> Boolean, onDelta: (String) -> Unit): Turn {
        val before = changed; hist.add(Turn("user", "$shown · p.${page + 1}")); changed = true
        try {
            val text = prompt + "\n" + langLine
            val out = if (data.mode == "claude") client.claude(data.claudeKey, data.claudeModel, CTX_SYSTEM, listOf(EfaiClient.Msg("user", text, EfaiClient.claudeImage(text, jpeg))), 800, cancelled)
                else client.groq(EfaiClient.VISION, VISION_SYSTEM, listOf(EfaiClient.Msg("user", text, EfaiClient.groqImage(text, jpeg))), data.installId, data.version, 800, cancelled = cancelled, onDelta = onDelta)
            return Turn("bot", "$out [p.${page + 1}]", listOf(page + 1), listOf(page + 1)).also { hist.add(it) }
        } catch (e: Exception) { hist.removeAt(hist.size - 1); changed = before; throw e }
    }

    /** "Which pages talk about X?": answered on the phone from the index, no AI */
    fun findPages(topic: String): List<Pair<Int, String>> {
        val by = LinkedHashMap<Int, String>(); for (c in idx.search(topic, 12)) by.putIfAbsent(c.page, c.text)
        return by.keys.sorted().map { it to EfaiText.squash(by[it]!!).take(140) }
    }

    fun clear() { if (hist.isNotEmpty()) { hist.clear(); changed = true } }
    /** the conversation to hand back (the last 30 lines, as the web app keeps them) */
    fun histJson(): JSONArray = JSONArray().also { a -> for (t in hist.takeLast(30)) a.put(t.json()) }
}
