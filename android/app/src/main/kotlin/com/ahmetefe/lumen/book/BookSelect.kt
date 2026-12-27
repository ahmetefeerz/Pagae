package com.ahmetefe.lumen.book

import org.json.JSONArray
import org.json.JSONObject

/**
 * Text selection in the native book, the parts that need no screen: lines of selected text merged into one box per line (as the
 * web reader's Annots.mergeRects does with the browser's boxes), where the open pages sit on the screen, and the marks made in
 * the native book, handed back to the web app (which owns them) as additions in its own form.
 */
object BookSelect {
    /** the four colours with a meaning, in the web app's order and names */
    val COLORS = listOf("yellow", "green", "red", "blue")
    val HEX = mapOf("yellow" to 0xFFFDE047.toInt(), "green" to 0xFF86EFAC.toInt(), "red" to 0xFFF87171.toInt(), "blue" to 0xFF93C5FD.toInt())

    /**
     * Boxes (left, top, right, bottom as fractions of the page) merged per text line: boxes that overlap in height by more than
     * half the smaller one and touch sideways (within 0.8 line heights) become one. Returns left, top, width, height.
     */
    fun mergeLines(boxes: List<FloatArray>): List<FloatArray> {
        val rs = boxes.filter { it.size >= 4 && it[2] - it[0] > 0.0005f && it[3] - it[1] > 0.0005f }.map { floatArrayOf(it[0], it[1], it[2], it[3]) }
            .sortedWith(compareBy<FloatArray> { it[1] }.thenBy { it[0] })
        fun joins(o: FloatArray, r: FloatArray): Boolean { val ov = minOf(o[3], r[3]) - maxOf(o[1], r[1]); val mh = minOf(o[3] - o[1], r[3] - r[1]); val lh = o[3] - o[1]; return ov > mh * 0.55f && r[0] <= o[2] + lh * 0.8f && r[2] >= o[0] - lh * 0.8f }
        fun grow(o: FloatArray, r: FloatArray) { o[0] = minOf(o[0], r[0]); o[2] = maxOf(o[2], r[2]); o[1] = minOf(o[1], r[1]); o[3] = maxOf(o[3], r[3]) }
        val out = ArrayList<FloatArray>()
        for (r in rs) { val last = out.firstOrNull { joins(it, r) }; if (last != null) grow(last, r) else out.add(r) }
        // the web app stops after one pass; a word given out of order can leave a line in two pieces that only meet once both have grown
        var again = true
        while (again) { again = false; loop@ for (i in out.indices) for (j in i + 1 until out.size) if (joins(out[i], out[j]) || joins(out[j], out[i])) { grow(out[i], out[j]); out.removeAt(j); again = true; break@loop } }
        out.sortWith(compareBy<FloatArray> { it[1] }.thenBy { it[0] })
        return out.map { floatArrayOf(it[0].coerceIn(0f, 1f), it[1].coerceIn(0f, 1f), (it[2] - it[0]).coerceIn(0f, 1f), (it[3] - it[1]).coerceIn(0f, 1f)) }
    }

    /** a mark made in the native book: kind "hl" | "ul" | "st", a colour name, boxes (left, top, width, height) and the text */
    class Made(val page: Int, val kind: String, val color: String, val rects: List<FloatArray>, val text: String)

    /** [{op:"add", page, type, color, rects, text}] - the web app adds each as one annotation (text kept to 400 characters, as there) */
    fun ops(made: List<Made>): JSONArray = JSONArray().also { a ->
        for (m in made) {
            val rs = JSONArray(); for (r in m.rects) rs.put(JSONArray().put(r4(r[0])).put(r4(r[1])).put(r4(r[2])).put(r4(r[3])))
            a.put(JSONObject().put("op", "add").put("page", m.page).put("type", m.kind).put("color", m.color).put("rects", rs).put("text", m.text.take(400)))
        }
    }
    private fun r4(v: Float) = Math.round(v * 1e4) / 1e4

    /** the same mark as the native book draws it */
    fun annot(m: Made) = Annot.Boxes(m.kind, HEX[m.color] ?: 0xFFFDE047.toInt(), m.rects)
}

/**
 * Where the open pages are on the screen, frozen at the moment a selection starts (the book does not move while text is being
 * selected): a copy of the book camera and each visible page's place on the desk. Maps screen pixels (drawing pixels) to a page
 * and a point on it (fractions), and back. A lying page rises from the binding and falls to its edges ([bend]; a page's fifth
 * number is the u of its bound edge): taken as flat, a selection would lie a line too low.
 */
class PageMap(private val camera: BookCamera, private val pages: List<Pair<Int, DoubleArray>>, private val bend: Double = 0.0) {
    private fun rise(r: DoubleArray, u: Double, v: Double) = if (r.size < 5 || bend <= 0) 0.0 else Stack.restHeight(u.coerceIn(0.0, 1.0), v.coerceIn(0.0, 1.0), r[2], r[3], bend, r[4])
    val pageNumbers get() = pages.map { it.first }
    /** the page under a screen point and the point on it (0..1 each way), or null between / outside the pages */
    fun hit(px: Double, py: Double, margin: Double = 0.0): Triple<Int, Double, Double>? {
        for ((i, r) in pages) {
            var u = 0.0; var v = 0.0; var z = 0.0
            for (k in 0 until if (bend > 0) 6 else 1) { val w = camera.unproject(px, py, z); u = (w[0] - r[0]) / r[2]; v = (w[1] - r[1]) / r[3]; z = rise(r, u, v) }
            if (u >= -margin && u <= 1 + margin && v >= -margin && v <= 1 + margin) return Triple(i, u.coerceIn(0.0, 1.0), v.coerceIn(0.0, 1.0))
        }
        return null
    }
    /** a point on a page (fractions) -> screen pixel, or null when that page is not open */
    fun toScreen(page: Int, u: Double, v: Double): DoubleArray? { val r = pages.firstOrNull { it.first == page }?.second ?: return null; return camera.project(r[0] + u * r[2], r[1] + v * r[3], rise(r, u, v)) }
}
