package com.ahmetefe.lumen.reading

import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Reading mode's text rebuilding in plain Kotlin, the same steps as the web reading mode (web/js/reflow.js; tested on the JVM
 * value by value against it): the text runs of each page (as a PDF reader reports them) become lines, one or two columns,
 * paragraphs and headings; running headers, footers and page numbers are dropped; a paragraph broken by a page turn is joined
 * again. Coordinates are PDF points with y going up, like pdf.js.
 */
object ReflowCore {
    /** a run of text on a page: its string, start (x, baseline y), width, font size; [vertical] runs (margins, watermarks) are left out */
    class Item(val s: String, val x: Double, val y: Double, val w: Double, val fs: Double, val vertical: Boolean = false)
    class Line(val y: Double, var fs: Double, val items: ArrayList<Item>) { var text = ""; var x0 = 0.0; var x1 = 0.0 }
    /** a paragraph: its page, text and heading level (0 = body, 1-3 = heading sizes) */
    data class Para(val p: Int, val t: String, val h: Int)
    class Page(val groups: List<List<Line>>, val cols: Int, val words: Int, val W: Double, val H: Double) { var paras: List<Raw> = emptyList() }
    class Raw(var t: String, val h: Int, val edge: Boolean, val y: Double)
    class Doc(val paras: List<Para>, val pages: List<Page>)

    // JavaScript's \s and trim, so text comes out character for character the same
    private const val WS = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"
    private val WS_RUN = Regex("$WS+"); private val WS_END = Regex("$WS$"); private val WS_START = Regex("^$WS")
    private fun isWs(c: Char) = WS_RUN.matches(c.toString())
    fun jsTrim(s: String): String { var a = 0; var b = s.length; while (a < b && isWs(s[a])) a++; while (b > a && isWs(s[b - 1])) b--; return s.substring(a, b) }
    private val SENT_END = Regex("[.!?…:;\"”’')\\]]$")
    private val CAPS_START = Regex("^[A-ZÇĞİÖŞÜ0-9•\\-–\"“(]")
    private val HYPHEN_END = Regex("[A-Za-zÇĞİÖŞÜçğıöşü]-$")
    private val LOWER_START = Regex("^[a-zçğıöşü]")
    private fun median(a: List<Double>): Double { if (a.isEmpty()) return 0.0; val s = a.sorted(); return s[s.size shr 1] }
    private fun jsRound(x: Double) = floor(x + 0.5)

    fun columnsOf(items: List<Item>, W: Double): Int {
        val real = items.filter { jsTrim(it.s).isNotEmpty() }; if (real.size < 30) return 1
        val lo = W * 0.49; val hi = W * 0.51; var cross = 0; var left = 0; var right = 0
        for (i in real) { if (i.x < hi && i.x + i.w > lo) cross++ else if (i.x + i.w <= lo) left++ else right++ }
        return if (cross.toDouble() / real.size < 0.04 && left.toDouble() / real.size > 0.25 && right.toDouble() / real.size > 0.25) 2 else 1
    }
    fun buildLines(items: List<Item>): List<Line> {
        val arr = items.filter { it.s.isNotEmpty() }.sortedWith { a, b -> val d = b.y - a.y; if (d != 0.0) d.compareTo(0.0) else (a.x - b.x).compareTo(0.0) }
        val lines = ArrayList<Line>()
        for (it in arr) { val ln = lines.lastOrNull()
            if (ln != null && abs(ln.y - it.y) <= max(it.fs, ln.fs) * 0.45) { ln.items.add(it); ln.fs = max(ln.fs, it.fs) } else lines.add(Line(it.y, it.fs, arrayListOf(it))) }
        for (l in lines) {
            l.items.sortWith { a, b -> (a.x - b.x).compareTo(0.0) }; val t = StringBuilder(); var end: Double? = null
            for (it in l.items) { if (end != null && it.x - end > it.fs * 0.12 && !WS_END.containsMatchIn(t) && !WS_START.containsMatchIn(it.s)) t.append(' '); t.append(it.s); end = it.x + it.w }
            l.text = jsTrim(WS_RUN.replace(t, " ")); l.x0 = l.items[0].x; l.x1 = l.items.maxOf { it.x + it.w }
        }
        return lines.filter { it.text.isNotEmpty() }
    }
    fun bodySize(lines: List<Line>): Double {
        val m = LinkedHashMap<Double, Int>(); for (l in lines) { val k = jsRound(l.fs * 2) / 2; m[k] = (m[k] ?: 0) + l.text.length }
        var best = 10.0; var n = 0; for ((k, v) in m) if (v > n) { n = v; best = k }; return best
    }
    /** lines of one column -> paragraphs */
    fun paragraphsOf(lines: List<Line>, body: Double, H: Double): List<Raw> {
        val out = ArrayList<Raw>(); if (lines.isEmpty()) return out
        val gaps = ArrayList<Double>(); for (i in 1 until lines.size) { val g = lines[i - 1].y - lines[i].y; if (g > 0) gaps.add(g) }
        val med = median(gaps).let { if (it == 0.0) body * 1.2 else it }; val left = median(lines.map { it.x0 }); val right = lines.maxOf { it.x1 }
        var cur: Raw? = null
        fun level(l: Line) = if (l.fs > body * 1.15 && l.text.length < 160) (if (l.fs > body * 1.6) 1 else if (l.fs > body * 1.3) 2 else 3) else 0
        for (i in lines.indices) {
            val l = lines[i]; val h = level(l); val prev = if (i > 0) lines[i - 1] else null; val edge = l.y > H * 0.94 || l.y < H * 0.06
            val c = cur; var brk = c == null || c.h != h || c.edge != edge
            if (!brk && h == 0) {
                val gap = prev!!.y - l.y
                if (gap > med * 1.5) brk = true
                else if (l.x0 > left + body * 1.2 && SENT_END.containsMatchIn(c!!.t)) brk = true
                else if (prev.x1 < left + (right - left) * 0.72 && SENT_END.containsMatchIn(c!!.t) && l.x0 <= left + body * 0.6 && CAPS_START.containsMatchIn(l.text)) brk = true
            } else if (!brk && h != 0 && prev!!.y - l.y > l.fs * 1.9) brk = true
            if (brk) { val r = Raw(l.text, h, edge, l.y); cur = r; out.add(r); continue }
            val r = cur!!
            r.t = if (HYPHEN_END.containsMatchIn(r.t) && LOWER_START.containsMatchIn(l.text)) r.t.dropLast(1) + l.text else r.t + " " + l.text
        }
        return out
    }
    /** one page's runs -> its lines in reading order (columns), and a word estimate */
    fun extractPage(items: List<Item>, W: Double, H: Double): Page {
        val its = items.filter { !it.vertical }; val cols = columnsOf(its, W)
        val groups = if (cols == 2) listOf(its.filter { it.x + it.w / 2 < W / 2 }, its.filter { it.x + it.w / 2 >= W / 2 }) else listOf(its)
        val all = groups.map { buildLines(it) }; val chars = all.sumOf { g -> g.sumOf { it.text.length } }
        return Page(all, cols, jsRound(chars / 5.8).toInt(), W, H)
    }
    private fun parasOf(pg: Page, body: Double): List<Raw> = pg.groups.flatMap { paragraphsOf(it, body, pg.H) }
    private fun docBody(pages: List<Page>) = bodySize(pages.flatMap { pg -> pg.groups.flatten() })
    private val DIGITS = Regex("\\d+")
    private val PAGE_NUM = Regex("^(page\\s*)?[-–—\\s]*\\d{1,4}[-–—\\s]*(/\\s*\\d+)?$|^[ivxlc]{1,6}$", RegexOption.IGNORE_CASE)

    /** the whole document (each page's runs and size) -> paragraphs without headers, footers and page numbers */
    fun extractAll(pages: List<Page>): Doc {
        val n = pages.size; val bodyFs = docBody(pages); for (pg in pages) pg.paras = parasOf(pg, bodyFs)
        fun key(t: String) = jsTrim(WS_RUN.replace(DIGITS.replace(t.lowercase(Locale.ROOT), "#"), " "))
        val count = HashMap<String, Int>()
        for (pg in pages) { val seen = HashSet<String>(); for (p in pg.paras) if (p.edge) { val k = key(p.t); if (seen.add(k)) count[k] = (count[k] ?: 0) + 1 } }
        val need = max(3, jsRound(n * 0.35).toInt())
        val paras = ArrayList<Para>()
        pages.forEachIndexed { pi, pg -> for (p in pg.paras) { if (p.edge && (PAGE_NUM.containsMatchIn(jsTrim(p.t)) || (count[key(p.t)] ?: 0) >= need)) continue; paras.add(Para(pi, p.t, p.h)) } }
        val merged = ArrayList<Para>()
        for (p in paras) {
            val prev = merged.lastOrNull()
            if (prev != null && prev.h == 0 && p.h == 0 && p.p == prev.p + 1 && !SENT_END.containsMatchIn(prev.t) && LOWER_START.containsMatchIn(p.t)) {
                merged[merged.size - 1] = prev.copy(t = if (HYPHEN_END.containsMatchIn(prev.t)) prev.t.dropLast(1) + p.t else prev.t + " " + p.t); continue }
            merged.add(p)
        }
        return Doc(merged, pages)
    }

    /** what kind of document it looks like, from up to 7 pages spread through it: the reading mode says so at the top */
    fun profileOf(pages: List<Page>): String {
        val n = pages.size; if (n == 0) return "unknown"; val k7 = min(7, n)
        val idx = LinkedHashSet<Int>(); for (k in 0 until k7) idx.add(floor(k.toDouble() * n / k7).toInt())
        var words = 0; var land = 0; var two = 0; var clause = 0; var got = 0
        val clauseRe = Regex("^(\\d+(\\.\\d+)*[.)]?|article|section|madde|bölüm|clause)\\s", setOf(RegexOption.IGNORE_CASE))
        for (i in idx) { val r = pages[i]; val paras = parasOf(r, docBody(listOf(r))); got++; words += r.words; if (r.W > r.H) land++; if (r.cols == 2) two++; clause += paras.count { clauseRe.containsMatchIn(it.t) } }
        val avg = words.toDouble() / got
        return when { avg < 3 -> "scanned"; land.toDouble() / got > 0.6 && avg < 130 -> "slides"; two.toDouble() / got >= 0.5 -> "paper"; clause.toDouble() / got >= 5 -> "contract"; avg >= 230 -> "book"; else -> "mixed" }
    }
}
