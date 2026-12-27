package com.ahmetefe.lumen.book

import android.annotation.SuppressLint
import android.content.Context
import android.opengl.GLSurfaceView
import android.view.MotionEvent
import android.view.ViewConfiguration
import kotlin.math.hypot
import javax.microedition.khronos.egl.EGL10
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.egl.EGLDisplay

/**
 * The surface the native book is drawn on: OpenGL ES 3.0, 4x anti-aliased edges when the phone offers it, drawn on demand.
 * It also owns the drawing resolution: a ceiling from the graphics preset, lowered step by step when the phone cannot keep
 * its screen rate, and remembered per preset and screen size.
 */
@SuppressLint("ViewConstructor")
class BookView(ctx: Context, pageCount: Int, pageAspect: Double, source: PageSource, startPage: Int, private val look: BookLook, private val listener: BookEvents, annots: Map<Int, List<Annot>> = emptyMap()) : GLSurfaceView(ctx), BookEvents {
    val renderer: BookRenderer
    private val prefs = ctx.getSharedPreferences("pagae_book", Context.MODE_PRIVATE)
    private val slop = ViewConfiguration.get(ctx).scaledTouchSlop
    private var scaler: RenderScale? = null; private var fitKey = ""
    /** drawing pixels per view pixel */
    @Volatile private var ratio = 1.0

    init {
        setEGLContextClientVersion(3)
        setEGLConfigChooser(Msaa(if (look.quality == "low") 0 else 4))
        preserveEGLContextOnPause = true
        renderer = BookRenderer(ctx, pageCount, pageAspect, source, startPage, look, this, annots) { requestRender() }
        renderer.budgetMs = 1000.0 / (runCatching { @Suppress("DEPRECATION") (ctx.getSystemService(Context.WINDOW_SERVICE) as android.view.WindowManager).defaultDisplay.refreshRate.toDouble() }.getOrDefault(60.0)).coerceIn(30.0, 240.0)
        setRenderer(renderer); renderMode = RENDERMODE_WHEN_DIRTY
        isFocusable = true
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh); if (w <= 0 || h <= 0) return
        fitKey = "fit_${look.quality}_${minOf(w, h)}x${maxOf(w, h)}"
        val s = RenderScale(look.quality, w, h, prefs.getInt(fitKey, 0)); scaler = s; apply(s.width, s.height, s.step)
        queueEvent { renderer.scaler = s }
    }
    private fun apply(w: Int, h: Int, step: Int) {
        ratio = w.toDouble() / maxOf(width, 1); renderer.stats.step = step
        if (w >= width && h >= height) holder.setSizeFromLayout() else holder.setFixedSize(w, h)
        queueEvent { renderer.slop = slop * ratio }
    }

    // ---- what the renderer reports (GL thread) -> the screen (main thread) ----------------------------------------------
    override fun pageChanged(page: Int) { post { listener.pageChanged(page) } }
    override fun toggleChrome() { post { listener.toggleChrome() } }
    override fun turnSound(forward: Boolean, dur: Double, speed: Double) { if (onScreen) PageSound.play(look.sound, look.soundStyle, look.soundVolume, dur, forward, false, speed) }
    @Volatile private var onScreen = true
    override fun onPause() { onScreen = false; PageSound.stop(); super.onPause() }
    override fun onResume() { super.onResume(); onScreen = true; if (look.sound && look.soundVolume > 0) PageSound.warm() }
    override fun zoomChanged(zoom: Double) { post { listener.zoomChanged(zoom) } }
    override fun resize(width: Int, height: Int, step: Int) { post { prefs.edit().putInt(fitKey, step).apply(); apply(width, height, step); listener.resize(width, height, step) } }

    /** drawing pixels per view pixel (the drawing may be smaller than the view) */
    val drawRatio get() = ratio
    // ---- long press: text selection (the screen decides; while a selection is being dragged the book gets no touches) ----
    /** called on the main thread after a finger rested still for the long-press time, with where it rests (view pixels) */
    var onLongPress: ((Float, Float) -> Unit)? = null
    /** set by the screen once a long press became a selection: the rest of that touch moves the selection */
    var selection: SelectionLayer? = null
    @Volatile var selecting = false
    private var downX = 0f; private var downY = 0f; var fingerDown = false; private set
    private val longPress = Runnable { if (fingerDown) onLongPress?.invoke(downX, downY) }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> { fingerDown = true; downX = e.x; downY = e.y; if (onLongPress != null) postDelayed(longPress, ViewConfiguration.getLongPressTimeout().toLong()) }
            MotionEvent.ACTION_MOVE -> if (hypot(e.x - downX, e.y - downY) > slop) removeCallbacks(longPress)
            MotionEvent.ACTION_POINTER_DOWN -> removeCallbacks(longPress)
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { fingerDown = false; removeCallbacks(longPress) }
        }
        if (selecting) {
            val sel = selection
            when (e.actionMasked) { MotionEvent.ACTION_MOVE -> sel?.dragTo(e.x, e.y); MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { selecting = false; sel?.dragEnd() } }
            return true
        }
        val k = ratio; val i = e.actionIndex; val id = e.getPointerId(i); val x = e.getX(i) * k; val y = e.getY(i) * k
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> queueEvent { renderer.pointerDown(id, x, y) }
            MotionEvent.ACTION_MOVE -> { val n = e.pointerCount; val ids = IntArray(n) { e.getPointerId(it) }; val xs = DoubleArray(n) { e.getX(it) * k }; val ys = DoubleArray(n) { e.getY(it) * k }
                queueEvent { for (j in 0 until n) renderer.pointerMove(ids[j], xs[j], ys[j]) } }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> queueEvent { renderer.pointerUp(id, x, y) }
            MotionEvent.ACTION_CANCEL -> { val ids = IntArray(e.pointerCount) { e.getPointerId(it) }; queueEvent { for (j in ids) renderer.pointerUp(j, 0.0, 0.0, true) } }
        }
        return true
    }
    fun turn(forward: Boolean) = queueEvent { renderer.go(forward) }
    fun jumpTo(page: Int) = queueEvent { renderer.jumpTo(page) }
    fun resetZoom() = queueEvent { renderer.resetZoom(false) }
    fun setMarks(m: Map<Int, List<Mark>>) = queueEvent { renderer.setMarks(m) }
    /** the next frame as a picture, delivered on the GL thread */
    fun snapshot(cb: (android.graphics.Bitmap) -> Unit) = queueEvent { renderer.capture = cb; requestRender() }
    fun describe(): String { val s = renderer.stats; return "${s.width}x${s.height} (step ${s.step}) · MSAA ${s.msaa} · ${look.quality} · ${s.gpu}\n${s.summary()}" }

    /** asks for multisampling and settles for none when the phone has no such configuration */
    private class Msaa(private val samples: Int) : EGLConfigChooser {
        override fun chooseConfig(egl: EGL10, display: EGLDisplay): EGLConfig {
            fun pick(s: Int): EGLConfig? {
                val base = intArrayOf(EGL10.EGL_RED_SIZE, 8, EGL10.EGL_GREEN_SIZE, 8, EGL10.EGL_BLUE_SIZE, 8, EGL10.EGL_ALPHA_SIZE, 0, EGL10.EGL_DEPTH_SIZE, 16, EGL10.EGL_RENDERABLE_TYPE, 0x40 /* ES3 */)
                val attrs = if (s > 0) base + intArrayOf(EGL10.EGL_SAMPLE_BUFFERS, 1, EGL10.EGL_SAMPLES, s, EGL10.EGL_NONE) else base + intArrayOf(EGL10.EGL_NONE)
                val n = IntArray(1); if (!egl.eglChooseConfig(display, attrs, null, 0, n) || n[0] <= 0) return null
                val out = arrayOfNulls<EGLConfig>(n[0]); if (!egl.eglChooseConfig(display, attrs, out, n[0], n)) return null
                return out.firstOrNull { it != null }
            }
            return (if (samples > 0) pick(samples) else null) ?: pick(0) ?: throw IllegalStateException("no OpenGL ES 3 configuration")
        }
    }
}
