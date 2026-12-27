package com.ahmetefe.lumen.book

import android.content.Context
import android.graphics.Bitmap
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import com.ahmetefe.lumen.R
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Executors
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Where the pages come from. Called on a worker thread; returns null when the page cannot be drawn. */
fun interface PageSource { fun render(index: Int, width: Int, height: Int): Bitmap? }

/** What the renderer tells the screen around it. All of these arrive on the GL thread. */
interface BookEvents {
    fun pageChanged(page: Int) {}
    fun toggleChrome() {}
    fun zoomChanged(zoom: Double) {}
    /** the drawing resolution should change to this size (adaptive resolution) */
    fun resize(width: Int, height: Int, step: Int) {}
    /** the page has changed and its leaf is on its way down: direction, how long it still falls (s), how fast (0..1.5). Exactly once per page change */
    fun turnSound(forward: Boolean, dur: Double, speed: Double) {}
}

/**
 * The native 3D book: the same scene, in the same order, with the same shaders as the web engine
 * (desk and light -> soft shadows -> cover board -> page-block edges -> resting pages -> the turning page),
 * drawn with OpenGL ES 3.0. Geometry and motion come from BookMath.kt, the look from BookLook.kt.
 * Draws only when something changes.
 *
 * Here: page turning by drag, tap, swipe and keys; one page (portrait) or a spread (landscape); pinch and double-tap zoom with
 * sharper pages when zoomed; desk themes, paper tones, brightness, grain and animation speed; graphics presets with adaptive
 * resolution. Not yet here (still only in the web engine): the closing cover, table reflection, tilt light, room pictures,
 * selection, notes and search.
 */
class BookRenderer(private val ctx: Context, private val pageCount: Int, private val pageAspect: Double, private val source: PageSource, startPage: Int,
                   private val look: BookLook, private val events: BookEvents, annots: Map<Int, List<Annot>> = emptyMap(), private val requestRender: () -> Unit) : GLSurfaceView.Renderer {
    /** the reader's marks per page; marks made in the native book join them (GL thread only) */
    private val annots = HashMap<Int, MutableList<Annot>>().also { m -> for ((k, v) in annots) m[k] = ArrayList(v) }
    private val profile = CurlProfile.of(look.quality)
    private val camera = BookCamera()
    private val curl = LeafController(LeafTable(ctx.resources.openRawResource(R.raw.leaf_table).use { it.readBytes() }))
    private val zoom = ZoomState()
    private lateinit var flat: GlProgram; private lateinit var decor: GlProgram; private lateinit var stackProg: GlProgram; private lateinit var leafProg: GlProgram; private lateinit var coverProg: GlProgram
    private lateinit var flatMesh: GridMesh; private lateinit var quad: GridMesh
    private var blank = 0; private var maxTex = 4096
    private var vw = 1.0; private var vh = 1.0
    private var stacks: List<StackGl> = emptyList(); private var stackKey = ""
    private var bendMul = 1.0                       // 0 in a closed book (the block lies flat) .. 1 open
    private val bend get() = 0.062 * bendMul
    val tilt = Tilt()

    // reading position: [cur] is the left page of the open spread; in portrait one page is in view ([focus] 0 left, 1 right)
    @Volatile var cur = (startPage.coerceIn(0, max(pageCount - 1, 0)) / 2) * 2; private set
    @Volatile private var focus = startPage.coerceIn(0, max(pageCount - 1, 0)) % 2
    private var focusPos = focus.toDouble(); private var focusTarget = focus.toDouble()
    val page get() = min(pageCount - 1, cur + if (spread) 0 else focus)
    val zoomNow get() = zoom.zoom
    private val spread get() = vw > vh
    private var told = -1

    private class Slot(val slotNo: Int, val forward: Boolean, val edgeRight: Boolean, val under: Int, val back: Int) { /** the left page the leaf was lifted from, once its turn has counted */ var from = -1; val done get() = from >= 0 }
    private var slot: Slot? = null
    private var lastNanos = 0L

    // page pictures: drawn on a worker, uploaded on the GL thread
    private class Tex(val id: Int, val h: Int)
    private class Ready(val page: Int, val h: Int, val key: String, val gen: Int, val bitmap: Bitmap)
    private val tex = LinkedHashMap<Int, Tex>(16, 0.75f, true); private val pending = HashSet<String>(); private val ready = ConcurrentLinkedQueue<Ready>()
    // boxes painted onto page pictures (search matches): baked into the picture, so they bend with the paper
    private var marks: Map<Int, List<Mark>> = emptyMap(); private var markGen = 0; private var markTouched: Set<Int> = emptySet()
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var released = false
    val stats = FrameStats()

    /** adaptive resolution (set by the view, which knows the full screen size) and the screen's frame time */
    var scaler: RenderScale? = null
    var budgetMs = 1000.0 / 60
    /** finger travel, in drawing pixels, below which a touch is a tap */
    var slop = 16.0

    private fun raw(id: Int) = ctx.resources.openRawResource(id).use { it.readBytes().toString(Charsets.UTF_8) }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        tex.clear(); pending.clear(); stacks = emptyList(); stackKey = ""            // a new GL context: everything from the old one is gone
        flat = GlProgram(raw(R.raw.sh_flat_v), raw(R.raw.sh_flat_f), listOf("in_pos", "in_uv"), "flat")
        decor = GlProgram(raw(R.raw.sh_decor_v), raw(R.raw.sh_decor_f), listOf("in_pos", "in_uv"), "decor")
        stackProg = GlProgram(raw(R.raw.sh_stack_v), raw(R.raw.sh_stack_f), listOf("in_pos", "in_normal", "in_attr", "in_grow"), "stack")
        leafProg = GlProgram(raw(R.raw.sh_leaf_v), raw(R.raw.sh_leaf_f), listOf("in_pos", "in_uv"), "leaf")
        coverProg = GlProgram(raw(R.raw.sh_cover_v), raw(R.raw.sh_cover_f), listOf("in_pos", "in_uv"), "cover")
        artTex = null; cvStacks = emptyMap(); cvStKey = ""; requestArt(); bgTex = 0; uploadBackground()
        flatMesh = GridMesh(64, 40); quad = GridMesh(1, 1)
        val b = look.blank(); blank = GlTex.solid(b[0], b[1], b[2])
        GLES30.glEnable(GLES30.GL_BLEND); GLES30.glBlendFuncSeparate(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA, GLES30.GL_ZERO, GLES30.GL_ONE)
        GLES30.glDisable(GLES30.GL_DEPTH_TEST); GLES30.glDisable(GLES30.GL_CULL_FACE)
        val s = IntArray(1); GLES30.glGetIntegerv(GLES30.GL_SAMPLES, s, 0); stats.msaa = s[0]; stats.gpu = GLES30.glGetString(GLES30.GL_RENDERER) ?: ""
        GLES30.glGetIntegerv(GLES30.GL_MAX_TEXTURE_SIZE, s, 0); maxTex = s[0].coerceIn(1024, 8192)
    }
    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        val turned = (vw > vh) != (width > height) && vw > 1
        GLES30.glViewport(0, 0, width, height); vw = width.toDouble(); vh = height.toDouble(); stats.width = width; stats.height = height
        if (turned) { curl.cancel(); slot = null; zoom.reset(true); focusPos = focus.toDouble(); focusTarget = focusPos }
        ensureTextures()
    }

    // ---- layout (the reader's): one page fills a portrait screen, two share a landscape one ---------------------------
    private class Layout(val pw: Double, val ph: Double, val y: Double, val rects: Array<DoubleArray>, val ref: DoubleArray)
    private fun layout(): Layout {
        val a = pageAspect; val padX = vw * 0.035; val padY = vh * 0.075; val availW = vw - 2 * padX; val availH = vh - 2 * padY
        val ph: Double; val pw: Double; val xL: Double
        if (spread) { ph = min(availH, availW / (2 * a)); pw = ph * a; xL = vw / 2 - pw }
        else { var w = availW; var h = w / a; if (h > availH) { h = availH; w = h * a }; pw = w; ph = h; xL = (vw - pw) / 2 - focusPos * pw }
        val y = vh / 2 - ph / 2; val c = cv
        val x0 = if (c != null && c.t < 1 && spread) xL + (1 - ease(c.t)) * pw / 2 * (if (c.front) -1 else 1) else xL       // a closed book sits in the middle of the desk
        return Layout(pw, ph, y, arrayOf(doubleArrayOf(x0, y, pw, ph), doubleArrayOf(x0 + pw, y, pw, ph)), doubleArrayOf(padX, padY, availW, availH))
    }
    /** left page of the spread that is drawn: until a turning leaf has landed this is still the one it was lifted from */
    private val shown get() = slot?.let { if (it.done) it.from else cur } ?: cur
    private fun pageAt(s: Int): Int { val i = shown + s; return if (i in 0 until pageCount) i else -1 }
    private val canNext get() = cur + 2 < pageCount
    private val canPrev get() = cur - 2 >= 0
    private fun applyCamera() { camera.zoom = zoom.zoom; camera.tx = zoom.panX; camera.ty = zoom.panY }

    // ---- textures -----------------------------------------------------------------------------------------------------
    private fun texFor(i: Int) = if (i >= 0) (tex[i]?.id ?: blank) else blank
    /** zoomed in: the visible page(s) are drawn sharper, up to what the GPU and memory allow */
    private fun targetH(ph: Double): Int { val z = max(1.0, zoom.zoomT); val cap = if (z > 1.15) min(4096, maxTex) else 2048; return (ph * z).roundToInt().coerceIn(512, cap) }
    private fun visiblePages() = if (spread) listOf(cur, cur + 1) else listOf(cur + focus)
    private fun ensureTextures() {
        if (vw <= 1 || released) return
        // sizes follow the full-resolution screen, not the (possibly reduced) drawing size: text stays as sharp as the page picture allows
        val ph = layout().ph / (scaler?.scale ?: 1.0); val th = targetH(ph); val tw = max(8, (th * pageAspect).roundToInt())
        val want = if (zoom.zoomT > 1.15) visiblePages() else listOf(cur, cur + 1, cur + 2, cur + 3, cur - 2, cur - 1)
        for (i in want) {
            if (i !in 0 until pageCount) continue
            val t = tex[i]; val gen = markGen; val key = "$i@$th@$gen"; val ms = marks[i]; val an = annots[i]?.toList()
            if ((t == null || t.h < th * 0.8) && pending.add(key)) worker.execute {
                val b = try { if (released) null else source.render(i, tw, th)?.also { tone(it); if (an != null) paintAnnots(it, an); if (ms != null) paint(it, ms) } } catch (_: Throwable) { null }
                ready.add(Ready(i, th, key, gen, b ?: EMPTY)); requestRender()
            }
        }
    }
    /** paper tone and brightness, applied to the page picture before it becomes a texture */
    private fun tone(b: Bitmap) {
        val t = look.tone; if (t == null && look.bright >= 0.999) return
        val w = b.width; val h = b.height; val rows = max(1, min(h, 262144 / max(w, 1))); val px = IntArray(w * rows)      // in bands: no second full-size copy
        var y = 0; while (y < h) { val n = min(rows, h - y); val part = if (n == rows) px else IntArray(w * n)
            b.getPixels(part, 0, w, 0, y, w, n); if (t != null) t.apply(part, look.bright) else Tone.dim(part, look.bright); b.setPixels(part, 0, w, 0, y, w, n); y += n }
    }
    private fun paint(b: Bitmap, ms: List<Mark>) { val c = android.graphics.Canvas(b); val p = android.graphics.Paint(); val w = b.width.toFloat(); val h = b.height.toFloat(); val pad = h * 0.0015f
        for (m in ms) { p.color = m.color; c.drawRoundRect(m.left * w - pad, m.top * h - pad, m.right * w + pad, m.bottom * h + pad, pad * 2, pad * 2, p) } }
    /** the reader's highlights, pen strokes and note pins, painted the way the web reader shows them */
    private fun paintAnnots(b: Bitmap, list: List<Annot>) { com.ahmetefe.lumen.annot.AnnotPaint.paint(android.graphics.Canvas(b), list, b.width.toFloat(), b.height.toFloat(), look.tone?.inv == true) }
    /** a mark made in the native book: painted into its page from now on (the page is drawn again) */
    fun addAnnot(page: Int, a: Annot) { if (page !in 0 until pageCount) return; annots.getOrPut(page) { ArrayList() }.add(a); repaint(page) }
    /** takes a mark made in the native book back out (undo) */
    fun removeAnnot(page: Int, a: Annot) { if (annots[page]?.remove(a) == true) repaint(page) }
    private fun repaint(page: Int) { markGen++; markTouched = markTouched + page; tex[page]?.let { tex[page] = Tex(it.id, 0) }; ensureTextures(); requestRender() }

    /** where the open pages are on the screen right now, for text selection; null while something moves (a turn, the cover, a pinch) */
    fun pageMap(): PageMap? {
        if (vw <= 1 || curl.busy || closed || gest != null || (cv?.let { it.t < 0.999 } == true) || abs(focusPos - focusTarget) > 1e-3) return null
        val lay = layout(); val cam = BookCamera(); cam.zoom = zoom.zoom; cam.tx = zoom.panX; cam.ty = zoom.panY; cam.update(vw, vh, lay.ref)
        val list = ArrayList<Pair<Int, DoubleArray>>()
        if (spread) { for (s in 0..1) { val i = cur + s; if (i in 0 until pageCount) list.add(i to lay.rects[s] + (1.0 - s)) } } else { val i = cur + focus; if (i in 0 until pageCount) list.add(i to lay.rects[focus] + (1.0 - focus)) }
        return PageMap(cam, list, bend)
    }
    /** a long press became a text selection: whatever the finger had started (a page lift, a pan) is let go */
    fun cancelTouch() {
        pointer?.let { if (it.curl) { curl.cancel(); slot = null; focusTarget = focus.toDouble() } }; pointer = null; pts.clear(); gest = null; lastTap = null; requestRender()
    }

    /** replaces the painted boxes; the pages that had or get boxes are drawn again (the old picture stays until the new one is ready) */
    fun setMarks(m: Map<Int, List<Mark>>) {
        val touched = marks.keys + m.keys; marks = m; markGen++; markTouched = touched
        for (i in touched) tex[i]?.let { tex[i] = Tex(it.id, 0) }
        ensureTextures(); requestRender()
    }
    private fun takeReady() {
        val busy = curl.active || cv?.let { it.t != it.target } == true; var budget = if (busy) 1 else Int.MAX_VALUE     // a leaf or the cover on the move: one page picture per frame, never a burst
        while (budget-- > 0) {
            val r = ready.poll() ?: break; pending.remove(r.key); val i = r.page; val th = r.h; val b = r.bitmap
            if (b !== EMPTY && r.gen != markGen && i in markTouched) { b.recycle(); ensureTextures(); continue }      // painted with boxes that are no longer current
            if (b !== EMPTY) { val old = tex[i]; if (old == null || old.h <= th) { tex.put(i, Tex(GlTex.fromBitmap(b), th)); old?.let { GlTex.delete(it.id) } }; b.recycle() }
        }
        if (busy && ready.isNotEmpty()) requestRender()
        while (tex.size > 10) { val far = tex.keys.maxByOrNull { abs(it - cur) } ?: break; if (abs(far - cur) <= 3) break; tex.remove(far)?.let { GlTex.delete(it.id) } }
    }

    // ---- one frame ----------------------------------------------------------------------------------------------------
    override fun onDrawFrame(gl: GL10?) {
        val now = System.nanoTime(); val dt = if (lastNanos == 0L) 0.0 else min((now - lastNanos) / 1e9, 0.1)
        val moving = curl.active || abs(focusTarget - focusPos) > 0.001 || zoom.animating || gest != null || (cv?.let { it.t != it.target } ?: false)
        if (moving && lastNanos != 0L) { val ms = (now - lastNanos) / 1e6; stats.frame(ms); if (cv == null) scaler?.let { s -> if (s.frame(ms, budgetMs)) { stats.step = s.step; events.resize(s.width, s.height, s.step) } } }
        lastNanos = now
        takeReady(); takeArt(now)
        if (holdForCover) { drawDesk(); requestRenderIfArt(); return }
        val coverBusy = stepCover(now, dt); if (curl.state == CurlState.COMPLETING) commitTurn()
        when (curl.update(dt * look.anim)) {
            CurlEvent.COMPLETED -> { commitTurn(); slot = null; ensureTextures() }
            CurlEvent.SNAPPED -> { slot = null; focusTarget = focus.toDouble() }
            null -> {}
        }
        if (!curl.active) slot = null
        val pan = if (!spread) curl.pan else null; if (pan == null) panFrom = null else { val f = panFrom ?: focusPos.also { panFrom = it }; focusPos = f + (focusTarget - f) * pan }   // the view walks over with the falling leaf
        if (cv == null && pan == null) { val df = focusTarget - focusPos; focusPos = if (abs(df) > 0.001) focusPos + df * (1 - exp(-dt * 11)) else focusTarget }
        if (gest == null && zoom.step(dt)) zoomSettled(false)
        val tilting = look.tiltOn && tilt.step(dt)

        GLES30.glClearColor(0.043f, 0.047f, 0.063f, 1f); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
        val lay = layout(); applyCamera(); val proj = camera.update(vw, vh, lay.ref)
        val read = (shown + (slot?.let { if (it.forward) 2 else -2 } ?: 0) * curl.settled) / max(pageCount - 1, 1);   // moves on while a leaf lands, so the blocks change with it
         val cover = cv; val a = art
        if (cover != null && a != null && cover.t < 1) drawOpening(lay, cover, a, read, proj)
        else {
            bendMul = 1.0
            drawDecor(lay, read, proj)
            val params = if (slot != null) curl.params() else null; leafNow = params
            var deferred: Triple<PageDraw, PageDraw?, PageDraw?>? = null
            for (s in 0 until 2) {
                val d = pageDraw(pageAt(s), lay.rects[s], if (s == 0) 1.0 else 0.0, s, read)
                val sl = slot
                if (params != null && sl != null && sl.slotNo == s) deferred = Triple(d, pageDraw(sl.under, lay.rects[s], if (s == 0) 1.0 else 0.0, s, read), pageDraw(sl.back, lay.rects[1 - s], 1.0, 1 - s, read))
                else drawPage(d, proj)
            }
            if (deferred != null && params != null) drawLeaf(deferred.first, deferred.second, deferred.third, params, proj)
            leafNow = null
            if (!zoom.active && gest == null) {
                if (look.cover && a != null) drawTrim(lay.rects[1][0], lay.rects[0][1], lay.ph, 1.0, proj)
                if (look.reflectOn) { val th = Stack.thickness(read, pageCount, lay.ph); val gap = lay.ph * 0.05 + 0.6 * max(th[0], th[1]); val sl = slot; val k = if (sl != null) curl.settled else 0.0
                    drawReflection(lay, gap, doubleArrayOf(1 - k, 1 - k), proj); if (sl != null && k > 0) drawReflection(lay, gap, doubleArrayOf(k, k), proj) { if (it == sl.slotNo) sl.under else sl.back } }   // the mirror image changes over while the leaf lands
            }
        }
        drawShafts()
        capture?.let { cb -> capture = null; cb(readBack()) }
        val p = page; if (p != told && !curl.active) { told = p; events.pageChanged(p) }
        if ((curl.active && !curl.still) || coverBusy || tilting || abs(focusTarget - focusPos) > 0.001 || zoom.animating || ready.isNotEmpty()) requestRender() else lastNanos = 0L     // nothing moving: stop drawing
    }

    /** the next drawn frame as a picture (checks and diagnostics); set on the GL thread */
    var capture: ((Bitmap) -> Unit)? = null
    private fun readBack(): Bitmap {
        val w = vw.toInt(); val h = vh.toInt(); val buf = java.nio.ByteBuffer.allocateDirect(w * h * 4)
        GLES30.glReadPixels(0, 0, w, h, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
        val up = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); up.copyPixelsFromBuffer(buf)
        val m = android.graphics.Matrix(); m.preScale(1f, -1f); return Bitmap.createBitmap(up, 0, 0, w, h, m, false).also { up.recycle() }   // GL rows run bottom-up
    }

    private var leafNow: LeafParams? = null; private var panFrom: Double? = null; private var stackThick = doubleArrayOf(1.0, 1.0)
    private class PageDraw(val tex: Int, val x: Double, val y: Double, val w: Double, val h: Double, val spine: Double, val stack: Double, val seed: Double, val spineStrength: Double = 1.0, var brightness: Double = 1.0, var model: DoubleArray? = null)
    private fun pageDraw(idx: Int, r: DoubleArray, spine: Double, slotNo: Int, read: Double) = PageDraw(texFor(idx), r[0], r[1], r[2], r[3], spine, if (slotNo == 0) read else 1 - read, (((idx % 7) + 7) % 7).toDouble())

    private fun drawPage(d: PageDraw, proj: DoubleArray) {
        val p = flat.use(); p.mvp(Mat4.mul(proj, d.model ?: Mat4.mul(Mat4.translation(d.x, d.y), Mat4.scale(d.w, d.h))))
        p.set("u_alpha", 1.0); p.set("u_brightness", d.brightness); p.set("u_texture", 0); p.set("u_spine", d.spine); p.set("u_spine_strength", d.spineStrength); p.set("u_stack", d.stack); p.set("u_seed", d.seed)
        p.set("u_page_aspect", d.w / max(d.h, 1e-6)); p.set("u_page_h", d.h); p.set("u_bend", bend)
        p.set("u_ambient", profile.ambient); p.set("u_grain", profile.grain * look.grain); p.set("u_diffuse", profile.diffuse); p.set("u_paper", look.paper)
        p.set("u_key", keyLight())
        val k = leafNow   // the leaf turning above shades this page
        if (k != null) { p.set("u_lf_k", min(1.0, profile.shadow / 0.62) * (if (profile.softShadow) 1.0 else 0.8)); p.vec2s("u_lf", k.edge) } else p.set("u_lf_k", 0.0)
        lamp(p); GlTex.bind(d.tex, 0); flatMesh.draw()
    }
    /** the lamp over the paper; it moves a little with the phone */
    private fun keyLight(): DoubleArray {
        if (!look.tiltOn || !tilt.have) return KEY_LIGHT
        val x = KEY_LIGHT[0] + 0.30 * tilt.x; val y = KEY_LIGHT[1] + 0.22 * tilt.y; val z = KEY_LIGHT[2]; val n = kotlin.math.sqrt(x * x + y * y + z * z); return doubleArrayOf(x / n, y / n, z / n)
    }
    /** shafts of low golden light over the finished picture (added to it); strength follows the graphics preset */
    private fun drawShafts() {
        val k = look.shaftStrength; if (k <= 0) return
        val p = decor.use(); p.set("u_mode", 5); p.set("u_strength", k); lamp(p)
        GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE); quad(p, 0.0, 0.0, vw, vh, 0.0, Mat4.ortho(0.0, vw, vh, 0.0, -4000.0, 4000.0)); GLES30.glBlendFuncSeparate(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA, GLES30.GL_ZERO, GLES30.GL_ONE)
    }
    /** the lamp that follows the phone: its lean (-1..1) and whether the moving light is on */
    private fun lamp(p: GlProgram) { val on = look.tiltOn; p.set("u_tl", if (on && tilt.have) tilt.x else 0.0, if (on && tilt.have) tilt.y else 0.0); p.set("u_tla", if (on) 1.0 else 0.0) }

    private fun quad(p: GlProgram, x: Double, y: Double, w: Double, h: Double, z: Double, proj: DoubleArray) { p.mvp(Mat4.mul(proj, Mat4.mul(Mat4.translation(x, y, z), Mat4.scale(w, h)))); p.set("u_size", w, h); quad.draw() }

    private fun drawDecor(lay: Layout, read: Double, proj: DoubleArray) {
        val left = lay.rects[0][0]; val right = lay.rects[1][0] + lay.rects[1][2]; val top = lay.rects[0][1]; val height = lay.ph; val width = right - left
        val p = decor.use()
        p.set("u_env_inner", look.envInner); p.set("u_env_outer", look.envOuter); p.set("u_env_glow", look.envGlow); p.set("u_cloth", look.cloth); bgUniforms(p); p.set("u_shift", 0.0); lamp(p)
        p.set("u_mode", 3); quad(p, 0.0, 0.0, vw, vh, 0.0, Mat4.ortho(0.0, vw, vh, 0.0, -4000.0, 4000.0))
        val off = height * (0.014 + 0.012 * (1 - abs(2 * read - 1)))
        p.set("u_mode", 0); p.set("u_rect_half", width / 2, height / 2)
        for (s in arrayOf(doubleArrayOf(max(height * 0.110, 14.0), 0.40, height * 0.016, off * 1.9), doubleArrayOf(max(height * 0.070, 10.0), 0.55, height * 0.010, off * 1.25), doubleArrayOf(max(height * 0.012, 3.0), 0.80, height * 0.003, height * 0.006), doubleArrayOf(max(height * 0.004, 1.5), 0.55, height * 0.001, height * 0.0025))) {
            val margin = s[0] * 2.2; p.set("u_blur", s[0]); p.set("u_strength", s[1]); quad(p, left - margin + s[2], top - margin + s[3], width + 2 * margin, height + 2 * margin, 0.0, proj)
        }
        val th = Stack.thickness(read, pageCount, height); val tMax = max(th[0], th[1]); val spineX = lay.rects[0][0] + lay.rects[0][2]
        val mSide = height * 0.030 + 0.5 * th[0]; val mSideR = height * 0.030 + 0.5 * th[1]; val mTop = height * 0.012; val mBot = height * 0.020 + 0.26 * tMax
        val cw = width + mSide + mSideR; val ch = height + mTop + mBot
        p.set("u_mode", 2); p.set("u_rect_half", cw / 2, ch / 2); p.set("u_blur", height * 0.022); quad(p, left - mSide, top - mTop, cw, ch, -height * 0.012 - 0.9 * tMax, proj)
        // the edges of the page block
        val aspect = lay.pw / max(lay.ph, 1e-6); val key = listOf(left, top, right, height, spineX).joinToString("|") { ((it * 10).roundToInt() / 10.0).toString() } + "|" + cur
        if (key != stackKey) {      // between two turns the blocks are not rebuilt: u_ratio moves them to the thickness of this moment
            stackKey = key; stackThick = th; stacks.forEach { it.release() }
            stacks = listOfNotNull(Stack.buildFront(left, right, top + height, spineX, th[0], th[1], height, bend, aspect, 7.0), Stack.buildSide(left, top, height, th[0], -1.0, height, bend, aspect, 7.0), Stack.buildSide(right, top, height, th[1], 1.0, height, bend, aspect, 12.0)).map { StackGl(it) }
        }
        val sp = stackProg.use(); sp.mvp(proj); sp.set("u_thick", tMax); sp.set("u_spine_x", spineX); sp.set("u_page_h", height); sp.set("u_tint", look.edge); sp.set("u_ratio", th[0] / stackThick[0], th[1] / stackThick[1])
        stacks.forEach { it.draw() }
    }

    /** the turning leaf (shader and motion: web/js/leaf.js) and the page it uncovers */
    private fun drawLeaf(page: PageDraw, under: PageDraw?, back: PageDraw?, k: LeafParams, proj: DoubleArray) {
        if (under != null) drawPage(under, proj)
        val p = leafProg.use(); val prof = profile; val eye = max(camera.distance, 0.2) * vh
        p.mvp(Mat4.mul(proj, Mat4.mul(Mat4.translation(page.x + (if (k.dir > 0) 0.0 else page.w), page.y), Mat4.scale(page.h, page.h, page.h))))
        p.set("u_dist", eye * 0.15, eye * 2.5); p.vec3s("u_c", k.shape); p.set("u_grip", k.grip); p.set("u_leaf", doubleArrayOf(k.dir, k.was, k.becomes, min(1.0, 0.58 / (0.95 * k.aspect))))
        p.set("u_bend", bend); p.set("u_spine", page.spine); p.set("u_page_aspect", k.aspect); p.set("u_spine_strength", 1.0); p.set("u_seeds", page.seed, back?.seed ?: 3.0); p.set("u_stacks", page.stack, back?.stack ?: 0.0)
        p.set("u_ambient", prof.ambient); p.set("u_diffuse", prof.diffuse); p.set("u_specular", prof.specular); p.set("u_grain", prof.grain * look.grain); p.set("u_paper", look.paper); p.set("u_key", keyLight())
        p.set("u_on", k.inAir); p.set("u_alpha", 1.0); p.set("u_brightness", 1.0); p.set("u_texture", 0); p.set("u_back", 1); p.set("u_has_back", if (back != null) 1 else 0); lamp(p)
        if (back != null) GlTex.bind(back.tex, 1); GlTex.bind(page.tex, 0)
        GLES30.glEnable(GLES30.GL_DEPTH_TEST); GLES30.glDepthMask(true); GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT); flatMesh.draw(); GLES30.glDisable(GLES30.GL_DEPTH_TEST); GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
    }

    // ---- the cover: the book can close ------------------------------------------------------------------------------------
    /** [t] 0 closed .. 1 open; [front] which cover is up; [sweep] the highlight that runs over a closed cover once */
    private class Cover(val front: Boolean, var t: Double, var target: Double, var sweep: Double)
    private var cv: Cover? = null
    private var art: CoverArt? = null; private var artTex: IntArray? = null
    private val artReady = java.util.concurrent.atomic.AtomicReference<CoverArt?>(null)
    @Volatile private var artAsked = false; @Volatile private var firstArt = true; private var autoOpenAt = 0L; private var cvDown: Int? = null
    private var cvStacks: Map<String, StackGl> = emptyMap(); private var cvStKey = ""
    /** strings on the back cover and the app version, set by the screen */
    var coverText = arrayOf("Made by Ahmet Efe", "Designed and built with care, page by page.", "")
    private val startedOnCover = look.cover && startPage == 0 && !look.reduceMotion
    /** nothing but the desk is shown until the cover picture exists, so the book never flashes open first */
    private val holdForCover get() = startedOnCover && firstArt && art == null
    private val closed get() = cv?.let { it.t < 0.999 } ?: false
    val coverState get() = cv?.t ?: 1.0
    private fun ease(t: Double) = if (t < 0.5) 4 * t * t * t else 1 - Math.pow(-2 * t + 2, 3.0) / 2

    private fun requestArt() {
        art = null; if (!look.cover || artAsked || released) return; artAsked = true
        worker.execute { try { artReady.set(CoverArt.make(ctx, look.title, look.id, pageAspect * 1.03, coverText[0], coverText[1], coverText[2])) } catch (_: Throwable) { firstArt = false }; artAsked = false; requestRender() }
    }
    private fun takeArt(now: Long) {
        val a = artReady.getAndSet(null) ?: return
        artTex?.forEach { GlTex.delete(it) }
        artTex = intArrayOf(GlTex.fromBitmap(a.front.albedo), GlTex.fromBitmap(a.front.mask), GlTex.fromBitmap(a.back.albedo), GlTex.fromBitmap(a.back.mask)); a.recycle(); art = a
        if (firstArt && startedOnCover && cur == 0) { cv = Cover(true, 0.0, 0.0, -1.2); pose(); autoOpenAt = now + 1_500_000_000L }      // the book starts closed and opens by itself
        firstArt = false
    }
    /** the pages the opening shows are on the GPU: the swing then uploads nothing big on its way */
    private fun firstPagesIn() = (0..1).all { val i = pageAt(it); i < 0 || tex[i] != null }
    private fun requestRenderIfArt() { if (artReady.get() != null) requestRender() }
    private fun drawDesk() {
        GLES30.glClearColor(0.043f, 0.047f, 0.063f, 1f); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT); val p = decor.use(); deskUniforms(p, look.cloth)
        p.set("u_mode", 3); quad(p, 0.0, 0.0, vw, vh, 0.0, Mat4.ortho(0.0, vw, vh, 0.0, -4000.0, 4000.0))
    }
    // ---- a room picture behind the book (a custom theme with an image), as the web reader shows it ---------------------
    /** the picture; kept so a new GL context can upload it again */
    @Volatile var background: Bitmap? = null; var backgroundDim = 0.3
    private var bgTex = 0; private var bgAspect = 1.0
    private fun uploadBackground() { val b = background ?: return; if (b.isRecycled) return; bgTex = GlTex.fromBitmap(b); bgAspect = b.width.toDouble() / max(b.height, 1) }
    private fun bgUniforms(p: GlProgram) {
        if (bgTex != 0) { GLES30.glActiveTexture(GLES30.GL_TEXTURE2); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, bgTex); GLES30.glActiveTexture(GLES30.GL_TEXTURE0) }
        p.set("u_use_bg", if (bgTex != 0) 1 else 0); p.set("u_bg_aspect", bgAspect); p.set("u_bg_dim", backgroundDim); p.set("u_bg", 2)
    }
    private fun deskUniforms(p: GlProgram, cloth: DoubleArray) { p.set("u_env_inner", look.envInner); p.set("u_env_outer", look.envOuter); p.set("u_env_glow", look.envGlow); p.set("u_cloth", cloth); bgUniforms(p); p.set("u_shift", 0.0); lamp(p) }
    /** in portrait the view slides to the side the closed book lies on */
    private fun pose() { val c = cv ?: return; if (!spread && c.t < 1) { val f = if (c.front) 1.0 else 0.0; focusPos = f + (focus - f) * ease(c.t); focusTarget = focusPos } }
    private fun stepCover(now: Long, dt: Double): Boolean {
        val c = cv ?: return false
        if (c.t == 0.0 && c.target == 0.0 && autoOpenAt != 0L && now >= autoOpenAt && (firstPagesIn() || now >= autoOpenAt + 1_000_000_000L)) { autoOpenAt = 0L; openCover() }
        if (c.t != c.target) {
            val d = dt / 0.95 * look.anim; c.t = if (c.target > c.t) min(c.target, c.t + d) else max(c.target, c.t - d); pose()
            if (c.t >= 1) { cv = null; focusPos = focus.toDouble(); focusTarget = focusPos; return true }
        }
        if (c.sweep < 1.2 && c.t < 0.5) c.sweep += dt * 1.1
        return c.t != c.target || (c.sweep < 1.2 && c.t < 0.5) || autoOpenAt != 0L
    }
    /** closes the book on its [front] or back cover. Swings when that cover lies on its own side; otherwise the book is simply shown closed. */
    fun closeCover(front: Boolean): Boolean {
        if (art == null || curl.busy) return false; cv?.let { if (it.target == 0.0) return true }
        if (zoom.active) resetZoom(true)
        val swing = !look.reduceMotion && (if (front) cur == 0 else !canNext)
        cv = Cover(front, if (swing) 0.999 else 0.0, 0.0, -1.2); autoOpenAt = 0L; pose(); requestRender(); return true
    }
    fun openCover(): Boolean {
        val c = cv ?: return false; if (c.target == 1.0) return false
        val swing = !look.reduceMotion && (if (c.front) cur == 0 else !canNext)
        if (swing) c.target = 1.0 else { cv = null; focusPos = focus.toDouble(); focusTarget = focusPos }
        autoOpenAt = 0L; requestRender(); return true
    }

    private fun coverQuad(p: GlProgram, model: DoubleArray, proj: DoubleArray, mesh: GlMesh = quad) { p.mvp(Mat4.mul(proj, model)); p.mat("u_model", model); mesh.draw() }
    private fun coverLights(p: GlProgram) {
        val d = camera.distance * vh; val pitch = camera.pitch * Math.PI / 180
        p.set("u_eye", doubleArrayOf(vw * 0.5, vh * 0.5 + Math.sin(pitch) * d, Math.cos(pitch) * d))
        val tx = if (look.tiltOn) tilt.x else 0.0; val ty = if (look.tiltOn) tilt.y else 0.0
        p.set("u_light", doubleArrayOf(vw * (0.18 + 0.62 * tx), vh * (-0.15 + 0.55 * ty), d * 0.75)); bgUniforms(p)      // the room is mirrored in a glossy cover
        val m = look.materialValues; val rk = look.reflectK; p.set("u_mat", doubleArrayOf(m[0] * rk, m[1] * rk, m[2] * rk, m[3] * rk)); p.set("u_matp", m[4])
    }
    private fun shadows(h: Double, off: Double) = arrayOf(doubleArrayOf(max(h * 0.110, 14.0), 0.40, h * 0.016, off * 1.9), doubleArrayOf(max(h * 0.070, 10.0), 0.55, h * 0.010, off * 1.25), doubleArrayOf(max(h * 0.012, 3.0), 0.80, h * 0.003, h * 0.006), doubleArrayOf(max(h * 0.004, 1.5), 0.55, h * 0.001, h * 0.0025))

    /**
     * One continuous scene from the closed book (k = 0) to the open book (k = 1). At k = 1 every piece - shadows, board, page
     * block, page curve, corner radius, margins - is exactly what the reading frame draws, so nothing changes shape when the
     * animation hands over.
     */
    private fun drawOpening(lay: Layout, cover: Cover, a: CoverArt, read: Double, proj: DoubleArray) {
        val front = cover.front; val k = ease(cover.t); val th = if (front) k * Math.PI else (1 - k) * Math.PI; val bs = if (front) 1 else 0
        val x = lay.rects[bs][0]; val y = lay.rects[bs][1]; val w = lay.rects[bs][2]; val h = lay.rects[bs][3]; val pw = lay.pw; val spineX = lay.rects[1][0]
        bendMul = k                                                    // the pages of a closed book lie flat; the gutter curve grows as the cover opens
        val tk = Stack.thickness(read, pageCount, h); val tBlock = if (front) tk[1] else tk[0]; val tCov = if (front) tk[0] else tk[1]; val tMax = max(tk[0], tk[1])
        fun mix(p: Double, q: Double) = p + (q - p) * k
        val c = Math.cos(th); val s = Math.sin(th); val sgn = if (front) 1.0 else -1.0; val aspect = w / max(h, 1e-6)
        val mBlock = mix(h * 0.014, h * 0.03 + 0.5 * tBlock); val mCov = mix(h * 0.014, h * 0.03 + 0.5 * tCov); val mTop = mix(h * 0.01, h * 0.012); val mBot = mix(h * 0.014, h * 0.020 + 0.26 * tMax)
        val zb = -h * 0.012 - 0.9 * tMax; val off = h * (0.014 + 0.012 * (1 - abs(2 * read - 1)))
        val leather = DoubleArray(3) { a.color[it] * 0.9 + (look.cloth[it] - a.color[it] * 0.9) * k }; val inner = DoubleArray(3) { a.color[it] * 1.25 + (look.cloth[it] - a.color[it] * 1.25) * k }
        fun page(slotNo: Int): PageDraw { val idx = pageAt(slotNo); return PageDraw(texFor(idx), lay.rects[slotNo][0], y, pw, h, if (slotNo == 1) 0.0 else 1.0, if (slotNo == 0) read else 1 - read, (((idx % 7) + 7) % 7).toDouble(), k) }
        val ch = h + mTop + mBot; val ov = h * 0.05; val rr = h * 0.022

        // ---- desk, shadows under everything that is on it
        val p = decor.use(); deskUniforms(p, leather)
        p.set("u_mode", 3); quad(p, 0.0, 0.0, vw, vh, 0.0, Mat4.ortho(0.0, vw, vh, 0.0, -4000.0, 4000.0))
        val uL = min(x, spineX + min(0.0, c) * pw); val uR = max(x + w, spineX + max(0.0, c) * pw); val width = uR - uL
        p.set("u_mode", 0); p.set("u_rect_half", width / 2, h / 2)
        for (sh in shadows(h, off)) { val mg = sh[0] * 2.2; p.set("u_blur", sh[0]); p.set("u_strength", sh[1]); quad(p, uL - mg + sh[2], y - mg + sh[3], width + 2 * mg, h + 2 * mg, 0.0, proj) }
        // ---- the board under the page block: its far end is the spine while closed and slides out under the cover as it lands
        val k2 = ((k - 0.5) * 2).coerceIn(0.0, 1.0); val grow = k2 * k2 * (3 - 2 * k2); val virtD = h * 0.012 + (pw + mCov - h * 0.012) * grow
        val outer = if (sgn > 0) x + w + mBlock else x - mBlock; val qa = spineX - sgn * min(virtD, ov); val va = spineX - sgn * virtD
        val qx = min(qa, outer); val qw = abs(outer - qa)
        p.set("u_mode", 2); p.set("u_rect_half", abs(outer - va) / 2, ch / 2); p.set("u_blur", rr); p.set("u_shift", (qx + qw / 2) - (va + outer) / 2)
        quad(p, qx, y - mTop, qw, ch, zb, proj); p.set("u_shift", 0.0)
        val rot = doubleArrayOf(c, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, s * 0.42, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0); val k3 = k * k * (3 - 2 * k)
        val boardBase = Mat4.mul(Mat4.translation(spineX, 0.0, 1 + (zb - 1) * k3), rot); val pageBase = Mat4.mul(Mat4.translation(spineX, 0.0, 0.0), rot)
        val outsideUp = if (front) th < Math.PI / 2 else th >= Math.PI / 2; val cw = pw + mCov
        // inside of the cover: the other half of the same board (drawn before the page block, which covers the overlap at the hinge)
        val lit = 0.58 + 0.42 * Math.pow(abs(c), 0.7)
        if (!outsideUp) {
            val other = abs(outer - spineX)
            p.set("u_mode", 2); p.set("u_cloth", DoubleArray(3) { inner[it] * lit }); p.set("u_rect_half", (other + cw) / 2, ch / 2); p.set("u_blur", rr)
            p.set("u_shift", (cw - ov) / 2 - (cw - other) / 2); p.set("u_size", cw + ov, ch)
            p.mvp(Mat4.mul(proj, Mat4.mul(boardBase, Mat4.mul(Mat4.translation(-ov, y - mTop), Mat4.scale(cw + ov, ch))))); quad.draw(); p.set("u_shift", 0.0); p.set("u_cloth", leather)
        }
        // ---- page block and its top page
        // the page-block meshes are built around the spine (x = 0) and moved there by a matrix, with the gutter curve in 32 steps:
        // they are rebuilt a few times during the swing instead of on every frame (that per-frame rebuild made frames late)
        val bq = (bendMul * 32).roundToInt() / 32.0; val bnd = 0.062 * bq; val farX = -sgn * pw; val blockX = sgn * pw; val fl = min(farX, blockX); val fr = max(farX, blockX); val tl = if (sgn > 0) tCov else tBlock; val tr = if (sgn > 0) tBlock else tCov
        val key = listOf(y, h, pw, tCov, tBlock, bq * 32, sgn).joinToString("|") { ((it * 10).roundToInt() / 10.0).toString() }
        if (key != cvStKey || cvStacks.isEmpty()) {
            cvStacks.values.forEach { it.release() }; cvStKey = key; val m = HashMap<String, StackGl>()
            fun put(n: String, mesh: StackMesh?) { if (mesh != null) m[n] = StackGl(mesh) }
            put("bside", Stack.buildSide(blockX, y, h, tBlock, sgn, h, bnd, aspect, if (sgn > 0) 12.0 else 7.0))
            put("bfront", Stack.buildFront(fl, fr, y + h, 0.0, tl, tr, h, bnd, aspect, 7.0, 48, if (sgn > 0) doubleArrayOf(0.0, fr) else doubleArrayOf(fl, 0.0)))
            put("side", Stack.buildSide(farX, y, h, tCov, -sgn, h, bnd, aspect, if (sgn > 0) 7.0 else 12.0))
            put("front", Stack.buildFront(fl, fr, y + h, 0.0, tl, tr, h, bnd, aspect, 7.0, 48, if (sgn > 0) doubleArrayOf(fl, 0.0) else doubleArrayOf(0.0, fr)))
            cvStacks = m
        }
        fun stacksOf(names: List<String>, m: DoubleArray) { val sp = stackProg.use(); sp.set("u_tint", look.edge); sp.set("u_ratio", 1.0, 1.0); sp.mvp(Mat4.mul(proj, m)); sp.set("u_thick", max(tBlock, tCov)); sp.set("u_spine_x", 0.0); sp.set("u_page_h", h); for (n in names) cvStacks[n]?.draw() }
        stacksOf(listOf("bfront", "bside"), Mat4.translation(spineX, 0.0, 0.0))
        drawPage(page(bs), proj)
        // ---- the cover
        val cp = coverProg.use(); coverLights(cp); cp.set("u_alpha", 1.0); cp.set("u_sweep", cover.sweep); cp.set("u_tex", 0); cp.set("u_mask", 1); cp.set("u_flip", 0.0); cp.set("u_k", 1.0)
        if (abs(c) > 0.02 && s > 0.02) { cp.set("u_mode", 4); cp.set("u_alpha", 0.42 * Math.sqrt(s)); cp.set("u_k", 1.0); coverQuad(cp, Mat4.mul(Mat4.translation(spineX, y, 0.5), Mat4.scale(c * pw * 1.08, h)), proj); cp.set("u_alpha", 1.0) }
        val tx = artTex
        if (outsideUp) {
            if (tx != null) {
                cp.set("u_mode", 0); cp.set("u_flip", if (c >= 0) 0.0 else 1.0); cp.set("u_px", 1.0 / a.w, 1.0 / a.h); cp.set("u_rr", doubleArrayOf(cw, ch, rr))
                cp.set("u_n", if (c >= 0) doubleArrayOf(-s, 0.0, max(c, 1e-4)) else doubleArrayOf(s, 0.0, max(-c, 1e-4))); cp.set("u_t", doubleArrayOf(c, 0.0, s))
                GlTex.bind(tx[if (front) 0 else 2], 0); GlTex.bind(tx[if (front) 1 else 3], 1)
                coverQuad(cp, Mat4.mul(boardBase, Mat4.mul(Mat4.translation(0.0, y - mTop), Mat4.scale(cw, ch))), proj, flatMesh)
            }
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        } else {
            // the thin page block that lies on the inside of the cover, then its page
            stacksOf(listOf("front", "side"), Mat4.mul(pageBase, Mat4.scale(-sgn, 1.0)))
            val cpg = page(1 - bs); cpg.brightness = lit; cpg.model = Mat4.mul(pageBase, if (front) Mat4.mul(Mat4.translation(pw, y), Mat4.scale(-pw, h)) else Mat4.mul(Mat4.translation(0.0, y), Mat4.scale(pw, h)))
            drawPage(cpg, proj); GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        }
        drawTrim(spineX, y, h, ((k - 0.55) * 2.6).coerceIn(0.0, 1.0), proj)
        if (look.reflectOn) { val land = ((k - 0.75) * 4).coerceIn(0.0, 1.0); drawReflection(lay, lay.ph * 0.05 + 0.6 * tMax, DoubleArray(2) { if (it == bs) 1.0 else land * land }, proj) }
    }
    /** binder's trim: a silk ribbon marker hanging out below the spine and a headband at its top; [k] fades them in with the opening */
    private fun drawTrim(spineX: Double, top: Double, h: Double, k: Double, proj: DoubleArray) {
        if (k <= 0.02) return; val p = coverProg.use(); coverLights(p); p.set("u_mode", 3); p.set("u_k", 1.0); p.set("u_n", doubleArrayOf(0.0, 0.0, 1.0)); p.set("u_t", doubleArrayOf(1.0, 0.0, 0.0))
        val rw = h * 0.012; val dark = DoubleArray(3) { RIBBON[it] * 0.55 }
        for (r in arrayOf(arrayOf(rw * 0.55, h * 0.036, dark, 0.85), arrayOf(-rw * 0.2, h * 0.046, RIBBON, 0.95))) {
            p.set("u_color", r[2] as DoubleArray); p.set("u_alpha", (r[3] as Double) * k); coverQuad(p, Mat4.mul(Mat4.translation(spineX + (r[0] as Double) - rw / 2, top + h - h * 0.004, 0.5), Mat4.scale(rw, (r[1] as Double) * k)), proj) }
        val bw = h * 0.016; val bh = h * 0.0045
        for (i in 0 until 4) { p.set("u_color", if (i % 2 == 1) DoubleArray(3) { RIBBON[it] * 0.8 } else doubleArrayOf(0.80, 0.77, 0.70)); p.set("u_alpha", 0.7 * k); coverQuad(p, Mat4.mul(Mat4.translation(spineX - bw / 2 + (bw / 4) * i, top - bh * 0.9, 0.5), Mat4.scale(bw / 4 + 0.5, bh)), proj) }
        p.set("u_alpha", 1.0)
    }
    /** a soft mirror image of the pages on the desk, below the book */
    private fun drawReflection(lay: Layout, gap: Double, alphas: DoubleArray, proj: DoubleArray, pageOf: (Int) -> Int = ::pageAt) {
        val p = coverProg.use(); p.set("u_mode", 2); p.set("u_tex", 0); p.set("u_k", 0.24); p.set("u_use_bg", 0)
        for (i in 0 until 2) { val idx = pageOf(i); val t = if (idx >= 0) tex[idx] else null; val al = alphas[i]; if (t == null || al <= 0.01) continue; val r = lay.rects[i]
            p.set("u_alpha", 0.2 * al * look.reflectK); GlTex.bind(t.id, 0); coverQuad(p, Mat4.mul(Mat4.translation(r[0], r[1] + r[3] + gap, -gap * 0.5), Mat4.scale(r[2], r[3] * 0.2)), proj) }
    }

    // ---- zoom ----------------------------------------------------------------------------------------------------------
    private fun ndc(px: Double, py: Double) = doubleArrayOf(2 * px / vw - 1, 1 - 2 * py / vh)
    /** the visible page(s) as a box in screen units at zoom 1, to keep the pan inside the book */
    private fun bounds(): DoubleArray {
        val lay = layout(); applyCamera(); camera.update(vw, vh, lay.ref)
        val rects = if (spread) lay.rects.toList() else listOf(lay.rects[focus]); var x0 = 9.0; var x1 = -9.0; var y0 = 9.0; var y1 = -9.0; val z = zoom.zoom
        for (r in rects) for (c in arrayOf(doubleArrayOf(r[0], r[1]), doubleArrayOf(r[0] + r[2], r[1]), doubleArrayOf(r[0], r[1] + r[3]), doubleArrayOf(r[0] + r[2], r[1] + r[3]))) {
            val p = camera.project(c[0], c[1]); val nx = (2 * p[0] / vw - 1 - zoom.panX) / z; val ny = (1 - 2 * p[1] / vh - zoom.panY) / z
            x0 = min(x0, nx); x1 = max(x1, nx); y0 = min(y0, ny); y1 = max(y1, ny)
        }
        return doubleArrayOf(x0, x1, y0, y1)
    }
    private fun setPan(px: Double, py: Double, z: Double) { val c = zoom.clamp(px, py, z, bounds()); zoom.panX = c[0]; zoom.panY = c[1]; zoom.panTX = c[0]; zoom.panTY = c[1] }
    private fun zoomSettled(soft: Boolean) { events.zoomChanged(if (soft) zoom.zoomT else zoom.zoom); if (!soft) ensureTextures() }
    /** animates to zoom [z], keeping the point under the finger where it is */
    fun zoomTo(z0: Double, nx: Double, ny: Double) {
        val z = z0.coerceIn(1.0, 5.0); val k = z / zoom.zoom; zoom.zoomT = z
        if (z <= 1.0001) { zoom.panTX = 0.0; zoom.panTY = 0.0 } else { val c = zoom.clamp(nx - (nx - zoom.panX) * k, ny - (ny - zoom.panY) * k, z, bounds()); zoom.panTX = c[0]; zoom.panTY = c[1] }
        ensureTextures(); requestRender(); zoomSettled(true)
    }
    fun resetZoom(now: Boolean) { val was = zoom.zoom != 1.0; zoom.reset(now); gest = null; events.zoomChanged(1.0); if (now && was) zoomSettled(false); requestRender() }

    // ---- touch (called on the GL thread, in drawing pixels) --------------------------------------------------------------
    private class Pt(var x: Double, var y: Double)
    private class Pointer(val id: Int, val x0: Double, val y0: Double, val t0: Long, var curl: Boolean, val pan: Boolean, var moved: Double, var lx: Double, var ly: Double, val dead: Boolean, var rect: DoubleArray) { var nograb = false }
    private class Gesture(val d0: Double, val m0: DoubleArray, val z0: Double, val pan0: DoubleArray)
    private val pts = HashMap<Int, Pt>(); private var pointer: Pointer? = null; private var gest: Gesture? = null
    private class Tap(val t: Long, val x: Double, val y: Double)
    private var lastTap: Tap? = null

    private fun beginSlot(edgeRight: Boolean): Slot? {
        if (edgeRight && !canNext) return null; if (!edgeRight && !canPrev) return null
        val slotNo = if (edgeRight) 1 else 0; val nxt = cur + if (edgeRight) 2 else -2
        fun at(i: Int) = if (i in 0 until pageCount) i else -1
        return Slot(slotNo, edgeRight, edgeRight, at(nxt + slotNo), at(nxt + (1 - slotNo)))
    }
    /** a point of the glass on the page, in page heights, and how far the line of sight moves there per page height above the book */
    private fun pageSpace(px: Double, py: Double, r: DoubleArray): DoubleArray { val w = camera.unproject(px, py); val t = camera.unproject(px, py, r[3]); return doubleArrayOf((w[0] - r[0]) / r[3], (w[1] - r[1]) / r[3], (t[0] - w[0]) / r[3], (t[1] - w[1]) / r[3]) }
    /** the page a turning leaf lies on, now: the drawing size may have changed since the finger went down (adaptive resolution) */
    private fun turnRect(p: Pointer): DoubleArray { val s = slot ?: return p.rect; val lay = layout(); applyCamera(); camera.update(vw, vh, lay.ref); return lay.rects[s.slotNo] }
    /** the finger takes the leaf on that side of the book where it lies on it */
    private fun grab(edgeRight: Boolean, px: Double, py: Double): DoubleArray? {
        val s = beginSlot(edgeRight) ?: return null; val lay = layout(); val rect = lay.rects[s.slotNo]; val at = pageSpace(px, py, rect)
        slot = s; curl.cancel(); curl.quality = look.quality; curl.beginDrag(edgeRight, at[1], lay.pw / lay.ph, s.forward, at[0]); requestRender(); return rect
    }
    /** a pull that starts anywhere else on a page takes the leaf at that very point, as soon as it is clearly sideways and towards the spine */
    private fun grabInside(p: Pointer, px: Double, py: Double) {
        if (p.nograb || p.pan || curl.busy || zoom.active || p.moved < slop) return; val dx = px - p.x0; val dy = py - p.y0
        if (abs(dx) < abs(dy) * 0.45) { if (p.moved > slop * 3) p.nograb = true; return }
        val lay = layout(); applyCamera(); camera.update(vw, vh, lay.ref); val w = camera.unproject(p.x0, p.y0); val right = dx < 0; val r = lay.rects[if (right) 1 else 0]
        if (!spread && focus != (if (right) 1 else 0)) return; if (w[0] < r[0] || w[0] > r[0] + r[2] || w[1] < r[1] || w[1] > r[1] + r[3]) return
        val rect = grab(right, p.x0, p.y0); if (rect == null) p.nograb = true else { p.curl = true; p.rect = rect }
    }
    /** The one place where a turning leaf changes the page, and the only one that makes a page sound: first the index moves, then - if it
     *  really did - the sound starts, as long as the rest of the fall, so its landing is heard when the leaf lands. */
    private fun commitTurn() {
        val s = slot ?: return; val to = cur + if (s.forward) 2 else -2; if (s.done || to !in 0 until pageCount) return
        s.from = cur; cur = to; focus = if (s.forward) 0 else 1; focusTarget = focus.toDouble()
        val dur = max(curl.left / max(look.anim, 0.1), 0.16); events.turnSound(s.forward, dur, (0.4 / dur).coerceIn(0.3, 1.2))
    }
    private fun nowSec() = System.nanoTime() / 1e9
    private fun nowMs() = System.nanoTime() / 1_000_000

    fun pointerDown(id: Int, px: Double, py: Double) {
        if (closed) { cvDown = id; return }
        pts[id] = Pt(px, py)
        if (pts.size == 2) {                                              // a second finger: pinch
            pointer?.let { if (it.curl) { curl.finishDrag(); if (!spread) focusTarget = focus.toDouble() } }; pointer = null
            val (a, b) = pts.values.toList(); gest = Gesture(max(hypot(a.x - b.x, a.y - b.y), 1.0), doubleArrayOf((a.x + b.x) / 2, (a.y + b.y) / 2), zoom.zoom, doubleArrayOf(zoom.panX, zoom.panY))
            zoom.zoomT = zoom.zoom; zoom.panTX = zoom.panX; zoom.panTY = zoom.panY; requestRender(); return
        }
        if (pts.size > 2) return
        val zoomed = zoom.active; val lay = layout(); var curling = false; var rect = lay.rects[0]
        if (!zoomed && !curl.busy && py >= lay.y - lay.ph * 0.05 && py <= lay.y + lay.ph * 1.05) {
            applyCamera(); camera.update(vw, vh, lay.ref)
            val w = camera.unproject(px, py); val zone = 0.38 * lay.pw; val rl = lay.rects[0]; val rr = lay.rects[1]; val canR = spread || focus == 1; val canL = spread || focus == 0
            val edge: Boolean? = when { canR && w[0] >= rr[0] + rr[2] - zone && w[0] <= rr[0] + rr[2] + lay.pw * 0.2 -> true; canL && w[0] <= rl[0] + zone && w[0] >= rl[0] - lay.pw * 0.2 -> false; else -> null }
            if (edge != null) grab(edge, px, py)?.let { rect = it; curling = true }
        }
        pointer = Pointer(id, px, py, nowMs(), curling, zoomed, 0.0, px, py, false, rect)
    }
    fun pointerMove(id: Int, px: Double, py: Double) {
        val pt = pts[id] ?: return; pt.x = px; pt.y = py
        val g = gest
        if (g != null && pts.size >= 2) {
            val (a, b) = pts.values.toList(); val d = max(hypot(a.x - b.x, a.y - b.y), 1.0); val z = (g.z0 * d / g.d0).coerceIn(1.0, 5.0); val k = z / g.z0
            val n0 = ndc(g.m0[0], g.m0[1]); val n1 = ndc((a.x + b.x) / 2, (a.y + b.y) / 2)
            zoom.zoom = z; zoom.zoomT = z; setPan(n1[0] - (n0[0] - g.pan0[0]) * k, n1[1] - (n0[1] - g.pan0[1]) * k, z); events.zoomChanged(z); requestRender(); return
        }
        val p = pointer ?: return; if (p.id != id || p.dead) return
        p.moved = max(p.moved, hypot(px - p.x0, py - p.y0))
        if (!p.curl) grabInside(p, px, py)
        if (p.curl) { curl.dragTo(pageSpace(px, py, turnRect(p)), nowSec()); requestRender() }
        else if (p.pan) { setPan(zoom.panX + 2 * (px - p.lx) / vw, zoom.panY - 2 * (py - p.ly) / vh, zoom.zoom); requestRender() }
        p.lx = px; p.ly = py
    }
    fun pointerUp(id: Int, px: Double, py: Double, cancelled: Boolean = false) {
        if (cvDown != null) { if (cvDown == id) { cvDown = null; val c = cv; if (!cancelled && c != null && c.target == 0.0 && c.t <= 0.001) openCover() }; return }
        pts.remove(id)
        if (gest != null) {
            if (pts.size < 2) {
                gest = null; zoom.zoomT = zoom.zoom; zoom.panTX = zoom.panX; zoom.panTY = zoom.panY
                if (zoom.zoom < 1.06) resetZoom(false) else zoomSettled(false)
                val rest = pts.entries.firstOrNull()                    // the finger that stays down neither turns a page nor counts as a tap
                pointer = rest?.let { Pointer(it.key, it.value.x, it.value.y, 0, false, zoom.zoom > 1.02, 999.0, it.value.x, it.value.y, true, layout().rects[0]) }
                requestRender()
            }
            return
        }
        val p = pointer ?: return; if (p.id != id) return; pointer = null
        if (p.dead) return
        val tap = !cancelled && p.moved < slop && nowMs() - p.t0 < 350
        if (p.curl) {
            if (!cancelled) curl.dragTo(pageSpace(px, py, turnRect(p)), nowSec()); val over = curl.finishDrag(cancelled); val s = slot
            if (over && !spread && s != null) focusTarget = if (s.forward) 0.0 else 1.0
            if (tap && !over) { curl.cancel(); slot = null; focusTarget = focus.toDouble(); tap(px, py, false) }
            requestRender(); return
        }
        if (cancelled) return
        if (p.pan) { if (tap) tap(px, py, true); return }
        val dx = px - p.x0; val dy = py - p.y0
        if (abs(dx) > slop * 2.2 && abs(dx) > abs(dy) * 1.2) go(dx < 0) else if (tap) tap(px, py, false)
    }
    private fun tap(px: Double, py: Double, zoomed: Boolean) {
        val f = px / vw; val now = nowMs(); val l0 = lastTap; val center = zoomed || (f in 0.28..0.72)
        if (center && l0 != null && now - l0.t < 320 && hypot(px - l0.x, py - l0.y) < slop * 2.5) {       // double tap: zoom in, or back out
            lastTap = null; val n = ndc(px, py); if (zoom.zoom > 1.05) resetZoom(false) else zoomTo(2.6, n[0], n[1])
            events.toggleChrome(); return                                 // undoes the first tap's toggle
        }
        lastTap = if (center) Tap(now, px, py) else null
        if (!zoomed && f < 0.28) go(false) else if (!zoomed && f > 0.72) go(true) else events.toggleChrome()
    }
    /** next / previous page as a command (tap, swipe, key) */
    fun go(forward: Boolean): Boolean {
        cv?.let { c -> if (c.t < 0.999) { if (c.target == 0.0 && c.t <= 0.001 && c.front == forward) openCover(); return true } }
        if (curl.busy) return false
        if (zoom.active) resetZoom(true)
        if (!spread) { if (forward && focus == 0 && cur + 1 < pageCount) { focus = 1; focusTarget = 1.0; requestRender(); return true }; if (!forward && focus == 1) { focus = 0; focusTarget = 0.0; requestRender(); return true } }
        val s = beginSlot(forward) ?: return (look.cover && art != null && closeCover(!forward))      // past the first or last page: the book closes
        if (look.reduceMotion) { cur += if (forward) 2 else -2; focus = if (forward) 0 else 1; if (spread) focus = 0; focusPos = focus.toDouble(); focusTarget = focusPos; ensureTextures(); requestRender(); return true }
        slot = s; curl.cancel(); val lay = layout(); curl.autoTurn(s.edgeRight, lay.pw / lay.ph, forward)
        if (!spread) focusTarget = if (forward) 0.0 else 1.0
        requestRender(); return true
    }
    /** straight to a page (the page slider) */
    fun jumpTo(target: Int) {
        val t = target.coerceIn(0, max(pageCount - 1, 0)); curl.cancel(); slot = null; pointer = null; zoom.reset(true); cv = null; autoOpenAt = 0L
        cur = (t / 2) * 2; focus = if (spread) 0 else t % 2; focusPos = focus.toDouble(); focusTarget = focusPos; ensureTextures(); requestRender()
    }
    fun release() { released = true; worker.shutdownNow() }

    /** frame times while something moves, for the diagnostics line */
    class FrameStats { var width = 0; var height = 0; var msaa = 0; var gpu = ""; @Volatile var step = 0; private val ms = ArrayList<Double>()
        @Synchronized fun frame(v: Double) { if (v < 400) { ms.add(v); if (ms.size > 240) ms.removeAt(0) } }
        @Synchronized fun summary(): String { if (ms.size < 8) return "no frames yet"; val s = ms.sorted(); return "${s.size} frames, median %.1f ms, p95 %.1f, worst %.1f".format(s[s.size / 2], s[(s.size * 0.95).toInt()], s.last()) }
    }
    companion object {
        private val EMPTY: Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
        private val KEY_LIGHT = doubleArrayOf(-0.3244, -0.4867, 0.8111)
        private val RIBBON = doubleArrayOf(0.66, 0.12, 0.16)        // crimson silk: reads well on every leather
    }
}
