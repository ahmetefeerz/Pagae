package com.ahmetefe.lumen.text

import com.ahmetefe.lumen.book.BookSelect
import java.text.Normalizer
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** one character on a page and its box (left, top, right, bottom as fractions of the page) */
class Glyph(val c: String, val l: Float, val t: Float, val r: Float, val b: Float) {
    val cx get() = (l + r) / 2; val cy get() = (t + b) / 2; val h get() = b - t
}

/**
 * A page's text in reading order with the box of every character, as a PDF text extractor reports it. [text] is the characters
 * with spaces and line breaks between them; [at] tells where each glyph's character sits in [text]. Everything here is plain
 * Kotlin (tested on the JVM): words, the word under a point, selection between two points, search - the parts the platform does
 * itself only from Android 15 on.
 */
class PageText(val glyphs: List<Glyph>, val text: String, private val at: IntArray, val runs: List<List<List<Glyph>>> = emptyList()) {
    val isEmpty get() = glyphs.isEmpty()

    companion object {
        /**
         * Builds the page from runs of glyphs: [runs] are lines (each a list of words, each a list of glyphs), the way an extractor
         * walks a page. Words are joined by spaces, lines by line breaks.
         */
        fun of(runs: List<List<List<Glyph>>>): PageText {
            val gs = ArrayList<Glyph>(); val sb = StringBuilder(); val idx = ArrayList<Int>()
            for ((li, line) in runs.withIndex()) {
                if (li > 0 && sb.isNotEmpty()) sb.append('\n')
                var first = true
                for (word in line) { if (word.isEmpty()) continue; if (!first) sb.append(' '); first = false; for (g in word) { idx.add(sb.length); sb.append(g.c); gs.add(g) } }
            }
            return PageText(gs, sb.toString(), idx.toIntArray(), runs)
        }
        val EMPTY = PageText(emptyList(), "", IntArray(0))
        private val MARKS = Regex("\\p{M}+")
        /** search folding: Turkish-aware lower case without accents, one output per input character (so positions keep) */
        fun foldChar(s: String): String = MARKS.replace(Normalizer.normalize(s.replace("İ", "i").lowercase(Locale.ROOT).replace("ı", "i"), Normalizer.Form.NFD), "")
    }

    /** the glyph indices of each word (a word ends at a space or line break in [text]) */
    val words: List<IntRange> by lazy {
        val out = ArrayList<IntRange>(); var s = -1
        for (i in glyphs.indices) {
            val gap = i > 0 && at[i] != at[i - 1] + glyphs[i - 1].c.length
            val space = glyphs[i].c.isBlank()
            if (s >= 0 && (gap || space)) { out.add(s until i); s = -1 }
            if (!space && s < 0) s = i
        }
        if (s >= 0) out.add(s until glyphs.size); out
    }

    /** the glyph nearest a point: inside a box if possible, else on the nearest line, nearest along it */
    fun nearest(u: Float, v: Float): Int {
        if (glyphs.isEmpty()) return -1
        var best = -1; var bd = Float.MAX_VALUE
        for ((i, g) in glyphs.withIndex()) {
            if (g.c.isBlank()) continue
            val dy = if (v < g.t) g.t - v else if (v > g.b) v - g.b else 0f
            val dx = if (u < g.l) g.l - u else if (u > g.r) u - g.r else 0f
            val d = dy * 4 + dx                                              // being on the right line matters most
            if (d < bd) { bd = d; best = i }
        }
        return best
    }
    private fun wordOf(i: Int): IntRange? = words.firstOrNull { i in it }

    /** the word under (or nearest to) a point: its text and its box per line, or null on an empty page */
    fun wordAt(u: Float, v: Float): Pick? { val i = nearest(u, v); if (i < 0) return null; val w = wordOf(i) ?: return null; return pick(w.first, w.last) }

    /** text from the word at [a] to the word at [b] (either order), snapped to whole words */
    fun select(au: Float, av: Float, bu: Float, bv: Float): Pick? {
        val i = nearest(au, av); val j = nearest(bu, bv); if (i < 0 || j < 0) return null
        val lo = min(i, j); val hi = max(i, j); val s = wordOf(lo)?.first ?: lo; val e = wordOf(hi)?.last ?: hi
        return pick(s, e)
    }
    /** the glyphs from [s] to [e] as text (with the page's own spaces and line breaks) and boxes */
    fun pick(s: Int, e: Int): Pick {
        val text = text.substring(at[s], at[e] + glyphs[e].c.length)
        val boxes = (s..e).filter { !glyphs[it].c.isBlank() }.map { val g = glyphs[it]; floatArrayOf(g.l, g.t, g.r, g.b) }
        return Pick(text, boxes)
    }

    /** the glyph boxes covering characters [start, end) of [text] (for redaction: matches found by a pattern on the text) */
    fun boxesFor(start: Int, end: Int): List<FloatArray> = glyphs.indices.filter { at[it] < end && at[it] + glyphs[it].c.length > start && !glyphs[it].c.isBlank() }.map { val g = glyphs[it]; floatArrayOf(g.l, g.t, g.r, g.b) }

    /** where [query] occurs (folded: case, accents and the Turkish dotted/dotless i do not matter); each match's glyph boxes */
    fun search(query: String): List<Pick> {
        val q = query.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ") { w -> w.map { foldChar(it.toString()) }.joinToString("") }
        if (q.isEmpty() || glyphs.isEmpty()) return emptyList()
        // a folded copy of the text with a map from each folded character back to its glyph (spaces between words map to -1)
        val f = StringBuilder(); val back = ArrayList<Int>(); var last = -1
        for ((i, g) in glyphs.withIndex()) {
            if (last >= 0 && at[i] != at[last] + glyphs[last].c.length) { f.append(' '); back.add(-1) }
            val k = foldChar(g.c); for (ch in k) { f.append(if (ch.isWhitespace()) ' ' else ch); back.add(i) }; last = i
        }
        val hay = f.toString(); val out = ArrayList<Pick>(); var from = 0
        while (true) {
            val p = hay.indexOf(q, from); if (p < 0) break
            val gl = (p until p + q.length).map { back[it] }.filter { it >= 0 }
            if (gl.isNotEmpty()) out.add(pick(gl.first(), gl.last()))
            from = p + max(1, q.length)
        }
        return out
    }

    /** a stretch of the page: what it says and its glyph boxes (left, top, right, bottom); [lines] merged one box per line */
    class Pick(val text: String, val boxes: List<FloatArray>) {
        val lines: List<FloatArray> get() = BookSelect.mergeLines(boxes).map { floatArrayOf(it[0], it[1], it[0] + it[2], it[1] + it[3]) }
    }
}

/**
 * Turns the glyphs an extractor reports, in the order it reports them, into lines and words: a new line where the baseline
 * jumps, a new word where the gap to the previous glyph is wider than a fraction of the font height.
 */
object Lines {
    fun group(glyphs: List<Glyph>): List<List<List<Glyph>>> {
        val lines = ArrayList<ArrayList<ArrayList<Glyph>>>(); var line: ArrayList<ArrayList<Glyph>>? = null; var word: ArrayList<Glyph>? = null; var prev: Glyph? = null
        for (g in glyphs) {
            if (g.c.isBlank()) { word = null; prev = g; continue }
            val p = prev
            val newLine = p == null || line == null || abs(g.cy - p.cy) > max(g.h, p.h) * 0.6f || g.l < p.l - max(g.h, p.h) * 2.5f
            if (newLine) { line = ArrayList(); lines.add(line); word = null }
            else if (p != null && !p.c.isBlank() && g.l - p.r > max(g.h, p.h) * 0.25f) word = null
            if (word == null) { word = ArrayList(); line!!.add(word) }
            word.add(g); prev = g
        }
        return lines
    }
}
