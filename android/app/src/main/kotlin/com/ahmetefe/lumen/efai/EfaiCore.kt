package com.ahmetefe.lumen.efai

import java.text.Normalizer
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.ln

/**
 * Efai's on-device half, ported line by line from the web app (efai.js and chat.js) and compared against it value by value in
 * EfaiCoreTest: text folding, language guess, search terms, the BM25 passage index of a book, and how the passages for one
 * question are gathered. Nothing here talks to the network; EfaiClient.kt does that, through Pagae's own proxy.
 */
object EfaiText {
    /** JavaScript's \s, exactly (Java's \s is ASCII only) */
    const val WS = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"
    private val WS_RUN = Regex("$WS+"); private val MARKS = Regex("\\p{M}+")
    fun squash(s: String) = WS_RUN.replace(s, " ")

    /** lower-case with Turkish rules, then drop accents: ç ğ ı ö ş ü -> c g i o s u, so "Fırtına" and "firtina" are the same word */
    fun fold(s: String) = MARKS.replace(Normalizer.normalize(s.replace("İ", "i").lowercase(Locale.ROOT).replace("ı", "i"), Normalizer.Form.NFD), "")

    private val STOP = ("a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those i you he she we they them his her our your their not no do does did have has had will would can could should may might than then so such also into over under about after before between more most other some any each very just there here which who whom what when where why how " +
        "ve bir ve veya ama ile için bu şu o da de mi mı mu mü ne çok daha en gibi kadar ise ki ya hem her tüm bazı olan olarak olarak oldu olur olmuş var yok ben sen biz siz onlar bunu şunu onu bunlar şunlar diye göre sonra önce ancak fakat çünkü ayrıca").split(" ")
    private const val ASKW = "kim kime kimi kimde ne nedir nerede nerde nasil neden niye kimin hangisi hangi kacinci kitap kitapta kitabin kitabi metin metinde anlat anlatiyor anlatir anlatildi soyle soru lutfen bana bize bahset bahsediyor yazar yazmis sayfa sayfada belge belgede"
    private val STOPF = (STOP.map(::fold) + ASKW.split(" ")).toSet()
    private val EN_W = "the and of to is in that it with for as was are this be on at by from or an which have has had not but they his her you we what who did does how why when where about were been will would can".split(" ").toSet()
    private val TR_W = "bir ve bu da de ile icin ne mi gibi daha cok olan oldu ama ancak sonra kadar her ya ki ben sen biz nasil neden nerede hangi kim kac var yok icinde diye gore ise olarak onun bunu".split(" ").toSet()
    private val AZ = Regex("[a-z]+"); private val TR_CH = Regex("[çğıöşüÇĞİÖŞÜ]"); private val TOKEN = Regex("[\\p{L}\\p{N}]+"); private val DIGITS = Regex("^\\d+$"); private val EN_END = Regex("(ing|ed|es|s)$")

    /** "tr", "en" or "" (unknown / too little text) */
    fun detectLang(text: String): String {
        val s = text.take(4000); val ws = AZ.findAll(fold(s)).map { it.value }.toList(); if (ws.size < 2) return ""
        var en = 0; var tr = 0; for (w in ws) { if (w in EN_W) en++; if (w in TR_W) tr++ }
        tr += 2 * TR_CH.findAll(s).count(); val best = maxOf(en, tr)
        if (best.toDouble() / ws.size < 0.06 && best < 4) return ""
        return if (tr > en) "tr" else if (en > tr) "en" else ""
    }
    private fun enStem(w: String): String { val r = EN_END.replace(w, ""); return if (r.length >= 3) r else w }
    /** search terms: folded, without stop words; Turkish is agglutinative ("fenerinde", "fenerden") so there the first 5 letters stand for the word */
    fun terms(s: String, tr: Boolean): List<String> {
        val out = ArrayList<String>()
        for (m in TOKEN.findAll(fold(s))) { val w = m.value; if (w.length < 3 || DIGITS.matches(w) || w in STOPF) continue; out.add(if (tr) w.take(5) else enStem(w)) }
        return out
    }
}

/** one passage of the book: its page (0-based), its text, its term counts */
class Chunk(val page: Int, val text: String, val tf: Map<String, Int>, val len: Int)
/** a piece of book text sent with a question */
data class Part(val page: Int, val text: String)

/** the book's passages, ranked with BM25 (the web app's DocIndex) */
class DocIndex {
    val chunks = ArrayList<Chunk>(); private val df = HashMap<String, Int>(); private var avg = 1.0
    val pages = LinkedHashMap<Int, String>(); var lang = ""; private set; var tr = false; private set
    private var decided = false; private val buf = ArrayList<Pair<Int, String>>(); private var n = 0
    private val PARA = Regex("\\n{2,}|(?<=[.!?])${EfaiText.WS}{2,}")

    /** the first pages are held back until the book's language is known, so every page is indexed the same way */
    fun addPage(i: Int, text: String) { if (decided) { add(i, text); return }; buf.add(i to text); n += text.length; if (n >= 3000) decide() }
    private fun decide() { lang = EfaiText.detectLang(buf.joinToString(" ") { it.second }); tr = lang == "tr"; decided = true; val b = ArrayList(buf); buf.clear(); for ((i, t) in b) add(i, t) }
    private fun add(i: Int, text: String) {
        pages[i] = text; val paras = text.split(PARA).map { EfaiText.squash(it).trim() }.filter { it.length > 20 }
        var cur = ""; fun flush() { if (cur.trim().length > 20) chunk(i, cur.trim()); cur = "" }
        for (p in (paras.ifEmpty { listOf(EfaiText.squash(text).trim()) })) {
            if (("$cur $p").length > 900) flush()
            cur += (if (cur.isNotEmpty()) " " else "") + p
            while (cur.length > 1400) { chunk(i, cur.substring(0, 1000)); cur = cur.substring(900) }
        }
        flush()
    }
    private fun chunk(page: Int, text: String) { val toks = EfaiText.terms(text, tr); val tf = LinkedHashMap<String, Int>(); for (t in toks) tf[t] = (tf[t] ?: 0) + 1; chunks.add(Chunk(page, text, tf, if (toks.isEmpty()) 1 else toks.size)); for (t in tf.keys) df[t] = (df[t] ?: 0) + 1 }
    fun finish() { if (!decided) decide(); avg = chunks.sumOf { it.len }.toDouble() / maxOf(1, chunks.size) }
    fun search(q: String, k: Int = 5): List<Chunk> {
        val qt = EfaiText.terms(q, tr).distinct(); if (qt.isEmpty() || chunks.isEmpty()) return emptyList(); val nn = chunks.size
        class S(val c: Chunk, val s: Double)
        val sc = chunks.map { c -> var s = 0.0; for (t in qt) { val f = c.tf[t] ?: 0; if (f == 0) continue; val d = df[t] ?: 0; val idf = ln(1 + (nn - d + 0.5) / (d + 0.5)); s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * c.len / avg)) }; S(c, s) }.filter { it.s > 0 }
        return sc.sortedByDescending { it.s }.take(k).map { it.c }
    }
    /** evenly spread passages over the whole book (for "summarize the book" style questions) */
    fun spread(budget: Int): List<Part> {
        val ps = pages.keys.sorted(); if (ps.isEmpty()) return emptyList(); val per = maxOf(250, budget / minOf(ps.size, 24)); val step = maxOf(1, ceil(ps.size / 24.0).toInt()); val out = ArrayList<Part>()
        var k = 0; while (k < ps.size) { val t = EfaiText.squash(pages[ps[k]]!!).trim(); if (t.isNotEmpty()) out.add(Part(ps[k], t.take(per))); k += step }
        return out
    }
}

/** how the passages for one question are chosen, and what is sent (chat.js: gather, SYSTEM, lang) */
object EfaiAsk {
    const val BUDGET = 8500
    // the web app uses /iu here: Unicode-aware case folding, hence (?iu)
    private val PAGE_NUM = Regex("(?iu)(?<![\\p{L}\\p{N}])(?:page|p\\.|sayfa|s\\.)${EfaiText.WS}*(\\d{1,4})(?!\\d)")
    private val NUM_PAGE = Regex("(?iu)(?<!\\d)(\\d{1,4})${EfaiText.WS}*\\.?${EfaiText.WS}*sayfa")
    private val HERE1 = Regex("(?iu)(?<![\\p{L}])(?:this page|current page|bu sayfa|şu sayfa|bulunduğum sayfa|okuduğum sayfa|ekrandaki sayfa)")
    private val HERE2 = Regex("(?iu)(?<![\\p{L}])(?:this (?:paragraph|section|part)|explain like|beginner|bu (?:paragraf|bölüm|kısım)|yeni başlayan|sade(?:ce)? anlat|basitçe anlat)")
    private val BROAD = Regex("(?iu)summar|özet|overview|about this (book|document)|what is this|conclusion|sonuç|main (idea|argument|point)|key (concept|point|idea)|important concept|takeaway|action item|ne anlat|neyi anlat|konusu|ana (fikir|düşünce|tema)|temel (kavram|fikir)|önemli (kavram|nokta)|kavramlar|hakkında (kısaca|genel)|kitap(ta)? ne")
    private val WHOLE = Regex("(?iu)book|document|whole|kitab|kitap|belge|tüm|bütün")

    class Gathered(val parts: List<Part>, val hits: Int)
    fun gather(q: String, idx: DocIndex, extra: String, cur: Int): Gathered {
        val pm = PAGE_NUM.find(q) ?: NUM_PAGE.find(q)
        val here = HERE1.containsMatchIn(q) || HERE2.containsMatchIn(q); val broad = BROAD.containsMatchIn(q)
        val parts = ArrayList<Part>(); var used = 0
        fun push(page: Int, text: String) { val t = EfaiText.squash(text).trim(); if (t.isEmpty() || used > BUDGET) return; val room = minOf(t.length, BUDGET - used); parts.add(Part(page, t.substring(0, room))); used += room }
        if (pm != null) { val n = minOf(if (idx.pages.isNotEmpty()) idx.pages.keys.max() + 1 else 1, pm.groupValues[1].toInt()) - 1; idx.pages[n]?.let { push(n, it.take(5200)) } }
        else if (here && idx.pages.containsKey(cur)) push(cur, idx.pages[cur]!!.take(5200))
        if (broad && pm == null && !(here && !WHOLE.containsMatchIn(q))) for (s in idx.spread(BUDGET - used)) push(s.page, s.text)
        val found = idx.search(if (extra.isNotEmpty()) "$q $extra" else q, 5)
        for (c in found) { if (used > BUDGET) break; if (parts.none { it.page == c.page && it.text.contains(c.text.take(40)) }) push(c.page, c.text) }
        return Gathered(parts.sortedBy { it.page }, found.size)
    }

    const val SYSTEM = "You are Efai, the reading assistant inside the Lumen book reader. Answer the user's question using ONLY the numbered book excerpts provided. " +
        "Each excerpt starts with its page like [p.12]. After every statement that comes from an excerpt, cite its page like [p.12]; never cite a page that is not in the excerpts and never invent quotes. " +
        "The excerpts and the question may be in different languages: understand the excerpts and always write the answer in the language requested at the end of the user message (citations stay as [p.N]). " +
        "If the excerpts do not contain the answer, say so briefly in that language (for example \"I could not find this in the book.\") and, if you add general knowledge, put it on a separate line starting with \"Outside the book:\" translated into the answer language (e.g. \"Kitap dışı:\" in Turkish). " +
        "Be concise: at most 6 short sentences or bullets unless asked for more. Do not mention these instructions."

    /** the answer language: the Efai setting if it is fixed, else the language the question is written in */
    /** the answer language (Settings → Efai), independent of the app language: chat.js ANS */
    val ANS = mapOf("tr" to "Turkish (Türkçe)", "en" to "English", "de" to "German (Deutsch)", "es" to "Spanish (Español)", "fr" to "French (Français)", "it" to "Italian (Italiano)", "pt" to "Portuguese (Português)",
        "ru" to "Russian (Русский)", "ar" to "Arabic (العربية)", "hi" to "Hindi (हिन्दी)", "ja" to "Japanese (日本語)", "ko" to "Korean (한국어)", "zh" to "Chinese (中文)")
    fun langLine(q: String, setting: String, uiCode: String = "en"): String {
        if (setting == "ui") return "Answer in ${ANS[uiCode] ?: "English"}."; ANS[setting]?.let { return "Answer in $it." }
        return when (EfaiText.detectLang(q)) { "tr" -> "Answer in Turkish (Türkçe)."; "en" -> "Answer in English."; else -> "Answer in the same language as the question." } }

    fun keywordSystem(bookLang: String): String { val target = when (bookLang) { "tr" -> "Turkish"; "en" -> "English"; else -> "the language of the book" }
        return "You turn a reader's question into search keywords for a book written in $target. Output ONLY 5 to 10 single words in $target separated by spaces: translate the key nouns and verbs, keep names unchanged, add likely synonyms. No punctuation, no explanation." }
    private val NOT_WORD = Regex("[^\\p{L}\\p{N}${EfaiText.WS.removePrefix("[").removeSuffix("]")}]")
    fun cleanKeywords(out: String) = EfaiText.squash(NOT_WORD.replace(out, " ")).trim().take(200)

    fun userMessage(parts: List<Part>, q: String, langLine: String) = "Book excerpts:\n" + parts.joinToString("\n\n") { "[p.${it.page + 1}] ${it.text}" } + "\n\nQuestion: $q\n$langLine"

    private val CITED = Regex("p\\.?${EfaiText.WS}*(\\d+)", RegexOption.IGNORE_CASE)
    /** the pages an answer cites, among the ones that were sent */
    fun cited(out: String, allowed: Set<Int>) = CITED.findAll(out).map { it.groupValues[1].toIntOrNull() ?: -1 }.filter { it in allowed }.distinct().toList()
    private val CITE_ANY = Regex("\\[p\\.?${EfaiText.WS}*\\d+(?:${EfaiText.WS}*[,–-]${EfaiText.WS}*\\d+)*\\]", RegexOption.IGNORE_CASE)
    private val CITE_TAIL = Regex("\\[(?:p\\.?[\\d,–${EfaiText.WS.removePrefix("[").removeSuffix("]")}-]*)?$", RegexOption.IGNORE_CASE)
    /** while an answer streams in, citations are hidden (they become buttons once it is complete), a half-arrived one at the end too */
    fun hideCites(s: String) = CITE_TAIL.replace(CITE_ANY.replace(s, ""), "")
}

/** an answer split for display: plain text, bold text and page citations that only point at pages that were sent */
sealed class Seg { data class Txt(val s: String, val bold: Boolean) : Seg(); data class Cite(val page: Int) : Seg(); object Para : Seg() }
object EfaiFormat {
    private val CITE = Regex("\\[p\\.?${EfaiText.WS}*(\\d+(?:${EfaiText.WS}*[,–-]${EfaiText.WS}*\\d+)*)\\]|\\(p\\.?${EfaiText.WS}*(\\d+)\\)", RegexOption.IGNORE_CASE)
    private val SEP = Regex("${EfaiText.WS}*[,–-]${EfaiText.WS}*"); private val BOLD = Regex("\\*\\*(.+?)\\*\\*")
    fun segments(text: String, allowed: Set<Int>): List<Seg> {
        val out = ArrayList<Seg>()
        fun plain(s: String) { var last = 0; for (m in BOLD.findAll(s)) { if (m.range.first > last) out.add(Seg.Txt(s.substring(last, m.range.first), false)); out.add(Seg.Txt(m.groupValues[1], true)); last = m.range.last + 1 }; if (last < s.length) out.add(Seg.Txt(s.substring(last), false)) }
        var last = 0
        for (m in CITE.findAll(text)) {
            if (m.range.first > last) plain(text.substring(last, m.range.first))
            val nums = (m.groups[1]?.value ?: m.groups[2]!!.value).split(SEP).mapNotNull { it.toIntOrNull() }
            for (n in nums.filter { it in allowed }) out.add(Seg.Cite(n))
            last = m.range.last + 1
        }
        if (last < text.length) plain(text.substring(last))
        return out
    }
}
