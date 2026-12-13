package com.ahmetefe.lumen.annot

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * The shapes of drawn marks, exactly as the web reader stores and draws them (web/js/annots.js; tested against it): freehand
 * strokes smoothed with quadratic curves and shapes, as SVG path data in a space 1000 units wide (y scaled by the page's
 * height/width), stroke widths and opacity, and finding which mark is under a finger.
 */
object AnnotGeom {
    private fun f(n: Double): String { val r = floor(n * 10 + 0.5) / 10; return com.ahmetefe.lumen.office.OfficeXlsx.jsNum(r) }
    /** a smoothed freehand path through [pts] (fractions of the page) */
    fun pathD(pts: List<DoubleArray>, asp: Double): String {
        if (pts.isEmpty()) return ""; val p = pts.map { doubleArrayOf(it[0] * 1000, it[1] * 1000 * asp) }
        if (p.size == 1) return "M${f(p[0][0])} ${f(p[0][1])}l.01 0"
        val sb = StringBuilder("M${f(p[0][0])} ${f(p[0][1])}")
        for (i in 1 until p.size - 1) { val mx = (p[i][0] + p[i + 1][0]) / 2; val my = (p[i][1] + p[i + 1][1]) / 2; sb.append("Q${f(p[i][0])} ${f(p[i][1])} ${f(mx)} ${f(my)}") }
        val l = p.last(); return sb.append("L${f(l[0])} ${f(l[1])}").toString()
    }
    /** a shape (rect, ellipse, line, arrow) from corner [a] to corner [b]; [w] the stroke width (page-width units) for the arrow head */
    fun shapeD(shape: String, a: DoubleArray, b: DoubleArray, w: Double, asp: Double): String {
        if (Templates.isTpl(shape)) return Templates.path(shape, a[0] * 1000, a[1] * 1000 * asp, b[0] * 1000, b[1] * 1000 * asp)
        val x0 = a[0] * 1000; val y0 = a[1] * 1000 * asp; val x1 = b[0] * 1000; val y1 = b[1] * 1000 * asp
        if (shape == "rect") return "M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z"
        if (shape == "ellipse") { val cx = (x0 + x1) / 2; val cy = (y0 + y1) / 2; val rx = abs(x1 - x0) / 2; val ry = abs(y1 - y0) / 2
            return "M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z" }
        val sb = StringBuilder("M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}")
        if (shape == "arrow") { val ang = atan2(y1 - y0, x1 - x0); val len = max(14.0, w * 1000 * 5)
            for (s in intArrayOf(-1, 1)) sb.append("M${f(x1)} ${f(y1)}L${f(x1 - len * cos(ang + s * 0.5))} ${f(y1 - len * sin(ang + s * 0.5))}") }
        return sb.toString()
    }
    class Stroke(val w: Double, val op: Double, val hi: Boolean, val round: Boolean, val dash: DoubleArray?)
    /** how a drawing is stroked: the highlighter pen is wider, see-through and square-ended */
    fun stroke(ink: Boolean, tool: String, w: Double, op: Double?, dash: Boolean): Stroke { val hi = ink && tool == "hi"; val sw = w * 1000 * (if (hi) 3.2 else 1.0)
        return Stroke(sw, op ?: if (hi) 0.38 else 1.0, hi, !hi, if (dash) doubleArrayOf(f(sw * 3).toDouble(), f(sw * 2.4).toDouble()) else null) }
    fun segDist(px: Double, py: Double, ax: Double, ay: Double, bx: Double, by: Double): Double { val dx = bx - ax; val dy = by - ay; val l2 = dx * dx + dy * dy
        var t = if (l2 != 0.0) ((px - ax) * dx + (py - ay) * dy) / l2 else 0.0; t = max(0.0, min(1.0, t)); return hypot(px - (ax + t * dx), py - (ay + t * dy)) }
    /** simplifies a freehand stroke (Ramer-Douglas-Peucker, [eps] in page-width units) so stored strokes stay small */
    fun simplify(pts: List<DoubleArray>, asp: Double, eps: Double = 0.0012): List<DoubleArray> {
        if (pts.size < 3) return pts; val keep = BooleanArray(pts.size); keep[0] = true; keep[pts.size - 1] = true
        val stack = ArrayDeque<Pair<Int, Int>>(); stack.add(0 to pts.size - 1)
        while (stack.isNotEmpty()) { val (s, e) = stack.removeLast(); var best = -1; var bd = 0.0
            for (i in s + 1 until e) { val d = segDist(pts[i][0], pts[i][1] * asp, pts[s][0], pts[s][1] * asp, pts[e][0], pts[e][1] * asp); if (d > bd) { bd = d; best = i } }
            if (best >= 0 && bd > eps) { keep[best] = true; stack.add(s to best); stack.add(best to e) } }
        return pts.filterIndexed { i, _ -> keep[i] }
    }
}
