package com.ahmetefe.lumen.book

import org.json.JSONArray

/**
 * What the reader has marked in the book, as the native book shows it: highlights, underlines and strike-throughs (boxes),
 * pen strokes and shapes (paths) and note pins. The web app owns these and sends a copy; the native book only draws them,
 * onto the page pictures, so they bend with the paper. Reading the list trusts nothing: odd entries are skipped, sizes capped.
 */
sealed class Annot {
    /** [kind] "hl" | "ul" | "st"; boxes are left, top, width, height as fractions of the page */
    class Boxes(val kind: String, val color: Int, val rects: List<FloatArray>) : Annot()
    /** an SVG path in a box 1000 wide and 1000 x aspect high; [dash] on/off lengths in the same units; [marker] = a see-through highlighter stroke */
    class Stroke(val d: String, val color: Int, val width: Float, val opacity: Float, val round: Boolean, val dash: FloatArray?, val marker: Boolean) : Annot()
    class Pin(val x: Float, val y: Float, val color: Int) : Annot()

    companion object {
        const val MAX_ITEMS = 4000; const val MAX_PATH = 60_000
        /** "#rrggbb" -> opaque colour, or null */
        fun color(s: String?): Int? { val m = Regex("#?([0-9a-fA-F]{6})").matchEntire(s ?: "") ?: return null; return 0xFF000000.toInt() or m.groupValues[1].toInt(16) }
        private fun unit(v: Double) = v.isFinite() && v >= -0.5 && v <= 1.5
        fun parse(json: String?, pageCount: Int): Map<Int, List<Annot>> {
            val out = HashMap<Int, ArrayList<Annot>>(); if (json.isNullOrBlank()) return out
            val arr = try { JSONArray(json) } catch (_: Exception) { return out }
            for (i in 0 until minOf(arr.length(), MAX_ITEMS)) {
                val o = arr.optJSONObject(i) ?: continue; val page = o.optInt("p", -1); if (page !in 0 until pageCount) continue
                val c = color(o.optString("c")) ?: 0xFFFDE047.toInt()
                val a: Annot? = when (val k = o.optString("k")) {
                    "hl", "ul", "st" -> { val rs = o.optJSONArray("r"); val list = ArrayList<FloatArray>()
                        if (rs != null) for (j in 0 until minOf(rs.length(), 400)) { val r = rs.optJSONArray(j) ?: continue; if (r.length() < 4) continue
                            val v = DoubleArray(4) { r.optDouble(it, Double.NaN) }; if (v.all(::unit) && v[2] > 0 && v[3] > 0) list.add(FloatArray(4) { v[it].toFloat() }) }
                        if (list.isEmpty()) null else Boxes(k, c, list) }
                    "path" -> { val d = o.optString("d"); val w = o.optDouble("w", 0.0); val op = o.optDouble("op", 1.0)
                        val dash = o.optString("dash").trim().split(Regex("[ ,]+")).mapNotNull { it.toFloatOrNull() }.filter { it > 0 }
                        if (d.isEmpty() || d.length > MAX_PATH || !w.isFinite() || w <= 0 || !Regex("[MmLlHhVvCcSsQqTtAaZz0-9eE+\\-., ]+").matches(d)) null
                        else Stroke(d, c, w.toFloat().coerceIn(0.2f, 120f), (if (op.isFinite()) op else 1.0).toFloat().coerceIn(0.05f, 1f), o.optString("cap", "round") != "butt", if (dash.size >= 2) dash.take(2).toFloatArray() else null, o.optBoolean("hi", false)) }
                    "pin" -> { val x = o.optDouble("x", Double.NaN); val y = o.optDouble("y", Double.NaN); if (unit(x) && unit(y)) Pin(x.toFloat(), y.toFloat(), c) else null }
                    else -> null
                }
                if (a != null) out.getOrPut(page) { ArrayList() }.add(a)
            }
            return out
        }
    }
}
