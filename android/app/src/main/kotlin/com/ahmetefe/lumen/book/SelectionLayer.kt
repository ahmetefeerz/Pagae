package com.ahmetefe.lumen.book

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import com.ahmetefe.lumen.PdfEngine
import com.ahmetefe.lumen.R
import java.util.concurrent.Executors
import kotlin.math.hypot

/**
 * Text selection over the native book (the platform selects PDF text on Android 15+, PdfBox-based TextLayout before). A long press picks the
 * word under the finger and dragging extends the selection; afterwards two handles adjust either end. A bar offers the four
 * meaning colours, underline, strike-through and copy. The book stands still while text is selected; the selected boxes are
 * drawn here, in perspective, over the page.
 */
@SuppressLint("ViewConstructor")
class SelectionLayer(ctx: Context, private val doc: String, private val onMark: (BookSelect.Made) -> Unit, private val onCopy: (String) -> Unit) : FrameLayout(ctx) {
    private fun dp(n: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n, resources.displayMetrics)
    private var map: PageMap? = null; private var ratio = 1.0
    private var page = -1; private var a = doubleArrayOf(0.0, 0.0); private var b = doubleArrayOf(0.0, 0.0)
    private var sel: PdfEngine.Selection? = null; private var lines: List<FloatArray> = emptyList()
    private var drag = 0                                          // 0 none, 1 start handle, 2 end handle, 3 the first drag after the long press
    private val worker = Executors.newSingleThreadExecutor(); @Volatile private var gen = 0; @Volatile private var busy = false; private var again = false
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x667482F5 }
    private val knob = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF7482F5.toInt() }
    private val bar: LinearLayout
    val active get() = page >= 0
    /** what is selected right now (for tests and the screen reader) */
    val selectedText get() = sel?.text
    /** the bar's buttons: the four colours, underline, strike-through, copy */
    fun button(i: Int): View? = bar.getChildAt(i)

    init {
        setWillNotDraw(false); visibility = View.GONE
        fun btn(label: String, desc: String, color: Int? = null, act: () -> Unit) = TextView(ctx).apply {
            text = label; contentDescription = desc; gravity = Gravity.CENTER; setTextColor(Color.WHITE); textSize = 15f; minWidth = dp(44f).toInt(); minHeight = dp(44f).toInt()
            setPadding(dp(10f).toInt(), 0, dp(10f).toInt(), 0); isClickable = true; isFocusable = true; setOnClickListener { act() }
            if (color != null) background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color); setStroke(dp(2f).toInt(), 0x66FFFFFF) }
        }
        bar = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(8f).toInt(), dp(6f).toInt(), dp(8f).toInt(), dp(6f).toInt()); elevation = dp(6f)
            background = GradientDrawable().apply { cornerRadius = dp(24f); setColor(0xF01A1C24.toInt()) }
            val names = mapOf("yellow" to R.string.nt_c_yellow, "green" to R.string.nt_c_green, "red" to R.string.nt_c_red, "blue" to R.string.nt_c_blue)
            for (c in BookSelect.COLORS) addView(btn("", ctx.getString(R.string.sel_highlight) + ": " + ctx.getString(names[c]!!), BookSelect.HEX[c]) { make("hl", c) }, LinearLayout.LayoutParams(dp(34f).toInt(), dp(34f).toInt()).apply { setMargins(dp(4f).toInt(), 0, dp(4f).toInt(), 0) })
            addView(btn("U̲", ctx.getString(R.string.sel_underline)) { make("ul", "yellow") })
            addView(btn("S̶", ctx.getString(R.string.sel_strike)) { make("st", "red") })
            addView(btn(ctx.getString(R.string.sel_copy), ctx.getString(R.string.sel_copy)) { sel?.let { onCopy(it.text) }; clear() })
        }
        addView(bar, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT)); bar.visibility = View.GONE
    }

    /** a long press at [px],[py] (drawing pixels) on the frozen book [m]; [r] drawing pixels per view pixel. False when no page is there. */
    fun begin(m: PageMap, px: Double, py: Double, r: Double): Boolean {
        val h = m.hit(px, py) ?: return false
        map = m; ratio = r; page = h.first; a = doubleArrayOf(h.second, h.third); b = a.copyOf(); sel = null; lines = emptyList(); drag = 3
        visibility = View.VISIBLE; bar.visibility = View.GONE; reselect(); return true
    }
    /** the finger of the long press moves on (view pixels) */
    fun dragTo(x: Float, y: Float) { val h = map?.hit(x * ratio, y * ratio, 0.02) ?: return; if (h.first != page) return; b = doubleArrayOf(h.second, h.third); reselect() }
    fun dragEnd() { drag = 0; placeBar(); invalidate() }
    fun clear() { gen++; page = -1; sel = null; lines = emptyList(); map = null; drag = 0; bar.visibility = View.GONE; visibility = View.GONE; invalidate() }

    private fun make(kind: String, color: String) { val s = sel ?: return; if (lines.isEmpty()) return; onMark(BookSelect.Made(page, kind, color, lines, s.text)); clear() }

    /** asks the platform for the text between the two ends, off the main thread; while it works the newest ends wait their turn */
    private fun reselect() {
        if (busy) { again = true; return }
        busy = true; val g = gen; val pg = page; val (s, e) = ordered()
        worker.execute {
            // the ends snap to whole words, as text selection does everywhere else: from the start of the first word to the end of the last
            fun word(p: DoubleArray) = PdfEngine.select(doc, pg, p[0], p[1], p[0], p[1])?.boxes?.let { BookSelect.mergeLines(it).firstOrNull() }
            val ws = word(s); val we = if (e[0] == s[0] && e[1] == s[1]) ws else word(e)
            val s2 = if (ws != null) doubleArrayOf(ws[0] + ws[2] * 0.02, ws[1] + ws[3] / 2.0) else s
            val e2 = if (we != null) doubleArrayOf(we[0] + we[2] * 0.98, we[1] + we[3] / 2.0) else e
            val r = PdfEngine.select(doc, pg, s2[0], s2[1], e2[0], e2[1])
            post { busy = false; if (g != gen || pg != page) return@post
                if (r != null) { sel = r; lines = BookSelect.mergeLines(r.boxes) }
                invalidate(); if (drag == 0) placeBar()
                if (again) { again = false; reselect() } }
        }
    }
    /** the two ends in reading order: top to bottom, then left to right on the same line */
    private fun ordered(): Pair<DoubleArray, DoubleArray> { val sameLine = kotlin.math.abs(a[1] - b[1]) < 0.012; val before = if (sameLine) b[0] < a[0] else b[1] < a[1]; return if (before) b to a else a to b }

    private fun screen(u: Double, v: Double): FloatArray? { val p = map?.toScreen(page, u, v) ?: return null; return floatArrayOf((p[0] / ratio).toFloat(), (p[1] / ratio).toFloat()) }
    private fun startKnob(): FloatArray? = lines.firstOrNull()?.let { screen(it[0].toDouble(), (it[1] + it[3]).toDouble()) }
    private fun endKnob(): FloatArray? = lines.lastOrNull()?.let { screen((it[0] + it[2]).toDouble(), (it[1] + it[3]).toDouble()) }

    private val linePath = Path()
    override fun onDraw(c: Canvas) {
        super.onDraw(c); if (!active) return
        for (r in lines) {
            val p0 = screen(r[0].toDouble(), r[1].toDouble()) ?: continue; val p1 = screen((r[0] + r[2]).toDouble(), r[1].toDouble()) ?: continue
            val p2 = screen((r[0] + r[2]).toDouble(), (r[1] + r[3]).toDouble()) ?: continue; val p3 = screen(r[0].toDouble(), (r[1] + r[3]).toDouble()) ?: continue
            val path = linePath; path.rewind(); path.moveTo(p0[0], p0[1]); path.lineTo(p1[0], p1[1]); path.lineTo(p2[0], p2[1]); path.lineTo(p3[0], p3[1]); path.close(); c.drawPath(path, fill)
        }
        if (drag != 3) { val k = dp(9f); startKnob()?.let { c.drawCircle(it[0], it[1] + k, k, knob) }; endKnob()?.let { c.drawCircle(it[0], it[1] + k, k, knob) } }
    }

    /** the bar sits above the selection, or below it when there is no room above */
    private fun placeBar() {
        if (!active || lines.isEmpty()) { bar.visibility = View.GONE; return }
        val top = lines.mapNotNull { screen(it[0].toDouble(), it[1].toDouble())?.get(1) }.minOrNull() ?: return
        val bottom = lines.mapNotNull { screen(it[0].toDouble(), (it[1] + it[3]).toDouble())?.get(1) }.maxOrNull() ?: return
        bar.visibility = View.VISIBLE; bar.measure(MeasureSpec.UNSPECIFIED, MeasureSpec.UNSPECIFIED)
        val bw = bar.measuredWidth; val bh = bar.measuredHeight; val gap = dp(14f)
        val y = if (top - gap - bh > dp(8f)) top - gap - bh else minOf(bottom + gap + dp(18f), height - bh - dp(8f))
        val mid = lines.mapNotNull { screen((it[0] + it[2] / 2).toDouble(), it[1].toDouble())?.get(0) }.average().toFloat()
        bar.x = (mid - bw / 2f).coerceIn(dp(8f), maxOf(dp(8f), width - bw - dp(8f))); bar.y = y
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (!active) return false
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                val reach = dp(30f); val k = dp(9f); val s = startKnob(); val t = endKnob()
                drag = when { s != null && hypot(e.x - s[0], e.y - (s[1] + k)) < reach -> 1; t != null && hypot(e.x - t[0], e.y - (t[1] + k)) < reach -> 2; else -> 0 }
                if (drag == 0) { clear(); return true }
                // the moving end becomes b; the other end stays put as a
                val (st, en) = ordered(); if (drag == 1) { a = en; b = st } else { a = st; b = en }
                bar.visibility = View.GONE
            }
            MotionEvent.ACTION_MOVE -> if (drag != 0) { val k = dp(9f); dragTo(e.x, e.y - k * 2) }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (drag != 0) dragEnd()
        }
        return true
    }
    fun release() { gen++; worker.shutdownNow() }
}
