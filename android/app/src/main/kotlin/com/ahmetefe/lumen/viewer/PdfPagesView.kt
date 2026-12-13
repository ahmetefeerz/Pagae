package com.ahmetefe.lumen.viewer

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.widget.OverScroller
import com.ahmetefe.lumen.PdfEngine
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingDeque
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * The native viewer's page surface (an Android View for steady 120 Hz scrolling): pages laid out by [ViewerLayout], pinch and
 * double-tap zoom up to 8x, flinging, paged modes that snap to a page or spread. Every page is drawn once at screen size
 * (kept in a memory-bounded cache) and, when zoomed in, the visible part is drawn again in sharp tiles at the zoom level, so
 * text stays crisp at any zoom without huge bitmaps. Rendering runs on one worker thread, the visible pages first.
 */
@SuppressLint("ViewConstructor")
class PdfPagesView(ctx: Context, private val doc: String, private val sizes: List<FloatArray>) : View(ctx) {
    var mode = ViewerLayout.Mode.CONTINUOUS; private set
    var rot = 0; private set
    var fitPage = false; private set
    var night = false; set(v) { field = v; invalidate() }
    var onPage: (Int) -> Unit = {}; var onTap: () -> Unit = {}
    /** draws over a page: the canvas is at the page's top-left corner, unturned, the page [w] x [h] pixels (the reader's marks) */
    var overlay: ((Canvas, Int, Float, Float) -> Unit)? = null
    /** a tap on a page (fractions of the unturned page); true when it was used (a mark picked), otherwise the bars toggle */
    var onTapPage: ((Int, Double, Double) -> Boolean)? = null
    var onLongPress: ((Int, Double, Double) -> Unit)? = null
    /** while set, one-finger touches go to [tool] (drawing, selecting) instead of moving the pages; two fingers still pan and zoom */
    var capture = false
    var tool: ((Int, Int, Double, Double) -> Unit)? = null      // action, page, x, y
    /** search matches to show: page -> boxes (fractions of the unturned page); [current] is drawn stronger */
    var marks: Map<Int, List<FloatArray>> = emptyMap(); set(v) { field = v; invalidate() }
    var current: Pair<Int, FloatArray>? = null; set(v) { field = v; invalidate() }

    private var layout: ViewerLayout? = null; private var zoom = 1f; private var sx = 0f; private var sy = 0f; private var lastPage = -1; private var gen = 0
    private val scroller = OverScroller(ctx); private val main = Handler(Looper.getMainLooper())
    private val worker = ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS, LinkedBlockingDeque())
    private val pending = HashSet<String>()
    private val maxMem = (Runtime.getRuntime().maxMemory() / 6).coerceIn(24L shl 20, 160L shl 20).toInt()
    private val bases = object : LruCache<String, Bitmap>(maxMem / 2) { override fun sizeOf(k: String, v: Bitmap) = v.byteCount }
    private val tiles = object : LruCache<String, Bitmap>(maxMem / 2) { override fun sizeOf(k: String, v: Bitmap) = v.byteCount }
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG); private val shade = Paint().apply { color = Color.argb(40, 0, 0, 0) }
    private val markPaint = Paint().apply { color = Color.argb(90, 255, 213, 79) }; private val curPaint = Paint().apply { color = Color.argb(150, 255, 152, 0) }
    private val invert = ColorMatrixColorFilter(ColorMatrix(floatArrayOf(-0.9f, 0f, 0f, 0f, 235f, 0f, -0.9f, 0f, 0f, 235f, 0f, 0f, -0.9f, 0f, 235f, 0f, 0f, 0f, 1f, 0f)))
    private val bg get() = if (night) Color.rgb(12, 12, 14) else Color.rgb(44, 46, 52)

    fun setOptions(mode: ViewerLayout.Mode, rot: Int, fitPage: Boolean) { val keep = currentPage(); this.mode = mode; this.rot = ((rot % 360) + 360) % 360; this.fitPage = fitPage; gen++; bases.evictAll(); tiles.evictAll(); relayout(keep) }
    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) { val keep = if (layout == null) -1 else currentPage(); relayout(keep) }
    private fun relayout(keepPage: Int) {
        if (width <= 0 || height <= 0) return
        layout = ViewerLayout.make(sizes, rot, mode, width.toFloat(), height.toFloat(), fitPage); zoom = 1f; sx = 0f; sy = 0f
        if (keepPage >= 0) goTo(keepPage, false) else invalidate()
    }
    fun currentPage(): Int { val l = layout ?: return max(0, lastPage); return l.pageAt((sx + width / 2f) / zoom, (sy + height / 3f) / zoom).coerceAtLeast(0) }
    /** shows a page (its top in continuous mode, its spread in the paged modes) */
    fun goTo(page: Int, animate: Boolean = true) {
        val l = layout ?: return; val p = page.coerceIn(0, sizes.size - 1); zoom = if (mode == ViewerLayout.Mode.CONTINUOUS) zoom else 1f
        val tx: Float; val ty: Float
        if (mode == ViewerLayout.Mode.CONTINUOUS) { tx = sx; ty = l.rects[p].t * zoom - 8f } else { val c = l.cells[l.cellFor(p)]; tx = c.l * zoom; ty = 0f }
        if (animate) animateTo(tx, ty) else { sx = tx; sy = ty; clamp(); changed() }
    }
    /** shows a box of a page (a search match) in the middle of the screen */
    fun show(page: Int, box: FloatArray) {
        val l = layout ?: return; val r = ViewerLayout.box(box, l.rects[page.coerceIn(0, sizes.size - 1)], rot)
        if (mode != ViewerLayout.Mode.CONTINUOUS && zoom == 1f) { goTo(page); return }
        animateTo(r.cx * zoom - width / 2f, r.cy * zoom - height / 2f)
    }
    private fun animateTo(tx: Float, ty: Float) { val fx = sx; val fy = sy
        ValueAnimator.ofFloat(0f, 1f).apply { duration = 260; interpolator = DecelerateInterpolator(); addUpdateListener { val t = it.animatedValue as Float; sx = fx + (tx - fx) * t; sy = fy + (ty - fy) * t; clamp(); changed() }; start() } }
    private fun clamp() { val l = layout ?: return; val cw = l.width * zoom; val ch = l.height * zoom
        sx = if (cw <= width) (cw - width) / 2 else sx.coerceIn(0f, cw - width); sy = if (ch <= height) (ch - height) / 2 else sy.coerceIn(0f, ch - height) }
    private fun changed() { invalidate(); val p = currentPage(); if (p != lastPage) { lastPage = p; onPage(p) } }

    // ---- gestures --------------------------------------------------------------------------------------------------------
    private var scaling = false
    /** this touch (down to the last finger up) zoomed: its remaining finger and its speed must not scroll or fling the pages */
    private var zoomedThisTouch = false
    private val scale = ScaleGestureDetector(ctx, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
        override fun onScaleBegin(d: ScaleGestureDetector): Boolean { scaling = true; zoomedThisTouch = true; scroller.forceFinished(true); return true }
        override fun onScale(d: ScaleGestureDetector): Boolean { zoomAround(zoom * d.scaleFactor, d.focusX, d.focusY); return true }
        override fun onScaleEnd(d: ScaleGestureDetector) { scaling = false; if (zoom < 1.02f && mode != ViewerLayout.Mode.CONTINUOUS) snap(0f) }
    })
    private val gestures = GestureDetector(ctx, object : GestureDetector.SimpleOnGestureListener() {
        override fun onDown(e: MotionEvent): Boolean { scroller.forceFinished(true); return true }
        override fun onScroll(e1: MotionEvent?, e2: MotionEvent, dx: Float, dy: Float): Boolean { if (scaling || zoomedThisTouch) return true; sx += dx; sy += dy; clamp(); changed(); return true }
        override fun onFling(e1: MotionEvent?, e2: MotionEvent, vx: Float, vy: Float): Boolean {
            if (zoomedThisTouch) { if (mode != ViewerLayout.Mode.CONTINUOUS && zoom <= 1.02f) snap(0f); return true }
            if (mode != ViewerLayout.Mode.CONTINUOUS && zoom <= 1.02f) { snap(vx); return true }
            val l = layout ?: return true; scroller.fling(sx.roundToInt(), sy.roundToInt(), -vx.roundToInt(), -vy.roundToInt(), 0, max(0, (l.width * zoom - width).roundToInt()), 0, max(0, (l.height * zoom - height).roundToInt()))
            postInvalidateOnAnimation(); return true }
        override fun onSingleTapConfirmed(e: MotionEvent): Boolean { val q = toPage(e.x, e.y); if (q != null && onTapPage?.invoke(q.first, q.second, q.third) == true) return true; performClick(); return true }
        override fun onLongPress(e: MotionEvent) { if (scaling || capture) return; val q = toPage(e.x, e.y) ?: return; onLongPress?.invoke(q.first, q.second, q.third) }
        override fun onDoubleTap(e: MotionEvent): Boolean { val to = if (zoom > 1.3f) 1f else 2.5f; val fx = e.x; val fy = e.y; val from = zoom
            ValueAnimator.ofFloat(0f, 1f).apply { duration = 220; addUpdateListener { zoomAround(from + (to - from) * (it.animatedValue as Float), fx, fy) }; start() }; return true }
    })
    private fun zoomAround(z: Float, fx: Float, fy: Float) { val nz = z.coerceIn(1f, 8f); val cx = (sx + fx) / zoom; val cy = (sy + fy) / zoom; zoom = nz; sx = cx * zoom - fx; sy = cy * zoom - fy; clamp(); changed() }
    /** the paged modes come to rest on a whole page or spread */
    private fun snap(vx: Float) { val l = layout ?: return; if (l.cells.isEmpty() || width <= 0) return
        val pos = sx / width; var c = when { vx < -600 -> floor(pos).toInt() + 1; vx > 600 -> ceil(pos).toInt() - 1; else -> pos.roundToInt() }
        c = c.coerceIn(0, l.cells.size - 1); animateTo(l.cells[c].l, 0f) }
    @SuppressLint("ClickableViewAccessibility")
    private var multi = false; private var toolPage = -1
    /** a plain tap (or an accessibility click) shows or hides the reader's bars */
    override fun performClick(): Boolean { super.performClick(); onTap(); return true }
    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (e.actionMasked == MotionEvent.ACTION_DOWN) zoomedThisTouch = false
        if (e.pointerCount > 1) { if (capture && !multi && toolPage >= 0) { tool?.invoke(MotionEvent.ACTION_CANCEL, toolPage, 0.0, 0.0); toolPage = -1 }; multi = true }
        if (capture && !multi && e.pointerCount == 1) {
            val q = (if (toolPage >= 0) toPageOf(toolPage, e.x, e.y) else toPage(e.x, e.y))
            when (e.actionMasked) { MotionEvent.ACTION_DOWN -> if (q != null) { toolPage = q.first; tool?.invoke(MotionEvent.ACTION_DOWN, q.first, q.second, q.third) }
                MotionEvent.ACTION_MOVE -> if (q != null && toolPage >= 0) tool?.invoke(MotionEvent.ACTION_MOVE, toolPage, q.second, q.third)
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { if (toolPage >= 0) tool?.invoke(e.actionMasked, toolPage, q?.second ?: 0.0, q?.third ?: 0.0); toolPage = -1 } }
            return true
        }
        if (e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL) { val was = multi; multi = false; if (was && capture) { scale.onTouchEvent(e); return true } }
        scale.onTouchEvent(e); gestures.onTouchEvent(e)
        if ((e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL) && mode != ViewerLayout.Mode.CONTINUOUS && zoom <= 1.02f && scroller.isFinished && !scaling) snap(0f)
        return true
    }
    /** a point of the view as (page, x, y): fractions of the unturned page; null off the pages */
    fun toPage(vx: Float, vy: Float): Triple<Int, Double, Double>? { val l = layout ?: return null; val cx = (sx + vx) / zoom; val cy = (sy + vy) / zoom
        val i = l.rects.indexOfFirst { it.hits(cx, cy) }; if (i < 0) return null; return toPageOf(i, vx, vy) }
    /** a point of the view on page [i] (may be outside it: kept to the page) */
    fun toPageOf(i: Int, vx: Float, vy: Float): Triple<Int, Double, Double>? { val l = layout ?: return null; val r = l.rects.getOrNull(i) ?: return null
        val u = (((sx + vx) / zoom - r.l) / r.w).toDouble().coerceIn(0.0, 1.0); val v = (((sy + vy) / zoom - r.t) / r.h).toDouble().coerceIn(0.0, 1.0)
        return when (rot) { 90 -> Triple(i, v, 1 - u); 180 -> Triple(i, 1 - u, 1 - v); 270 -> Triple(i, 1 - v, u); else -> Triple(i, u, v) } }
    override fun computeScroll() { if (scroller.computeScrollOffset()) { sx = scroller.currX.toFloat(); sy = scroller.currY.toFloat(); clamp(); changed(); postInvalidateOnAnimation() } }

    // ---- drawing ---------------------------------------------------------------------------------------------------------
    private val dst = RectF(); private val tileDst = RectF()                 // a page's place, a tile's place (kept apart: the overlay uses dst)
    private val blank = Paint()
    /** the pages on screen, read by the render thread: a request for a page scrolled far away is dropped instead of rendered */
    @Volatile private var nearLo = 0; @Volatile private var nearHi = -1
    override fun onDraw(c: Canvas) {
        c.drawColor(bg); val l = layout ?: return
        paint.colorFilter = if (night) invert else null; blank.color = if (night) Color.rgb(30, 30, 34) else Color.WHITE
        val vl = sx / zoom; val vt = sy / zoom; val vr = (sx + width) / zoom; val vb = (sy + height) / zoom
        var lo = -1; var hi = -1
        for (i in l.rects.indices) { val q = l.rects[i]; if (q.l < vr && q.r > vl && q.t < vb && q.b > vt) { if (lo < 0) lo = i; hi = i } }
        if (lo >= 0) { nearLo = lo; nearHi = hi }
        for (i in (if (lo < 0) IntRange.EMPTY else lo..hi)) {
            val r = l.rects[i]; if (!(r.l < vr && r.r > vl && r.t < vb && r.b > vt)) continue
            dst.set(r.l * zoom - sx, r.t * zoom - sy, r.r * zoom - sx, r.b * zoom - sy)
            c.drawRect(dst.left + 3, dst.top + 4, dst.right + 3, dst.bottom + 4, shade)
            val base = bases.get(key(i)); if (base != null) c.drawBitmap(base, null, dst, paint) else { c.drawRect(dst, blank); request(i, r) }
            if (zoom > 1.25f) drawTiles(c, i, r)
            overlay?.let { ov -> c.save(); c.clipRect(dst); c.translate(dst.left, dst.top); val w = dst.width(); val h = dst.height()
                when (rot) { 90 -> { c.translate(w, 0f); c.rotate(90f); ov(c, i, h, w) }; 180 -> { c.translate(w, h); c.rotate(180f); ov(c, i, w, h) }; 270 -> { c.translate(0f, h); c.rotate(270f); ov(c, i, h, w) }; else -> ov(c, i, w, h) }
                c.restore() }
            marks[i]?.let { boxes -> for (b in boxes) { val m = ViewerLayout.box(b, r, rot); c.drawRect(m.l * zoom - sx, m.t * zoom - sy, m.r * zoom - sx, m.b * zoom - sy, markPaint) } }
            current?.takeIf { it.first == i }?.let { (_, b) -> val m = ViewerLayout.box(b, r, rot); c.drawRect(m.l * zoom - sx, m.t * zoom - sy, m.r * zoom - sx, m.b * zoom - sy, curPaint) }
        }
        // nearby pages are drawn ahead, so scrolling finds them ready
        if (lo >= 0) for (i in intArrayOf(lo - 1, hi + 1, lo - 2, hi + 2)) if (i in sizes.indices && bases.get(key(i)) == null) request(i, l.rects[i])
    }
    private fun near(i: Int) = i >= nearLo - 3 && i <= nearHi + 3
    private fun key(i: Int) = "$gen:$i"
    private fun request(i: Int, r: ViewerLayout.Rect) {
        val k = key(i); if (!pending.add(k)) return; val g = gen; val w = max(8, r.w.roundToInt()); val h = max(8, r.h.roundToInt())
        worker.execute { val bmp = if (g == gen && near(i)) PdfEngine.renderTile(doc, i, w, h, 0, 0, w, h, rot) else null
            main.post { pending.remove(k); if (bmp != null && g == gen) { bases.put(k, bmp); invalidate() } } }
    }
    /** sharp tiles of the visible part of a page at the zoom level (levels of √2, so a level is used for a range of zooms) */
    private fun drawTiles(c: Canvas, i: Int, r: ViewerLayout.Rect) {
        val level = 2.0.pow(ceil(ln(zoom.toDouble()) / ln(2.0) * 2) / 2).toFloat().coerceAtMost(8f); val T = 512
        val pw = (r.w * level).roundToInt(); val ph = (r.h * level).roundToInt(); val k = zoom / level
        // the part of the page on screen, in the level's pixels
        val vx0 = ((sx - r.l * zoom) / k).coerceAtLeast(0f); val vy0 = ((sy - r.t * zoom) / k).coerceAtLeast(0f)
        val vx1 = ((sx + width - r.l * zoom) / k).coerceAtMost(pw.toFloat()); val vy1 = ((sy + height - r.t * zoom) / k).coerceAtMost(ph.toFloat()); if (vx1 <= vx0 || vy1 <= vy0) return
        for (ty in floor(vy0 / T).toInt()..floor((vy1 - 1) / T).toInt()) for (tx in floor(vx0 / T).toInt()..floor((vx1 - 1) / T).toInt()) {
            val x = tx * T; val y = ty * T; val tw = min(T, pw - x); val th = min(T, ph - y); if (tw <= 0 || th <= 0) continue
            val tk = "$gen:$i:$level:$tx:$ty"; val bmp = tiles.get(tk)
            if (bmp != null) { tileDst.set(r.l * zoom - sx + x * k, r.t * zoom - sy + y * k, r.l * zoom - sx + (x + tw) * k, r.t * zoom - sy + (y + th) * k); c.drawBitmap(bmp, null, tileDst, paint) }
            else if (pending.add(tk)) { val g = gen; worker.execute { val b = if (g == gen && near(i) && abs(levelNow() - level) < 0.01f) PdfEngine.renderTile(doc, i, pw, ph, x, y, tw, th, rot) else null
                main.post { pending.remove(tk); if (b != null && g == gen) { tiles.put(tk, b); invalidate() } } } }
        }
    }
    @Volatile private var zoomSeen = 1f
    private fun levelNow() = 2.0.pow(ceil(ln(zoomSeen.toDouble()) / ln(2.0) * 2) / 2).toFloat().coerceAtMost(8f)
    override fun invalidate() { zoomSeen = zoom; super.invalidate() }
    fun release() { gen++; worker.shutdownNow(); bases.evictAll(); tiles.evictAll() }
    override fun onDetachedFromWindow() { super.onDetachedFromWindow(); release() }
}
