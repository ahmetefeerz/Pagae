package com.ahmetefe.lumen.annot

import com.ahmetefe.lumen.JsMath
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Ready-made templates (plain Kotlin, ported from web/js/templates.js and checked against it in TemplatesTest): stamps,
 * shapes and page layouts stored as ordinary "shape" marks with shape "tpl:<id>", each a vector path inside the mark's box;
 * plus "auto shape", which turns a rough hand-drawn line, oval or box into a clean one.
 */
object Templates {
    private const val K = 0.5523
    /** a unit path as tokens: command letters and numbers (0..1 inside the box) */
    class Tpl(val id: String, val label: String, val group: String, val square: Boolean, val tokens: List<Any>)

    private val NUM = Regex("-?\\d*\\.?\\d+|[A-Za-z]")
    private fun parse(s: String): List<Any> = NUM.findAll(s).map { m -> m.value.let { if (it[0].isLetter()) it[0] else it.toDouble() } }.toList()
    private fun poly(n: Int, rot: Double, r: Double = 0.46, r2: Double = 0.0): List<Any> { val out = ArrayList<Any>(); val m = if (r2 != 0.0) n * 2 else n
        for (k in 0 until m) { val a = rot + (k * 2 * PI) / m; val rr = if (r2 != 0.0 && k % 2 == 1) r2 else r; out.add(if (k == 0) 'M' else 'L'); out.add(0.5 + rr * StrictMath.cos(a)); out.add(0.5 + rr * StrictMath.sin(a)) }
        out.add('Z'); return out }
    private fun circ(cx: Double, cy: Double, r: Double): List<Any> = listOf('M', cx, cy - r, 'C', cx + r * K, cy - r, cx + r, cy - r * K, cx + r, cy, 'C', cx + r, cy + r * K, cx + r * K, cy + r, cx, cy + r,
        'C', cx - r * K, cy + r, cx - r, cy + r * K, cx - r, cy, 'C', cx - r, cy - r * K, cx - r * K, cy - r, cx, cy - r, 'Z')
    private fun rect(x0: Double, y0: Double, x1: Double, y1: Double): List<Any> = listOf('M', x0, y0, 'L', x1, y0, 'L', x1, y1, 'L', x0, y1, 'Z')
    private fun lines(n: Int, x0: Double = 0.0, x1: Double = 1.0, y0: Double = 0.1, y1: Double = 0.95): List<Any> = (0 until n).flatMap { k -> val y = y0 + ((y1 - y0) * k) / (if (n - 1 != 0) n - 1 else 1); listOf('M', x0, y, 'L', x1, y) }

    val ALL: List<Tpl> = listOf(
        Tpl("check", "Check", "marks", true, parse("M.12 .55L.38 .8L.88 .22")),
        Tpl("cross", "Cross", "marks", true, parse("M.15 .15L.85 .85M.85 .15L.15 .85")),
        Tpl("star", "Star", "marks", true, poly(5, -PI / 2, 0.5, 0.21)),
        Tpl("heart", "Heart", "marks", true, parse("M.5 .9C.1 .6 .04 .3 .24 .17C.4 .08 .5 .22 .5 .3C.5 .22 .6 .08 .76 .17C.96 .3 .9 .6 .5 .9Z")),
        Tpl("question", "Question", "marks", true, parse("M.3 .3C.3 .04 .75 .04 .75 .3C.75 .5 .5 .5 .5 .68M.5 .88L.5 .89")),
        Tpl("exclaim", "Important", "marks", true, parse("M.5 .08L.5 .66M.5 .9L.5 .91")),
        Tpl("arrow", "Arrow", "marks", true, parse("M.05 .5L.92 .5M.62 .2L.94 .5L.62 .8")),
        Tpl("dbl", "Both ways", "marks", true, parse("M.1 .5L.9 .5M.3 .25L.08 .5L.3 .75M.7 .25L.92 .5L.7 .75")),
        Tpl("curve", "Curved arrow", "marks", true, parse("M.1 .82Q.2 .15 .85 .28M.6 .08L.88 .28L.66 .52")),
        Tpl("flag", "Flag", "marks", true, parse("M.2 .95L.2 .08L.85 .26L.2 .5")),
        Tpl("ribbon", "Bookmark", "marks", true, parse("M.25 .05L.75 .05L.75 .95L.5 .72L.25 .95Z")),
        Tpl("bubble", "Comment", "marks", true, parse("M.08 .12L.92 .12L.92 .68L.46 .68L.26 .9L.3 .68L.08 .68Z")),
        Tpl("triangle", "Triangle", "shapes", true, parse("M.5 .08L.95 .9L.05 .9Z")),
        Tpl("diamond", "Diamond", "shapes", true, parse("M.5 .05L.95 .5L.5 .95L.05 .5Z")),
        Tpl("pentagon", "Pentagon", "shapes", true, poly(5, -PI / 2)),
        Tpl("hexagon", "Hexagon", "shapes", true, poly(6, 0.0)),
        Tpl("octagon", "Octagon", "shapes", true, poly(8, PI / 8)),
        Tpl("plus", "Plus", "shapes", true, parse("M.5 .08L.5 .92M.08 .5L.92 .5")),
        Tpl("ring", "Target", "shapes", true, circ(0.5, 0.5, 0.45) + circ(0.5, 0.5, 0.24) + parse("M.5 .5L.5 .51")),
        Tpl("brace", "Brace", "shapes", true, parse("M.62 .05Q.4 .05 .4 .25L.4 .4Q.4 .5 .22 .5Q.4 .5 .4 .6L.4 .75Q.4 .95 .62 .95")),
        Tpl("grid2", "2 × 2 grid", "layouts", false, rect(0.0, 0.0, 1.0, 1.0) + parse("M.5 0L.5 1M0 .5L1 .5")),
        Tpl("grid3", "3 × 3 grid", "layouts", false, rect(0.0, 0.0, 1.0, 1.0) + parse("M.333 0L.333 1M.667 0L.667 1M0 .333L1 .333M0 .667L1 .667")),
        Tpl("table", "Table", "layouts", false, rect(0.0, 0.0, 1.0, 1.0) + parse("M.333 0L.333 1M.667 0L.667 1M0 .2L1 .2M0 .4L1 .4M0 .6L1 .6M0 .8L1 .8")),
        Tpl("list", "Checklist", "layouts", false, listOf(0.1, 0.34, 0.58, 0.82).flatMap { y -> rect(0.0, y - 0.07, 0.1, y + 0.07) + listOf('M', 0.18, y, 'L', 1.0, y) }),
        Tpl("ruled", "Ruled lines", "layouts", false, lines(8)),
        Tpl("cornell", "Cornell notes", "layouts", false, rect(0.0, 0.0, 1.0, 1.0) + parse("M.3 0L.3 .8M0 .8L1 .8")),
        Tpl("frame", "Double frame", "layouts", false, rect(0.0, 0.0, 1.0, 1.0) + rect(0.04, 0.05, 0.96, 0.95)),
        Tpl("compare", "Compare (A | B)", "layouts", false, rect(0.0, 0.0, 1.0, 1.0) + parse("M.5 0L.5 1M0 .16L1 .16")),
        Tpl("mind", "Mind map", "layouts", false, circ(0.5, 0.5, 0.13) + circ(0.12, 0.16, 0.09) + circ(0.88, 0.16, 0.09) + circ(0.12, 0.84, 0.09) + circ(0.88, 0.84, 0.09) + parse("M.4 .42L.2 .23M.6 .42L.8 .23M.4 .58L.2 .77M.6 .58L.8 .77")),
    )
    val GROUPS = listOf("marks" to "Marks", "shapes" to "Shapes", "layouts" to "Layouts")
    private val BY_ID = ALL.associateBy { it.id }
    fun get(name: String?) = name?.removePrefix("tpl:")?.let { BY_ID[it] }
    fun isTpl(s: String?) = s != null && s.startsWith("tpl:")

    /** the path of a template inside the box (x0,y0)-(x1,y1), in the marks' 1000-unit space, written exactly as the web writes it */
    fun path(name: String, x0: Double, y0: Double, x1: Double, y1: Double): String {
        val t = get(name) ?: return ""; var w = abs(x1 - x0); var h = abs(y1 - y0); var ox = min(x0, x1); var oy = min(y0, y1)
        if (t.square) { val s = min(w, h); ox += (w - s) / 2; oy += (h - s) / 2; w = s; h = s }
        val sb = StringBuilder(); var i = 0; var prevNum = false
        for (tok in t.tokens) { if (tok is Char) { sb.append(tok); prevNum = false } else { val v = tok as Double; if (prevNum) sb.append(' '); sb.append(JsMath.tenth(if (i % 2 == 0) ox + v * w else oy + v * h)); i++; prevNum = true } }
        return sb.toString()
    }
    /** the box (page fractions) for a template dropped with a tap at (x, y); asp = page height / width */
    fun defaultBox(name: String, x: Double, y: Double, asp: Double): Pair<DoubleArray, DoubleArray> {
        val t = get(name); val wU = if (t != null && t.square) 0.2 else 0.62; val hU = if (t != null && t.square) 0.2 else 0.42; val fh = hU / asp
        val bx = max(0.01, min(0.99 - wU, x - wU / 2)); val by = max(0.01, min(0.99 - fh, y - fh / 2)); return doubleArrayOf(bx, by) to doubleArrayOf(bx + wU, by + fh)
    }

    /** auto shape: a rough pen stroke (page fractions) as a clean line, ellipse or rectangle, or null when it is none of them */
    fun recognize(pts: List<DoubleArray>, asp: Double): Triple<String, DoubleArray, DoubleArray>? {
        if (pts.size < 8) return null
        val P = pts.map { doubleArrayOf(it[0], it[1] * asp) }; var len = 0.0; for (k in 1 until P.size) len += JsMath.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])
        val f = P[0]; val l = P[P.size - 1]; val chord = JsMath.hypot(l[0] - f[0], l[1] - f[1]); if (len < 0.06) return null
        var x0 = 9.0; var y0 = 9.0; var x1 = -9.0; var y1 = -9.0; for (p in P) { x0 = min(x0, p[0]); y0 = min(y0, p[1]); x1 = max(x1, p[0]); y1 = max(y1, p[1]) }
        val w = x1 - x0; val h = y1 - y0; fun back(q: DoubleArray) = doubleArrayOf(q[0], q[1] / asp)
        var dev = 0.0; for (p in P) { val d = abs((l[0] - f[0]) * (f[1] - p[1]) - (f[0] - p[0]) * (l[1] - f[1])) / (if (chord != 0.0) chord else 1.0); dev = max(dev, d) }
        if (chord > 0.9 * len && dev < 0.035 * max(chord, 0.1)) return Triple("line", back(f), back(l))
        if (chord > 0.28 * len || w < 0.04 || h < 0.04) return null
        val cx = (x0 + x1) / 2; val cy = (y0 + y1) / 2; val rx = w / 2; val ry = h / 2; var eRes = 0.0; var rRes = 0.0
        for (p in P) { eRes += abs(JsMath.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1); rRes += minOf(abs(p[0] - x0), abs(p[0] - x1), abs(p[1] - y0), abs(p[1] - y1)) / min(w, h) }
        eRes /= P.size; rRes /= P.size
        val (shape, res) = if (eRes < rRes) "ellipse" to eRes else "rect" to rRes
        if (res > (if (shape == "ellipse") 0.16 else 0.1)) return null
        return Triple(shape, back(doubleArrayOf(x0, y0)), back(doubleArrayOf(x1, y1)))
    }
}
