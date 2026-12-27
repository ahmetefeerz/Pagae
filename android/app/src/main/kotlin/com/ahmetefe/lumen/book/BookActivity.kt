package com.ahmetefe.lumen.book

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import com.ahmetefe.lumen.PdfEngine
import com.ahmetefe.lumen.R
import java.util.Locale

/**
 * The native (Kotlin + OpenGL ES) 3D book for a PDF that the native PDF engine has open. Full screen. Drag a page edge, swipe or
 * tap a side to turn; pinch or double-tap to zoom; tap the middle for the bar with the page slider; volume keys turn pages; Back
 * returns to the reader on the page you reached. A long press on the title shows what is running (resolution, anti-aliasing,
 * frame times).
 */
class BookActivity : Activity(), BookEvents, SensorEventListener {
    private var tiltSensor: Sensor? = null
    private var view: BookView? = null
    private var doc = ""; private var count = 0
    private lateinit var top: View; private lateinit var bottom: View; private lateinit var label: TextView; private lateinit var seek: SeekBar; private lateinit var zoomOut: TextView
    private var chrome = false; private var seeking = false

    override fun attachBaseContext(base: Context) {
        val lang = pendingLang
        if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        androidx.core.view.WindowCompat.enableEdgeToEdge(window)   // as on Android 15+: the bars' padding comes from the inset listener below
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        doc = intent.getStringExtra(EXTRA_DOC) ?: ""
        val sizes = PdfEngine.pageSizes(doc)
        if (sizes == null || sizes.isEmpty()) { finish(); return }
        count = sizes.size
        val start = (state?.getInt("page") ?: intent.getIntExtra(EXTRA_PAGE, 0)).coerceIn(0, count - 1)
        val look = BookLook.parse(intent.getStringExtra(EXTRA_LOOK) ?: intent.getStringExtra(EXTRA_QUALITY))
        val aspect = (sizes[0][0] / sizes[0][1]).toDouble()
        val v = BookView(this, count, aspect, { i, w, h -> PdfEngine.renderBitmap(doc, i, w, h) }, start, look, this, Annot.parse(pendingMarks, count)); view = v; pendingMarks = null
        pendingBg?.let { b -> v.renderer.background = b; v.renderer.backgroundDim = pendingBgDim }; pendingBg = null
        v.renderer.coverText = arrayOf(getString(R.string.cover_made), getString(R.string.cover_care), runCatching { packageManager.getPackageInfo(packageName, 0).versionName }.getOrNull() ?: "")
        if (look.tiltOn) tiltSensor = (getSystemService(Context.SENSOR_SERVICE) as? SensorManager)?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        val root = FrameLayout(this); root.setBackgroundColor(Color.rgb(11, 12, 16)); root.addView(v, FrameLayout.LayoutParams(-1, -1))
        // text selection (platform text on Android 15+, PdfBox before): long press a word, drag to extend; the bar marks it or copies it
        val sl = SelectionLayer(this, doc, onMark = { m -> made.add(m); keep(); val an = BookSelect.annot(m); v.queueEvent { v.renderer.addAnnot(m.page, an) }; offerUndo(m, an) },
            onCopy = { t -> (getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager).setPrimaryClip(android.content.ClipData.newPlainText("Pagae", t)); android.widget.Toast.makeText(this, R.string.sel_copied, android.widget.Toast.LENGTH_SHORT).show() })
        layer = sl; v.selection = sl; root.addView(sl, FrameLayout.LayoutParams(-1, -1))
        v.onLongPress = { x, y ->
            if (!PdfEngine.textSupported) { if (!toldOld) { toldOld = true; android.widget.Toast.makeText(this, R.string.sel_old, android.widget.Toast.LENGTH_LONG).show() } }
            else { val r = v.drawRatio; v.queueEvent { val m = v.renderer.pageMap(); if (m != null) v.renderer.cancelTouch()
                v.post { if (m != null && sl.begin(m, x * r, y * r, r)) { v.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS); if (v.fingerDown) v.selecting = true else sl.dragEnd() } } } }
        }

        fun dp(n: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n.toFloat(), resources.displayMetrics).toInt()
        fun pill(text: String, desc: String, onClick: () -> Unit) = TextView(this).apply {
            this.text = text; contentDescription = desc; setTextColor(Color.WHITE); textSize = 15f; gravity = Gravity.CENTER; minWidth = dp(48); minHeight = dp(48); setPadding(dp(14), 0, dp(14), 0)
            background = GradientDrawable().apply { cornerRadius = dp(24).toFloat(); setColor(0x33FFFFFF) }; isClickable = true; isFocusable = true; setOnClickListener { onClick() } }
        val bar = 0xD9101218.toInt()
        // top bar: back, title (long press: what is running), zoom reset
        val title = TextView(this).apply { text = look.title.ifBlank { getString(R.string.book_preview) }; setTextColor(Color.WHITE); textSize = 15f; maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END; setPadding(dp(12), 0, dp(12), 0)
            setOnLongClickListener { text = v.describe(); maxLines = 3; textSize = 11f; true } }
        zoomOut = pill("1×", getString(R.string.book_reset_zoom)) { v.resetZoom() }.apply { visibility = View.GONE }
        // search row: the words, how many were found, previous / next, close
        val field = android.widget.EditText(this).apply { hint = getString(R.string.book_search); setHintTextColor(0x99FFFFFF.toInt()); setTextColor(Color.WHITE); textSize = 15f; setSingleLine(); imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH; inputType = android.text.InputType.TYPE_CLASS_TEXT
            background = GradientDrawable().apply { cornerRadius = dp(24).toFloat(); setColor(0x33FFFFFF) }; setPadding(dp(16), 0, dp(16), 0); minHeight = dp(48)
            setOnEditorActionListener { tv, _, _ -> runSearch(tv.text.toString()); (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(tv.windowToken, 0); true } }
        found = TextView(this).apply { setTextColor(Color.WHITE); textSize = 13f; gravity = Gravity.CENTER; minWidth = dp(56) }
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(8), 0, 0); visibility = View.GONE
            addView(field, LinearLayout.LayoutParams(0, -2, 1f)); addView(found); addView(pill("‹", getString(R.string.book_prev)) { step(false) }); addView(pill("›", getString(R.string.book_next)) { step(true) }) }
        searchRow = row
        val bar1 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            addView(pill("←", getString(R.string.book_close)) { finish() }); addView(title, LinearLayout.LayoutParams(0, -2, 1f)); addView(zoomOut)
            addView(pill("▶", getString(R.string.book_read)) { toggleReading() }.also { readBtn = it })
            addView(pill("⌕", getString(R.string.book_search)) { val show = row.visibility != View.VISIBLE; row.visibility = if (show) View.VISIBLE else View.GONE; if (show) field.requestFocus() else endSearch() }) }
        top = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(bar); setPadding(dp(8), dp(8), dp(8), dp(8)); addView(bar1); addView(row) }
        // bottom bar: page slider and "12 / 240"
        label = TextView(this).apply { setTextColor(Color.WHITE); textSize = 14f; gravity = Gravity.CENTER; minWidth = dp(84) }
        seek = SeekBar(this).apply { max = count - 1; contentDescription = getString(R.string.book_goto)
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(s: SeekBar, p: Int, user: Boolean) { if (user) showPage(p) }
                override fun onStartTrackingTouch(s: SeekBar) { seeking = true }
                override fun onStopTrackingTouch(s: SeekBar) { seeking = false; v.jumpTo(s.progress) } }) }
        bottom = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setBackgroundColor(bar); setPadding(dp(12), dp(10), dp(12), dp(10))
            addView(seek, LinearLayout.LayoutParams(0, dp(48), 1f)); addView(label) }
        root.addView(top, FrameLayout.LayoutParams(-1, -2, Gravity.TOP)); root.addView(bottom, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
        undoPill = TextView(this).apply { setTextColor(Color.WHITE); textSize = 15f; gravity = Gravity.CENTER; minHeight = dp(48); setPadding(dp(18), 0, dp(18), 0); visibility = View.GONE; isClickable = true; isFocusable = true
            background = GradientDrawable().apply { cornerRadius = dp(24).toFloat(); setColor(0xF07482F5.toInt()) } }
        root.addView(undoPill, FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = dp(28) })
        top.visibility = View.GONE; bottom.visibility = View.GONE
        setContentView(root); showPage(start); immersive(true)
        // Android 13+ (and every app targeting Android 16) gets Back as a callback, not onBackPressed: a text selection is cleared first
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT) { val l = layer; if (l != null && l.active) l.clear() else finish() }
        root.setOnApplyWindowInsetsListener { _, ins ->            // keep the bars clear of cut-outs and system bars
            @Suppress("DEPRECATION") run { top.setPadding(dp(8) + ins.systemWindowInsetLeft, dp(8) + ins.systemWindowInsetTop, dp(8) + ins.systemWindowInsetRight, dp(8)); bottom.setPadding(dp(12) + ins.systemWindowInsetLeft, dp(10), dp(12) + ins.systemWindowInsetRight, dp(10) + ins.systemWindowInsetBottom) }
            ins }
    }
    // ---- kept on disk while the book is open: Android may end the app at any moment, and the reader only hears from this screen
    // when it closes. One small file per book; the web app takes it (MainActivity.nativeBookPending) and then lets it go.
    private var keepId = ""; private val keeper = java.util.concurrent.Executors.newSingleThreadExecutor()
    private fun keep() {
        val v = view ?: return; if (keepId.isEmpty()) return; val json = org.json.JSONObject().put("page", v.renderer.page).put("ops", BookSelect.ops(ArrayList(made))).toString(); val f = keptFile(this, keepId)
        if (!keeper.isShutdown) keeper.execute { try { f.parentFile?.mkdirs(); val t = java.io.File(f.path + ".part"); t.writeText(json); if (!t.renameTo(f)) t.delete() } catch (_: Exception) { } }
    }
    // ---- marks made here: shown at once, handed back to the reader when the book closes -----------------------------------
    private var toldOld = false; private var layer: SelectionLayer? = null; private val made = ArrayList<BookSelect.Made>(); private var undoPill: TextView? = null
    private val hideUndo = Runnable { undoPill?.visibility = View.GONE }
    private fun offerUndo(m: BookSelect.Made, an: Annot) {
        val p = undoPill ?: return; p.removeCallbacks(hideUndo)
        p.text = getString(if (m.kind == "hl") R.string.sel_done else R.string.sel_done_line) + "  ·  " + getString(R.string.sel_undo); p.visibility = View.VISIBLE; p.announceForAccessibility(p.text)
        p.setOnClickListener { if (made.remove(m)) view?.let { v -> keep(); v.queueEvent { v.renderer.removeAnnot(m.page, an) } }; p.visibility = View.GONE }
        p.postDelayed(hideUndo, 5000)
    }
    // Android 13+ uses the OnBackInvokedCallback registered in onCreate; this path serves Android 7-12 only
    @android.annotation.SuppressLint("GestureBackNavigation") @Deprecated("used below Android 13")
    override fun onBackPressed() { val l = layer; if (l != null && l.active) { l.clear(); return }; @Suppress("DEPRECATION") super.onBackPressed() }
    // ---- search: the page text (platform on Android 15+, PdfBox before); matches are painted onto the page pictures ------------
    private val search = BookSearch(); private var searchGen = 0; private var searchRow: View? = null; private lateinit var found: TextView
    private val searcher = java.util.concurrent.Executors.newSingleThreadExecutor()
    private fun runSearch(text: String) {
        if (!BookSearch.usable(text)) return
        if (!PdfEngine.textSupported) { android.widget.Toast.makeText(this, R.string.book_search_old, android.widget.Toast.LENGTH_LONG).show(); return }
        val gen = ++searchGen; search.start(text); val q = search.query; found.text = "…"; view?.setMarks(emptyMap())
        searcher.execute {
            val batch = ArrayList<Pair<Int, List<List<FloatArray>>>>()
            fun flush(done: Boolean) { val part = ArrayList(batch); batch.clear(); runOnUiThread { if (gen != searchGen) return@runOnUiThread; for ((pg, m) in part) search.add(pg, m)
                if (done) { val h = search.focusFrom(view?.renderer?.page ?: 0); show(h) } else found.text = "${search.count}…" } }
            for (i in 0 until count) { if (gen != searchGen) return@execute; val m = PdfEngine.searchPage(doc, i, q); if (!m.isNullOrEmpty()) batch.add(i to m); if (i % 25 == 24) flush(false) }
            flush(true)
        }
    }
    private fun show(h: BookSearch.Hit?) {
        found.text = if (search.count == 0) getString(R.string.book_none) else "${search.current + 1} / ${search.count}"; found.announceForAccessibility(found.text)
        view?.setMarks(search.marks()); if (h != null) view?.jumpTo(h.page)
    }
    private fun step(forward: Boolean) { if (search.count > 0) show(if (forward) search.next() else search.previous()) }
    private fun endSearch() { searchGen++; search.clear(); if (::found.isInitialized) found.text = ""; view?.setMarks(emptyMap()) }
    // ---- reading aloud: the page text (every version) spoken sentence by sentence; the page turns by itself -------------
    private val reader = ReadAloud(); private var tts: android.speech.tts.TextToSpeech? = null; private var readBtn: TextView? = null; private var readGen = 0
    private fun toggleReading() {
        if (reader.active) { stopReading(); return }
        if (!PdfEngine.textSupported) { android.widget.Toast.makeText(this, R.string.book_read_old, android.widget.Toast.LENGTH_LONG).show(); return }
        val gen = ++readGen; readBtn?.text = "■"; readBtn?.contentDescription = getString(R.string.book_read_stop)
        fun begin() { readPage(view?.renderer?.page ?: 0, gen, 0) }
        val t = tts; if (t != null) { begin(); return }
        tts = android.speech.tts.TextToSpeech(applicationContext) { status -> runOnUiThread { if (gen != readGen) return@runOnUiThread
            if (status != android.speech.tts.TextToSpeech.SUCCESS) { stopReading(); return@runOnUiThread }
            tts?.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) { runOnUiThread { if (id == "pg$readGen") speakNext(readGen) } }
                @Deprecated("old signature") override fun onError(id: String?) { runOnUiThread { stopReading() } } })
            begin() } }
    }
    /** loads a page's text off the main thread and starts speaking it; pages without text are skipped (at most [skipped] in a row) */
    private fun readPage(page: Int, gen: Int, skipped: Int) {
        if (gen != readGen) return; if (page >= count || skipped > 8) { if (skipped > 0) android.widget.Toast.makeText(this, R.string.book_no_text, android.widget.Toast.LENGTH_SHORT).show(); stopReading(); return }
        searcher.execute { val text = PdfEngine.pageText(doc, page); runOnUiThread { if (gen != readGen) return@runOnUiThread
            if (view?.renderer?.page != page) view?.jumpTo(page)
            if (reader.start(page, text)) speakNext(gen) else readPage(page + 1, gen, skipped + 1) } }
    }
    private fun speakNext(gen: Int) {
        if (gen != readGen || !reader.active) return
        val part = reader.next(); if (part == null) { readPage(reader.page + 1, gen, 0); return }
        tts?.speak(part, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "pg$gen")
    }
    private fun stopReading() { readGen++; reader.stop(); tts?.stop(); readBtn?.text = "▶"; readBtn?.contentDescription = getString(R.string.book_read) }
    private fun showPage(p: Int) { label.text = "${p + 1} / $count"; label.contentDescription = "${getString(R.string.book_page)} ${p + 1} / $count" }
    private fun immersive(on: Boolean) {
        if (Build.VERSION.SDK_INT >= 30) { val c = window.insetsController ?: return; val bars = WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars(); if (on) c.hide(bars) else c.show(bars) }
        else @Suppress("DEPRECATION") { window.decorView.systemUiVisibility = (if (on) (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION) else 0) or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN }   // stays edge to edge
    }

    // ---- from the book (main thread) --------------------------------------------------------------------------------------
    override fun pageChanged(page: Int) { keep(); if (!seeking) { seek.progress = page; showPage(page) }; view?.announceForAccessibility(label.contentDescription) }
    override fun toggleChrome() { chrome = !chrome; val vis = if (chrome) View.VISIBLE else View.GONE; top.visibility = vis; bottom.visibility = vis }
    override fun zoomChanged(zoom: Double) { val z = zoom > 1.02; zoomOut.visibility = if (z) View.VISIBLE else View.GONE; if (z) zoomOut.text = String.format(Locale.US, "%.1f×", zoom) }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); view?.let { out.putInt("page", it.renderer.page) } }
    override fun onPause() { super.onPause(); if (reader.active && !isChangingConfigurations) stopReading(); view?.onPause(); if (tiltSensor != null) (getSystemService(Context.SENSOR_SERVICE) as SensorManager).unregisterListener(this) }
    override fun onResume() { super.onResume(); view?.onResume(); tiltSensor?.let { (getSystemService(Context.SENSOR_SERVICE) as SensorManager).registerListener(this, it, SensorManager.SENSOR_DELAY_UI) } }
    // the light follows the phone: how the phone leans, from gravity, in the angles a browser would report
    override fun onSensorChanged(e: SensorEvent) {
        val v = view ?: return; val ax = e.values[0].toDouble(); val ay = e.values[1].toDouble(); val az = e.values[2].toDouble()
        val gamma = Math.toDegrees(Math.atan2(-ax, Math.abs(az) + 1e-3)); val beta = Math.toDegrees(Math.atan2(ay, az))
        if (v.renderer.tilt.aim(gamma, beta, v.width > v.height)) v.requestRender()
    }
    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    override fun onWindowFocusChanged(has: Boolean) { super.onWindowFocusChanged(has); if (has) immersive(true) }
    override fun onKeyDown(code: Int, ev: KeyEvent?): Boolean = when (code) {
        KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_PAGE_DOWN, KeyEvent.KEYCODE_SPACE -> { view?.turn(true); true }
        KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_PAGE_UP -> { view?.turn(false); true }
        else -> super.onKeyDown(code, ev)
    }
    override fun onKeyUp(code: Int, ev: KeyEvent?): Boolean = if (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP) true else super.onKeyUp(code, ev)
    override fun finish() { view?.let { setResult(RESULT_OK, Intent().putExtra(EXTRA_PAGE, it.renderer.page).putExtra(EXTRA_ANNOTS, if (made.isEmpty()) null else BookSelect.ops(made).toString())) }; lastMade = made.size; super.finish() }
    override fun onDestroy() { layer?.release(); readGen++; tts?.shutdown(); tts = null; keeper.shutdown(); searchGen++; searcher.shutdownNow(); view?.renderer?.release(); super.onDestroy() }

    companion object {
        fun keptFile(ctx: Context, id: String) = java.io.File(java.io.File(ctx.filesDir, "book-open"), id.replace(Regex("[^A-Za-z0-9_-]"), "_").take(80) + ".json")
        const val EXTRA_ANNOTS = "annots"; @Volatile var lastMade = 0; const val EXTRA_DOC = "doc"; const val EXTRA_PAGE = "page"; const val EXTRA_QUALITY = "quality"; const val EXTRA_LOOK = "look"; @Volatile var pendingLang: String? = null
        /** the reader's highlights and drawings for the book about to open (too large for an intent when a book is heavily marked) */
        @Volatile var pendingMarks: String? = null
        /** the room picture of the reader's theme (a custom theme with an image) and how much it is dimmed */
        @Volatile var pendingBg: android.graphics.Bitmap? = null; @Volatile var pendingBgDim = 0.3 }
}
