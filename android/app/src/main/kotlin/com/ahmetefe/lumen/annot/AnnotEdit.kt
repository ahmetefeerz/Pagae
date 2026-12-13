package com.ahmetefe.lumen.annot

import com.ahmetefe.lumen.book.Annot
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * The reader's marks of one book while the native viewer edits them (plain Kotlin, tested on the JVM). The marks come in as
 * the web reader stores them (highlights, underlines, strike-throughs, notes, pen and highlighter strokes, shapes, text
 * boxes); new marks, moves, recolours and deletions are kept as operations with undo and redo, and handed back as the
 * net change: a mark added here and deleted again never leaves, an edit of one added here changes the addition.
 */
class AnnotEdit(items: JSONArray, private val pageCount: Int) {
    companion object {
        val COLORS = linkedMapOf("yellow" to "#fde047", "green" to "#86efac", "red" to "#f87171", "blue" to "#93c5fd", "pink" to "#f9a8d4", "black" to "#26262b", "white" to "#fafafa")
        val TEXT_COLORS = listOf("yellow", "green", "red", "blue")
        val DRAW_COLORS = listOf("black", "red", "blue", "green", "yellow", "white")
        val TYPES = setOf("hl", "ul", "st", "note", "ink", "shape", "text", "img")
        fun hex(c: String?) = COLORS[c] ?: c?.takeIf { Regex("^#[0-9a-fA-F]{6}$").matches(it) } ?: "#fde047"
    }
    /** the marks as they are now (each a web-format object; new ones have an id starting with "n:") */
    val items = ArrayList<JSONObject>()
    private var seq = 0
    private sealed class Op { class Add(val a: JSONObject) : Op(); class Del(val a: JSONObject, val idx: Int) : Op(); class Upd(val id: String, val before: JSONObject, val after: JSONObject) : Op() }
    private val undoS = ArrayList<List<Op>>(); private val redoS = ArrayList<List<Op>>(); private var group: ArrayList<Op>? = null
    val canUndo get() = undoS.isNotEmpty(); val canRedo get() = redoS.isNotEmpty()
    var version = 0; private set

    init { for (i in 0 until items.length()) { val o = items.optJSONObject(i) ?: continue; val p = o.optInt("page", -1); if (p in 0 until pageCount && o.optString("type") in TYPES && o.optString("id").isNotEmpty()) this.items.add(JSONObject(o.toString())) } }

    fun forPage(p: Int) = items.filter { it.optInt("page") == p }
    fun begin() { group = ArrayList() }
    fun end() { val g = group; group = null; if (!g.isNullOrEmpty()) commit(g) }
    private fun rec(op: Op) { val g = group; if (g != null) g.add(op) else commit(listOf(op)) }
    private fun commit(g: List<Op>) { undoS.add(g); if (undoS.size > 100) undoS.removeAt(0); redoS.clear(); version++ }

    fun add(a: JSONObject): JSONObject { a.put("id", "n:" + (++seq)); a.put("t", System.currentTimeMillis()); items.add(a); rec(Op.Add(a)); return a }
    fun remove(id: String) { val k = items.indexOfFirst { it.optString("id") == id }; if (k < 0) return; val a = items.removeAt(k); rec(Op.Del(a, k)) }
    fun update(id: String, patch: JSONObject) { val a = items.firstOrNull { it.optString("id") == id } ?: return; val before = JSONObject()
        for (k in patch.keys()) before.put(k, a.opt(k) ?: JSONObject.NULL); for (k in patch.keys()) a.put(k, patch.get(k)); rec(Op.Upd(id, before, JSONObject(patch.toString()))) }
    private fun apply(op: Op, inverse: Boolean) {
        when (op) {
            is Op.Upd -> items.firstOrNull { it.optString("id") == op.id }?.let { a -> val src = if (inverse) op.before else op.after; for (k in src.keys()) { val v = src.get(k); if (v == JSONObject.NULL) a.remove(k) else a.put(k, v) } }
            is Op.Add -> if (inverse) items.removeAll { it.optString("id") == op.a.optString("id") } else if (items.none { it.optString("id") == op.a.optString("id") }) items.add(op.a)
            is Op.Del -> if (inverse) { if (items.none { it.optString("id") == op.a.optString("id") }) items.add(min(op.idx, items.size), op.a) } else items.removeAll { it.optString("id") == op.a.optString("id") }
        }
    }
    fun undo(): Boolean { val g = undoS.removeLastOrNull() ?: return false; for (i in g.indices.reversed()) apply(g[i], true); redoS.add(g); version++; return true }
    fun redo(): Boolean { val g = redoS.removeLastOrNull() ?: return false; for (op in g) apply(op, false); undoS.add(g); version++; return true }

    /** the net change for the web reader: additions (without our ids), deletions and updates of its own marks.
     *  The action sits under "do" because "op" is a mark's own opacity. */
    fun ops(original: Set<String>): JSONArray {
        val out = JSONArray(); val now = items.associateBy { it.optString("id") }
        for (a in items) if (a.optString("id").startsWith("n:")) out.put(JSONObject(a.toString()).apply { remove("id"); remove("t") }.put("do", "add"))
        for (id in original) { val a = now[id]; if (a == null) out.put(JSONObject().put("do", "del").put("id", id)) }
        return out
    }
    /** updates of the web reader's own marks: compared with how they came in */
    fun updates(originalItems: Map<String, JSONObject>): JSONArray { val out = JSONArray()
        for (a in items) { val id = a.optString("id"); val o = originalItems[id] ?: continue; val patch = JSONObject()
            for (k in listOf("color", "text", "txt", "x", "y", "pts", "a", "b", "size")) { val v = a.opt(k); val w = o.opt(k); if (v != null && v.toString() != w?.toString()) patch.put(k, v) }
            if (patch.length() > 0) out.put(JSONObject().put("do", "upd").put("id", id).put("patch", patch)) }
        return out }

    // ---- drawing and finding ---------------------------------------------------------------------------------------------
    private fun pts(o: JSONObject, k: String) = o.optJSONArray(k)?.let { a -> List(a.length()) { val p = a.optJSONArray(it); doubleArrayOf(p?.optDouble(0) ?: 0.0, p?.optDouble(1) ?: 0.0) } } ?: emptyList()
    private fun pair(o: JSONObject, k: String) = o.optJSONArray(k)?.let { doubleArrayOf(it.optDouble(0), it.optDouble(1)) } ?: doubleArrayOf(0.0, 0.0)
    private fun color(o: JSONObject) = Annot.color(hex(o.optString("color"))) ?: 0xFFFDE047.toInt()
    /** a mark as the painter draws it ([asp]: page height / width); text boxes are drawn separately */
    fun paintable(o: JSONObject, asp: Double): Annot? = when (o.optString("type")) {
        "hl", "ul", "st" -> o.optJSONArray("rects")?.let { rs -> Annot.Boxes(o.optString("type"), color(o), List(rs.length()) { val r = rs.getJSONArray(it); FloatArray(4) { j -> r.optDouble(j).toFloat() } }) }
        "note" -> Annot.Pin(o.optDouble("x").toFloat(), o.optDouble("y").toFloat(), color(o))
        "ink", "shape" -> { val ink = o.optString("type") == "ink"; val w = o.optDouble("w", 0.003)
            val s = AnnotGeom.stroke(ink, o.optString("tool"), w, if (o.has("op")) o.optDouble("op") else null, o.optBoolean("dash"))
            val d = if (ink) AnnotGeom.pathD(pts(o, "pts"), asp) else AnnotGeom.shapeD(o.optString("shape"), pair(o, "a"), pair(o, "b"), w, asp)
            if (d.isEmpty()) null else Annot.Stroke(d, color(o), s.w.toFloat(), s.op.toFloat(), s.round, s.dash?.let { floatArrayOf(it[0].toFloat(), it[1].toFloat()) }, s.hi) }
        else -> null
    }
    fun bbox(a: JSONObject): DoubleArray {
        a.optJSONArray("rects")?.let { rs -> var x0 = 1.0; var y0 = 1.0; var x1 = 0.0; var y1 = 0.0; for (i in 0 until rs.length()) { val r = rs.getJSONArray(i); x0 = min(x0, r.getDouble(0)); y0 = min(y0, r.getDouble(1)); x1 = max(x1, r.getDouble(0) + r.getDouble(2)); y1 = max(y1, r.getDouble(1) + r.getDouble(3)) }; return doubleArrayOf(x0, y0, x1, y1) }
        return when (a.optString("type")) { "note" -> doubleArrayOf(a.optDouble("x") - 0.02, a.optDouble("y") - 0.02, a.optDouble("x") + 0.02, a.optDouble("y") + 0.02)
            "text" -> doubleArrayOf(a.optDouble("x"), a.optDouble("y"), a.optDouble("x") + a.optDouble("w", 0.3), a.optDouble("y") + 0.04)
            "img" -> doubleArrayOf(a.optDouble("x"), a.optDouble("y"), a.optDouble("x") + a.optDouble("w", 0.3), a.optDouble("y") + a.optDouble("w", 0.3) * a.optDouble("asp", 1.0) * 0.7)
            "ink" -> { val p = pts(a, "pts"); if (p.isEmpty()) doubleArrayOf(0.0, 0.0, 0.0, 0.0) else doubleArrayOf(p.minOf { it[0] }, p.minOf { it[1] }, p.maxOf { it[0] }, p.maxOf { it[1] }) }
            else -> { val x = pair(a, "a"); val y = pair(a, "b"); doubleArrayOf(min(x[0], y[0]), min(x[1], y[1]), max(x[0], y[0]), max(x[1], y[1])) } }
    }
    /** the topmost mark on page [p] near (x, y) (fractions of the page; [r] the reach in page-width units), as the web reader finds it */
    fun hit(p: Int, x: Double, y: Double, asp: Double, r: Double = 0.02): JSONObject? {
        val X = x; val Y = y * asp
        for (a in forPage(p).asReversed()) {
            var d = Double.POSITIVE_INFINITY
            val rs = a.optJSONArray("rects")
            if (rs != null) { for (i in 0 until rs.length()) { val q = rs.getJSONArray(i); if (x >= q.getDouble(0) - 0.004 && x <= q.getDouble(0) + q.getDouble(2) + 0.004 && y >= q.getDouble(1) - 0.004 && y <= q.getDouble(1) + q.getDouble(3) + 0.004) { d = 0.0; break } } }
            else when (a.optString("type")) {
                "note" -> d = hypot(X - a.optDouble("x"), Y - a.optDouble("y") * asp) - 0.012
                "text", "img" -> { val b = bbox(a); d = if (x >= b[0] - 0.01 && x <= b[2] + 0.01 && y >= b[1] - 0.01 && y <= b[3] + 0.02) 0.0 else d }
                "ink" -> { val ps = pts(a, "pts"); val w = a.optDouble("w", 0.003); for (k in ps.indices) { val pp = ps[k]; val q = ps.getOrElse(k + 1) { pp }; d = min(d, AnnotGeom.segDist(X, Y, pp[0], pp[1] * asp, q[0], q[1] * asp) - w * (if (a.optString("tool") == "hi") 1.6 else 0.5)) } }
                "shape" -> { val A = pair(a, "a"); val B = pair(a, "b"); val x0 = A[0]; val y0 = A[1] * asp; val x1 = B[0]; val y1 = B[1] * asp
                    d = when (a.optString("shape")) {
                        "rect" -> minOf(AnnotGeom.segDist(X, Y, x0, y0, x1, y0), AnnotGeom.segDist(X, Y, x1, y0, x1, y1), AnnotGeom.segDist(X, Y, x1, y1, x0, y1), AnnotGeom.segDist(X, Y, x0, y1, x0, y0))
                        "ellipse" -> { val cx = (x0 + x1) / 2; val cy = (y0 + y1) / 2; val rx = max(abs(x1 - x0) / 2, 1e-3); val ry = max(abs(y1 - y0) / 2, 1e-3); abs(hypot((X - cx) / rx, (Y - cy) / ry) - 1) * min(rx, ry) }
                        else -> if (a.optString("shape").startsWith("tpl:")) (if (X >= min(x0, x1) - 0.01 && X <= max(x0, x1) + 0.01 && Y >= min(y0, y1) - 0.01 && Y <= max(y0, y1) + 0.01) 0.0 else Double.POSITIVE_INFINITY) else AnnotGeom.segDist(X, Y, x0, y0, x1, y1) } }
            }
            if (d <= r) return a
        }
        return null
    }
    /** moves a mark by (dx, dy) (fractions of the page) as a patch; highlights stay with their text */
    fun movePatch(a: JSONObject, dx: Double, dy: Double): JSONObject? = when (a.optString("type")) {
        "note", "text", "img" -> JSONObject().put("x", (a.optDouble("x") + dx).coerceIn(0.0, 0.98)).put("y", (a.optDouble("y") + dy).coerceIn(0.0, 0.98))
        "ink" -> JSONObject().put("pts", JSONArray().apply { for (p in pts(a, "pts")) put(JSONArray().put(r4(p[0] + dx)).put(r4(p[1] + dy))) })
        "shape" -> { val A = pair(a, "a"); val B = pair(a, "b"); JSONObject().put("a", JSONArray().put(r4(A[0] + dx)).put(r4(A[1] + dy))).put("b", JSONArray().put(r4(B[0] + dx)).put(r4(B[1] + dy))) }
        else -> null
    }
    private fun r4(v: Double) = Math.round(v.coerceIn(0.0, 1.0) * 1e4) / 1e4
}
