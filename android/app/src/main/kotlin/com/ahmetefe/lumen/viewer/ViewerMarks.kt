package com.ahmetefe.lumen.viewer

import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.view.MotionEvent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.ahmetefe.lumen.PdfEngine
import com.ahmetefe.lumen.annot.AnnotEdit
import com.ahmetefe.lumen.annot.AnnotGeom
import com.ahmetefe.lumen.annot.AnnotPaint
import com.ahmetefe.lumen.book.Annot
import com.ahmetefe.lumen.book.BookSelect
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Marking in the native viewer: shows the reader's marks over the pages and makes new ones - pen, highlighter pen, eraser,
 * rectangle, ellipse, line, arrow, sticky note, text box, and highlight / underline / strike-through of selected text (long
 * press, then drag). A tap picks a mark: recolour, move by dragging, edit its text, delete. Undo and redo. Everything is
 * kept in [edit] and handed back to the web reader (which stores marks) when the viewer closes.
 */
class ViewerMarks(private val view: PdfPagesView, val edit: AnnotEdit, private val sizes: List<FloatArray>, private val doc: String) {
    var tool by mutableStateOf("none"); var color by mutableStateOf("red"); var width by mutableStateOf(0.0035)
    /** auto shape: a rough pen line, oval or box becomes a clean one (as the web's "Auto shape") */
    var auto by mutableStateOf(false)
    var selected by mutableStateOf<JSONObject?>(null)
    /** text picked with a long press: page, the boxes and the text */
    var textSel by mutableStateOf<Triple<Int, List<FloatArray>, String>?>(null)
    var version by mutableIntStateOf(0)
    /** asks the screen for a note's or text box's words: (initial text, done(text)) */
    var askText: ((String, (String) -> Unit) -> Unit)? = null
    private val worker = Executors.newSingleThreadExecutor()
    private var live: MutableList<DoubleArray>? = null; private var livePage = -1; private var shapeA: DoubleArray? = null; private var shapeB: DoubleArray? = null; private var shapeMoved = false
    private var selAnchor: DoubleArray? = null; private var dragFrom: DoubleArray? = null; private var dragBy = doubleArrayOf(0.0, 0.0)
    private fun asp(p: Int) = (sizes[p][1] / sizes[p][0]).toDouble()
    private fun changed() { version++; view.invalidate() }

    init {
        view.overlay = { c, p, w, h -> draw(c, p, w, h) }
        view.onTapPage = { p, x, y -> tap(p, x, y) }
        view.onLongPress = { p, x, y -> longPress(p, x, y) }
        view.tool = { a, p, x, y -> touch(a, p, x, y) }
    }
    fun pick(t: String) { tool = t; selected = null; textSel = null; view.capture = t != "none"; changed() }

    // ---- touches ---------------------------------------------------------------------------------------------------------
    private fun tap(p: Int, x: Double, y: Double): Boolean {
        if (tool != "none") return true
        if (textSel != null) { textSel = null; view.capture = false; changed(); return true }
        val hit = edit.hit(p, x, y, asp(p)); selected = hit; view.capture = hit != null; changed(); return hit != null
    }
    private fun longPress(p: Int, x: Double, y: Double) {
        if (tool != "none" || !PdfEngine.textSupported) return
        selected = null; selAnchor = doubleArrayOf(x, y); livePage = p; view.capture = true
        worker.execute { val s = PdfEngine.select(doc, p, x, y, x, y); view.post { if (s != null) { textSel = Triple(p, s.boxes, s.text); changed() } else { view.capture = false } } }
    }
    private fun touch(a: Int, p: Int, x: Double, y: Double) {
        val pt = doubleArrayOf(Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4)
        if (selAnchor != null && tool == "none") {                                  // extending a text selection
            when (a) { MotionEvent.ACTION_MOVE -> { val an = selAnchor!!; worker.execute { val s = PdfEngine.select(doc, livePage, an[0], an[1], x, y); view.post { if (s != null && selAnchor != null) { textSel = Triple(livePage, s.boxes, s.text); changed() } } } }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { selAnchor = null; if (textSel == null) view.capture = false } }
            return
        }
        val sel = selected
        if (tool == "none" && sel != null) {                                        // moving the picked mark
            when (a) {
                MotionEvent.ACTION_DOWN -> { if (edit.hit(p, x, y, asp(p), 0.04)?.optString("id") == sel.optString("id")) { dragFrom = pt; dragBy = doubleArrayOf(0.0, 0.0) } else { selected = null; view.capture = false; changed() } }
                MotionEvent.ACTION_MOVE -> dragFrom?.let { dragBy = doubleArrayOf(pt[0] - it[0], pt[1] - it[1]); changed() }
                MotionEvent.ACTION_UP -> { if (dragFrom != null && (abs(dragBy[0]) > 0.002 || abs(dragBy[1]) > 0.002)) edit.movePatch(sel, dragBy[0], dragBy[1])?.let { edit.update(sel.optString("id"), it) }
                    dragFrom = null; dragBy = doubleArrayOf(0.0, 0.0); changed() }
                else -> { dragFrom = null; changed() } }
            return
        }
        when (tool) {
            "pen", "hi" -> when (a) {
                MotionEvent.ACTION_DOWN -> { live = mutableListOf(pt); livePage = p; changed() }
                MotionEvent.ACTION_MOVE -> { live?.let { l -> val q = l.last(); if (abs(q[0] - pt[0]) + abs(q[1] - pt[1]) > 0.0015) { l.add(pt); changed() } } }
                MotionEvent.ACTION_UP -> { live?.let { l -> val snap = if (auto && tool != "hi") com.ahmetefe.lumen.annot.Templates.recognize(l, asp(livePage)) else null
                    if (snap != null) edit.add(JSONObject().put("page", livePage).put("type", "shape").put("shape", snap.first).put("a", JSONArray().put(r4d(snap.second[0])).put(r4d(snap.second[1]))).put("b", JSONArray().put(r4d(snap.third[0])).put(r4d(snap.third[1])))
                        .put("w", width).put("color", color).put("op", 1.0).put("dash", false).put("text", "")) else {
                    val pts = AnnotGeom.simplify(l, asp(livePage)); edit.add(JSONObject().put("page", livePage).put("type", "ink").put("tool", tool).put("w", width).put("color", color).put("op", if (tool == "hi") 0.5 else 1.0).put("dash", false)
                    .put("pts", JSONArray().apply { for (q in pts) put(JSONArray().put(q[0]).put(q[1])) })) } }; live = null; changed() }
                else -> { live = null; changed() } }
            "eraser" -> when (a) {
                MotionEvent.ACTION_DOWN -> { edit.begin(); erase(p, x, y) }
                MotionEvent.ACTION_MOVE -> erase(p, x, y)
                else -> { edit.end(); changed() } }
            "rect", "ellipse", "line", "arrow" -> when (a) {
                MotionEvent.ACTION_DOWN -> { shapeA = pt; shapeB = pt; livePage = p; changed() }
                MotionEvent.ACTION_MOVE -> { shapeB = pt; changed() }
                MotionEvent.ACTION_UP -> { val A = shapeA; val B = shapeB; if (A != null && B != null && abs(A[0] - B[0]) + abs(A[1] - B[1]) > 0.01)
                    edit.add(JSONObject().put("page", livePage).put("type", "shape").put("shape", tool).put("a", JSONArray().put(A[0]).put(A[1])).put("b", JSONArray().put(B[0]).put(B[1])).put("w", width).put("color", color).put("op", 1.0).put("dash", false))
                    shapeA = null; shapeB = null; changed() }
                else -> { shapeA = null; shapeB = null; changed() } }
            else -> if (com.ahmetefe.lumen.annot.Templates.isTpl(tool)) when (a) {                 // a template: tap to drop it, drag to size it
                MotionEvent.ACTION_DOWN -> { shapeA = pt; shapeB = pt; shapeMoved = false; livePage = p; changed() }
                MotionEvent.ACTION_MOVE -> { val A = shapeA; if (A != null && (shapeMoved || abs(A[0] - pt[0]) + abs(A[1] - pt[1]) > 0.01)) { shapeMoved = true; shapeB = pt; changed() } }
                MotionEvent.ACTION_UP -> { var A = shapeA; var B = shapeB; if (A != null && B != null) { if (!shapeMoved) { val bx = com.ahmetefe.lumen.annot.Templates.defaultBox(tool, A[0], A[1], asp(livePage)); A = bx.first; B = bx.second }
                    edit.add(JSONObject().put("page", livePage).put("type", "shape").put("shape", tool).put("a", JSONArray().put(r4d(A[0])).put(r4d(A[1]))).put("b", JSONArray().put(r4d(B[0])).put(r4d(B[1])))
                        .put("w", width).put("color", color).put("op", 1.0).put("dash", false).put("text", "")) }
                    shapeA = null; shapeB = null; changed() }
                else -> { shapeA = null; shapeB = null; changed() } }
        }
        when (tool) {
            "note" -> if (a == MotionEvent.ACTION_UP) askText?.invoke("") { t -> if (t.isNotBlank()) { edit.add(JSONObject().put("page", p).put("type", "note").put("x", pt[0]).put("y", pt[1]).put("text", t.trim().take(4000)).put("color", if (color in AnnotEdit.TEXT_COLORS) color else "yellow")); changed() } }
            "text" -> if (a == MotionEvent.ACTION_UP) askText?.invoke("") { t -> if (t.isNotBlank()) { edit.add(JSONObject().put("page", p).put("type", "text").put("x", min(pt[0], 0.6)).put("y", pt[1]).put("w", 0.38).put("rot", 0).put("txt", t.take(4000))
                .put("font", "sans").put("size", 22).put("b", 0).put("i", 0).put("u", 0).put("color", AnnotEdit.hex(color).let { if (color == "yellow" || color == "white") "#111111" else it }).put("align", "left")); changed() } }
        }
    }
    private fun erase(p: Int, x: Double, y: Double) { edit.hit(p, x, y, asp(p), 0.015)?.let { if (it.optString("type") in setOf("ink", "shape")) { edit.remove(it.optString("id")); changed() } } }

    // ---- actions from the bars -------------------------------------------------------------------------------------------
    fun markText(kind: String, c: String) { val s = textSel ?: return
        val rects = BookSelect.mergeLines(s.second).map { r -> JSONArray().put(r4(r[0])).put(r4(r[1])).put(r4(r[2])).put(r4(r[3])) }
        if (rects.isNotEmpty()) edit.add(JSONObject().put("page", s.first).put("type", kind).put("color", c).put("rects", JSONArray(rects)).put("text", s.third.take(400)))
        textSel = null; view.capture = false; changed() }
    fun clearText() { textSel = null; view.capture = false; changed() }
    fun recolor(c: String) { val s = selected ?: return; edit.update(s.optString("id"), JSONObject().put("color", if (s.optString("type") == "text") AnnotEdit.hex(c) else c)); changed() }
    fun deleteSelected() { val s = selected ?: return; edit.remove(s.optString("id")); selected = null; view.capture = false; changed() }
    fun editSelectedText() { val s = selected ?: return; val key = if (s.optString("type") == "text") "txt" else "text"
        askText?.invoke(s.optString(key)) { t -> if (t.isNotBlank()) { edit.update(s.optString("id"), JSONObject().put(key, t.take(4000))); changed() } } }
    fun undo() { if (edit.undo()) { selected = null; changed() } }
    fun redo() { if (edit.redo()) { selected = null; changed() } }
    fun release() { worker.shutdownNow() }
    private fun r4(v: Float) = Math.round(v.toDouble().coerceIn(0.0, 1.0) * 1e4) / 1e4
    private fun r4d(v: Double) = Math.round(v.coerceIn(0.0, 1.0) * 1e4) / 1e4

    // ---- drawing ---------------------------------------------------------------------------------------------------------
    private val selPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFF7482F5.toInt(); strokeWidth = 3f; pathEffect = DashPathEffect(floatArrayOf(10f, 7f), 0f) }
    private val textSelPaint = Paint().apply { color = 0x553D7CFF }
    private fun draw(c: Canvas, p: Int, w: Float, h: Float) {
        val asp = h / w.toDouble(); val list = edit.forPage(p); val sel = selected?.optString("id")
        val paint = ArrayList<Annot>()
        for (a in list) { val moved = if (a.optString("id") == sel && dragFrom != null) edit.movePatch(a, dragBy[0], dragBy[1])?.let { patch -> JSONObject(a.toString()).also { for (k in patch.keys()) it.put(k, patch.get(k)) } } ?: a else a
            when (moved.optString("type")) { "text" -> drawText(c, moved, w, h); "img" -> drawImg(c, moved, w, h); else -> edit.paintable(moved, asp)?.let { paint.add(it) } } }
        AnnotPaint.paint(c, paint, w, h, false)
        if (livePage == p) {
            live?.let { l -> val s = AnnotGeom.stroke(true, tool, width, null, false); edit.paintable(JSONObject().put("type", "ink").put("tool", tool).put("w", width).put("color", color).put("pts", JSONArray().apply { for (q in l) put(JSONArray().put(q[0]).put(q[1])) }), asp)?.let { AnnotPaint.paint(c, listOf(it), w, h, false) }; s }
            val A = shapeA; val B = shapeB; if (A != null && B != null && (!com.ahmetefe.lumen.annot.Templates.isTpl(tool) || shapeMoved)) edit.paintable(JSONObject().put("type", "shape").put("shape", tool).put("a", JSONArray().put(A[0]).put(A[1])).put("b", JSONArray().put(B[0]).put(B[1])).put("w", width).put("color", color), asp)?.let { AnnotPaint.paint(c, listOf(it), w, h, false) }
        }
        selected?.takeIf { it.optInt("page") == p }?.let { a -> val b = edit.bbox(a); val dx = if (dragFrom != null) dragBy[0] else 0.0; val dy = if (dragFrom != null) dragBy[1] else 0.0
            c.drawRect(((b[0] + dx) * w - 8).toFloat(), ((b[1] + dy) * h - 8).toFloat(), ((b[2] + dx) * w + 8).toFloat(), ((b[3] + dy) * h + 8).toFloat(), selPaint) }
        textSel?.takeIf { it.first == p }?.let { s -> for (b in s.second) c.drawRect(b[0] * w, b[1] * h, b[2] * w, b[3] * h, textSelPaint) }
    }
    /** pictures and signatures (data URLs), decoded once and kept while they are on screen */
    private val pics = object : android.util.LruCache<String, android.graphics.Bitmap>(24 * 1024 * 1024) { override fun sizeOf(key: String, value: android.graphics.Bitmap) = value.byteCount }
    private fun drawImg(c: Canvas, a: JSONObject, w: Float, h: Float) {
        val src = a.optString("src"); if (!src.startsWith("data:image/")) return; val key = a.optString("id") + ":" + src.length + ":" + src.hashCode()
        val bmp = pics.get(key) ?: try { val b64 = src.substringAfter("base64,", ""); val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.also { pics.put(key, it) } } catch (_: Exception) { null } ?: return
        val pw = (a.optDouble("w", 0.3) * w).toFloat(); val ph = pw * a.optDouble("asp", bmp.height.toDouble() / bmp.width).toFloat(); val x = (a.optDouble("x") * w).toFloat(); val y = (a.optDouble("y") * h).toFloat()
        c.save(); c.rotate(a.optDouble("rot", 0.0).toFloat(), x + pw / 2, y + ph / 2); c.drawBitmap(bmp, null, android.graphics.RectF(x, y, x + pw, y + ph), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)); c.restore()
    }
    /** places a picture or signature (a data URL; asp = height / width) on the page in view, in the middle, as the web does */
    fun placeImage(src: String, asp: Double, width: Double) { val p = view.currentPage().coerceIn(0, sizes.size - 1)
        val a = edit.add(JSONObject().put("type", "img").put("page", p).put("x", r4d((1 - width) / 2)).put("y", 0.3).put("w", width).put("asp", asp).put("rot", 0).put("src", src)); pick("none"); selected = a; view.capture = true; changed() }
    /** a text box: its words wrapped to its width, in its size (1000ths of the page width), colour, weight and alignment */
    private fun drawText(c: Canvas, a: JSONObject, w: Float, h: Float) {
        val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = (a.optDouble("size", 22.0) / 1000 * w).toFloat(); color = (Annot.color(AnnotEdit.hex(a.optString("color", "#111111"))) ?: 0xFF111111.toInt())
            typeface = Typeface.create(when (a.optString("font")) { "serif" -> Typeface.SERIF; "mono" -> Typeface.MONOSPACE; else -> Typeface.SANS_SERIF }, when { a.optInt("b") == 1 && a.optInt("i") == 1 -> Typeface.BOLD_ITALIC; a.optInt("b") == 1 -> Typeface.BOLD; a.optInt("i") == 1 -> Typeface.ITALIC; else -> Typeface.NORMAL }); isUnderlineText = a.optInt("u") == 1 }
        val lw = max(1, (a.optDouble("w", 0.3) * w).toInt()); val align = when (a.optString("align")) { "center" -> Layout.Alignment.ALIGN_CENTER; "right" -> Layout.Alignment.ALIGN_OPPOSITE; else -> Layout.Alignment.ALIGN_NORMAL }
        val lay = StaticLayout(a.optString("txt"), tp, lw, align, 1.15f, 0f, false)
        c.save(); val x = (a.optDouble("x") * w).toFloat(); val y = (a.optDouble("y") * h).toFloat(); c.rotate(a.optDouble("rot", 0.0).toFloat(), x + lw / 2f, y + lay.height / 2f); c.translate(x, y); lay.draw(c); c.restore()
    }
}
