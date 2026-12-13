package com.ahmetefe.lumen.viewer

import kotlin.math.max
import kotlin.math.min

/**
 * Where each page of the native viewer sits, before zooming (plain Kotlin, tested on the JVM): pages one under the other
 * (continuous), one per screen side by side (single) or as two-page spreads with the cover alone (double); fitted to the
 * width or to the whole page; turned in quarter turns. Rectangles are in screen pixels at zoom 1; [cells] are the screens
 * of the paged modes.
 */
class ViewerLayout(val rects: List<Rect>, val width: Float, val height: Float, val cells: List<Rect>, val cellOf: IntArray) {
    data class Rect(val l: Float, val t: Float, val r: Float, val b: Float) { val w get() = r - l; val h get() = b - t; val cx get() = (l + r) / 2; val cy get() = (t + b) / 2
        fun hits(x: Float, y: Float) = x in l..r && y in t..b; fun overlaps(o: Rect) = l < o.r && r > o.l && t < o.b && b > o.t }
    enum class Mode { CONTINUOUS, SINGLE, DOUBLE }

    /** the page at a point of the content (zoom 1), or the nearest one */
    fun pageAt(x: Float, y: Float): Int { if (rects.isEmpty()) return -1; rects.indexOfFirst { it.hits(x, y) }.let { if (it >= 0) return it }
        return rects.indices.minBy { val r = rects[it]; val dx = max(0f, max(r.l - x, x - r.r)); val dy = max(0f, max(r.t - y, y - r.b)); dx * dx + dy * dy } }
    /** the spread (cell) a page belongs to in the paged modes; the page itself in continuous mode */
    fun cellFor(page: Int) = if (cells.isEmpty()) page else cellOf.getOrElse(page) { 0 }

    companion object {
        /** [sizes]: each page's width and height in points; [rot] 0/90/180/270; [fitPage]: whole page on screen instead of the width */
        fun make(sizes: List<FloatArray>, rot: Int, mode: Mode, vw: Float, vh: Float, fitPage: Boolean, gap: Float = 12f, margin: Float = 8f): ViewerLayout {
            val turned = sizes.map { if (((rot % 360) + 360) % 180 == 90) floatArrayOf(it[1], it[0]) else it }
            val rects = ArrayList<Rect>(); val cells = ArrayList<Rect>(); val cellOf = IntArray(sizes.size)
            if (sizes.isEmpty() || vw <= 0 || vh <= 0) return ViewerLayout(rects, max(1f, vw), max(1f, vh), cells, cellOf)
            when (mode) {
                Mode.CONTINUOUS -> { var y = margin; val avail = vw - 2 * margin
                    for (s in turned) { val k = if (fitPage) min(avail / s[0], (vh - 2 * margin) / s[1]) else avail / s[0]; val w = s[0] * k; val h = s[1] * k; val l = (vw - w) / 2
                        rects.add(Rect(l, y, l + w, y + h)); y += h + gap }
                    return ViewerLayout(rects, vw, max(vh, y - gap + margin), cells, cellOf) }
                else -> {
                    val spreads = ArrayList<List<Int>>()
                    if (mode == Mode.SINGLE) for (i in turned.indices) spreads.add(listOf(i)) else { spreads.add(listOf(0)); var i = 1; while (i < turned.size) { spreads.add(if (i + 1 < turned.size) listOf(i, i + 1) else listOf(i)); i += 2 } }
                    val out = arrayOfNulls<Rect>(turned.size)
                    for ((ci, sp) in spreads.withIndex()) {
                        val cl = ci * vw; cells.add(Rect(cl, 0f, cl + vw, vh))
                        val tw = sp.sumOf { turned[it][0].toDouble() }.toFloat(); val th = sp.maxOf { turned[it][1] }
                        val avail = vw - 2 * margin; val k = if (fitPage || mode == Mode.DOUBLE) min(avail / tw, (vh - 2 * margin) / th) else avail / tw
                        var x = cl + (vw - tw * k) / 2
                        for (i in sp) { val w = turned[i][0] * k; val h = turned[i][1] * k; val t = if (h <= vh) (vh - h) / 2 else margin; out[i] = Rect(x, t, x + w, t + h); x += w; cellOf[i] = ci }
                    }
                    rects.addAll(out.map { it!! })
                    return ViewerLayout(rects, vw * spreads.size, max(vh, rects.maxOf { it.b } + margin), cells, cellOf)
                }
            }
        }
        /** a box given as fractions of the unturned page (left, top, right, bottom) on the turned page rectangle [r] */
        fun box(b: FloatArray, r: Rect, rot: Int): Rect {
            val (l, t, rr, bb) = when (((rot % 360) + 360) % 360) { 90 -> listOf(1 - b[3], b[0], 1 - b[1], b[2]); 180 -> listOf(1 - b[2], 1 - b[3], 1 - b[0], 1 - b[1]); 270 -> listOf(b[1], 1 - b[2], b[3], 1 - b[0]); else -> listOf(b[0], b[1], b[2], b[3]) }
            return Rect(r.l + l * r.w, r.t + t * r.h, r.l + rr * r.w, r.t + bb * r.h)
        }
    }
}
