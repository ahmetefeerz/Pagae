package com.ahmetefe.lumen

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebResourceResponse
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * Pagae's native PDF page renderer (first Kotlin module of the staged move away from JavaScript).
 *
 * What it does: draws PDF pages with the platform's PDFium-based [PdfRenderer] and hands the pixels to the page as raw RGBA,
 * so there is no image encoding or decoding on the way. Text (search, reading aloud, selection): PdfRenderer from Android 15
 * on, PdfBox-Android before (text/PdfBoxText.kt), with the same answers. Links and passwords stay with pdf.js for now.
 *
 * How the page talks to it:
 *   PagaePdf.begin(name) / chunk(id, base64) / end(id)  -> the bytes of an open document are copied into the app's private cache
 *   GET https://appassets.androidplatform.net/__pdf/<doc>/<page>?w=<px>&h=<px>  -> the page as w*h*4 bytes (answered on a
 *   WebView worker thread, never on the UI thread). With &x=&y=&tw=&th= only that part of the w*h picture is drawn and
 *   returned (tw*th*4 bytes): this is how a zoomed-in page stays sharp without a huge bitmap.
 *
 * Safety: every failure (protected file, damaged file, out of memory, unknown page) answers with an error and the page
 * falls back to pdf.js for that render. Nothing leaves the phone; file names and contents are never logged.
 *
 * The platform engine is native code, and native code can crash the whole app where Kotlin cannot catch it. Found by running
 * this class on Android 7.0: after PDFium there refuses a damaged file, the next document crashes inside PDFium a few
 * pages later. Three guards follow from that:
 *   1. a file that does not look like a PDF (no "%PDF-" at the start, no "%%EOF" near the end) never reaches PDFium;
 *   2. if PDFium still refuses a file on Android 10 or older, this engine switches itself off until the app restarts;
 *   3. a small marker file exists only while PDFium is working. If the app starts and finds one, the last run may have died
 *      inside PDFium: the engine stays off until the reader switches it on again. On Android 11+ the system says how the
 *      last run ended, so a marker left because Android simply closed the app (memory, swiped away) does not count.
 * Guard 1 checks the end of the file only on Android 10 or older: newer PDFium copes with files that carry bytes after
 * their last "%%EOF" (common in real files), and those must open.
 */
object PdfEngine {
    private const val MAX_DOCS = 3                 // the book in front of you, one for side-by-side comparison, one being added
    private const val MAX_PIXELS = 36_000_000L     // one render never asks for more than this (about 137 MB of RGBA)

    private class Doc(val file: File, val pfd: ParcelFileDescriptor, val renderer: PdfRenderer, val sizes: List<FloatArray>, val owned: Boolean = true) {
        @Volatile var used = System.nanoTime()
        /** the text reader for this book (PdfBox), opened the first time text is asked for on Android 14 or older */
        var box: com.ahmetefe.lumen.text.PdfBoxText? = null; var boxTried = false
        fun close(keepFile: Boolean = false) { try { renderer.close() } catch (_: Exception) {}; try { pfd.close() } catch (_: Exception) {}; synchronized(this) { box?.close(); box = null }; if (owned && !keepFile) file.delete() }
    }
    private class Upload(val file: File, val out: FileOutputStream) { var bytes = 0L }

    private val docs = ConcurrentHashMap<String, Doc>()
    private val uploads = ConcurrentHashMap<String, Upload>()
    private val seq = AtomicLong(1)
    @Volatile private var dir: File? = null
    val renders = AtomicLong(0); val renderNanos = AtomicLong(0); val failures = AtomicLong(0)
    @Volatile private var poisoned = false         // guard 2
    @Volatile private var crashed = false          // guard 3
    private var prefs: android.content.SharedPreferences? = null
    private val usable get() = dir != null && !poisoned && !crashed

    /** guard 3: runs native work with a marker on disk */
    private inline fun <T> guarded(block: () -> T): T {
        val m = dir?.let { File(it, "busy-" + seq.getAndIncrement()) }
        try { m?.createNewFile() } catch (_: Exception) { }
        try { return block() } finally { try { m?.delete() } catch (_: Exception) { } }
    }
    /** before Android 11 a file the platform renderer refuses can leave it unusable for the rest of the run (guard 2), so files
     *  it is known to refuse there (encrypted, or not shaped like a PDF) go to [PdfRepair] first */
    fun risky(f: File): Boolean = android.os.Build.VERSION.SDK_INT < 30 && (!looksLikePdf(f) || try {
        java.io.RandomAccessFile(f, "r").use { r -> val n = minOf(65536L, r.length()).toInt(); val b = ByteArray(n); r.seek(r.length() - n); r.readFully(b); String(b, Charsets.ISO_8859_1).contains("/Encrypt") }
    } catch (_: Exception) { true })
    /** guard 1 */
    /** "%PDF-" within the first kilobyte, as pdf.js accepts it */
    private fun hasPdfHeader(f: File): Boolean = try { java.io.RandomAccessFile(f, "r").use { r -> val head = ByteArray(minOf(1024L, r.length()).toInt()); r.readFully(head); String(head, Charsets.ISO_8859_1).contains("%PDF-") } } catch (_: Exception) { false }
    private fun looksLikePdf(f: File): Boolean = try {
        java.io.RandomAccessFile(f, "r").use { r ->
            val head = ByteArray(minOf(1024L, r.length()).toInt()); r.readFully(head)
            String(head, Charsets.ISO_8859_1).contains("%PDF-") && (android.os.Build.VERSION.SDK_INT >= 30 || run {
                val n = minOf(65536L, r.length()).toInt(); val tail = ByteArray(n); r.seek(r.length() - n); r.readFully(tail)
                String(tail, Charsets.ISO_8859_1).contains("%%EOF") })
        }
    } catch (_: Exception) { false }
    /** guard 3: whether the last run of the app ended in a native crash (Android 11+ knows; before that, assume it did) */
    private fun diedNatively(ctx: Context): Boolean {
        if (android.os.Build.VERSION.SDK_INT < 30) return true
        return try {
            val am = ctx.getSystemService(android.app.ActivityManager::class.java)
            val last = am.getHistoricalProcessExitReasons(ctx.packageName, 0, 1).firstOrNull() ?: return false
            last.reason == android.app.ApplicationExitInfo.REASON_CRASH_NATIVE
        } catch (_: Throwable) { true }
    }
    /** starts the engine if nothing has yet in this process (the app class does it first; this is the safety net) */
    @Synchronized fun ensure(ctx: Context) { if (dir == null) init(ctx.applicationContext) }
    /** whether the engine can open PDFs now, and why not: "" (it can), "crashed" or "refused" (see the guards) */
    val ready get() = usable
    fun offReason(): String = if (crashed) "crashed" else if (poisoned) "refused" else if (dir == null) "off" else ""
    /** the reader asked to try again after a crash or a refused file */
    fun reset() { crashed = false; poisoned = false; prefs?.edit()?.putBoolean("crashed", false)?.apply() }

    /** call once at start: empties what a previous run left behind */
    fun init(ctx: Context) {
        val d = File(ctx.cacheDir, "npdf"); d.mkdirs()
        val p = ctx.getSharedPreferences("pagae_pdf", Context.MODE_PRIVATE); prefs = p
        if (dir == null) {                                   // first start of this process: did the last one die inside PDFium?
            if (d.listFiles()?.any { it.name.startsWith("busy-") } == true && diedNatively(ctx)) p.edit().putBoolean("crashed", true).apply()
            crashed = p.getBoolean("crashed", false)
        }
        docs.values.toList().forEach { synchronized(it) { it.close() } }; docs.clear(); parked.clear()
        d.listFiles()?.forEach { it.delete() }; dir = d
        textRoot = File(ctx.cacheDir, "text").apply { mkdirs() }; com.ahmetefe.lumen.text.PdfBoxText.init(ctx)
    }
    @Volatile private var textRoot: File? = null
    /** Android 15+ reads text itself; before that the book's text comes from PdfBox (opened once per book, pages kept in a cache) */
    private val platformText get() = android.os.Build.VERSION.SDK_INT >= 35
    private fun boxPage(d: Doc, index: Int): com.ahmetefe.lumen.text.PageText? {
        val b = synchronized(d) { if (!d.boxTried) { d.boxTried = true; d.box = com.ahmetefe.lumen.text.PdfBoxText.open(d.file, textRoot) }; d.box } ?: return null
        return b.page(index)
    }

    /** documents closed to save memory: their key stays valid (the file is kept) and they are opened again the next time a
     *  screen draws from them (before v60 such a screen showed white pages for good) */
    private class Parked(val file: File, val sizes: List<FloatArray>, val owned: Boolean)
    private val parked = java.util.concurrent.ConcurrentHashMap<String, Parked>()
    private fun evictIfNeeded() {
        while (docs.size > MAX_DOCS) { val oldest = docs.entries.minByOrNull { it.value.used } ?: return
            docs.remove(oldest.key)?.let { d -> parked[oldest.key] = Parked(d.file, d.sizes, d.owned); synchronized(d) { d.close(keepFile = true) } } }
    }
    private fun unpark(key: String) { parked.remove(key)?.let { if (it.owned) it.file.delete() } }
    /** the open document behind [doc], opening a parked one again */
    private fun live(doc: String): Doc? {
        if (!usable) return null; docs[doc]?.let { return it }; val p = parked[doc] ?: return null
        return synchronized(parked) { docs[doc] ?: try {
            val pfd = ParcelFileDescriptor.open(p.file, ParcelFileDescriptor.MODE_READ_ONLY); val r = guarded { PdfRenderer(pfd) }
            Doc(p.file, pfd, r, p.sizes, p.owned).also { parked.remove(doc); docs[doc] = it; evictIfNeeded() }
        } catch (e: Throwable) { android.util.Log.w("Pagae", "reopen failed: $e"); null } }
    }

    /** the object the page sees as window.PagaePdf */
    class Bridge {
        @JavascriptInterface fun available(): Boolean = usable
        /** why it is off: "" (it is on), "crashed" (a past run died while drawing a PDF) or "refused" (see guard 2) */
        @JavascriptInterface fun offReason(): String = if (crashed) "crashed" else if (poisoned) "refused" else ""
        /** the user switched the engine on again after a crash */
        @JavascriptInterface fun reset() { crashed = false; prefs?.edit()?.putBoolean("crashed", false)?.apply() }
        @JavascriptInterface fun begin(): String {
            val d = dir ?: return ""; if (!usable) return ""
            return try { val id = "u" + seq.getAndIncrement(); val f = File(d, "$id.part"); uploads[id] = Upload(f, FileOutputStream(f)); id } catch (_: Exception) { "" }
        }
        @JavascriptInterface fun chunk(id: String?, b64: String?): Boolean {
            if (id == null || b64 == null) return false
            val u = uploads[id] ?: return false
            return try { val b = Base64.decode(b64, Base64.DEFAULT); u.out.write(b); u.bytes += b.size; true } catch (_: Exception) { abort(id); false }
        }
        @JavascriptInterface fun abort(id: String?) { if (id == null) return; uploads.remove(id)?.let { try { it.out.close() } catch (_: Exception) {}; it.file.delete() } }
        /** finishes the copy and opens the document; answers {"ok":true,"doc":"d3","pages":n,"sizes":[[w,h],...]} or {"ok":false,"error":"..."} */
        @JavascriptInterface fun end(id: String?, expectedBytes: Double): String {
            val u = (if (id == null) null else uploads.remove(id)) ?: return err("no upload")
            try { u.out.close() } catch (_: Exception) {}
            if (u.bytes <= 0 || u.bytes != expectedBytes.toLong()) { u.file.delete(); return err("incomplete") }
            val d = dir ?: return err("unavailable")
            if (!usable) { u.file.delete(); return err("off") }
            if (!hasPdfHeader(u.file)) { u.file.delete(); return err("unreadable") }
            val key = "d" + seq.getAndIncrement(); val f = File(d, "$key.pdf")
            if (!u.file.renameTo(f)) { u.file.delete(); return err("rename") }
            // a file the renderer is known to refuse before Android 11 (guard 2) goes straight to the readable copy
            val first = if (risky(f)) null else openOwned(f, key)
            var locked = lastError == "SecurityException" && first == null
            val opened = first ?: run {
                if (!usable) { f.delete(); return err("off") }
                val fixed = File(d, "$key-r.pdf"); val r = PdfRepair.repairTo(f, fixed); f.delete()
                if (r == PdfRepair.Result.PASSWORD) locked = true
                if (r == PdfRepair.Result.OK) openOwned(fixed, key) else null
            } ?: return err(if (locked) "protected" else "unreadable")
            val arr = JSONArray(); for (s in opened.sizes) arr.put(JSONArray().put(s[0].toDouble()).put(s[1].toDouble()))
            return JSONObject().put("ok", true).put("doc", key).put("pages", opened.sizes.size).put("sizes", arr).toString()
        }
        @JavascriptInterface fun close(doc: String?) { if (doc == null) return; PdfEngine.close(doc) }
        @JavascriptInterface fun stats(): String {
            val n = renders.get()
            return JSONObject().put("off", offReason()).put("renders", n).put("avgMs", if (n > 0) renderNanos.get() / n / 1e6 else 0.0).put("failures", failures.get()).put("open", docs.size).toString()
        }
        private fun err(m: String) = JSONObject().put("ok", false).put("error", m).toString()
    }

    /** the file of an open document (the native tools read it; they never change it), or null */
    /**
     * Opens a book the app keeps itself (its own file, read in place and never deleted here); returns its doc id or null
     * (engine off, not a PDF, protected or damaged). The same guards as for copied documents apply.
     */
    /** opens a file the engine owns (deleted when closed) under [key]; null when the renderer refuses it (see [lastError]) */
    private fun openOwned(f: File, key: String): Doc? {
        var pfd: ParcelFileDescriptor? = null
        return try {
            pfd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)
            val r = guarded { PdfRenderer(pfd) }          // throws SecurityException for protected files, IOException for damaged ones
            val sizes = ArrayList<FloatArray>(r.pageCount)
            guarded { for (i in 0 until r.pageCount) { r.openPage(i).use { p -> sizes.add(floatArrayOf(p.width.toFloat(), p.height.toFloat())) } } }
            Doc(f, pfd, r, sizes).also { docs[key] = it; evictIfNeeded() }
        } catch (e: Throwable) { lastError = e.javaClass.simpleName.take(40); try { pfd?.close() } catch (_: Exception) {}
            if (android.os.Build.VERSION.SDK_INT < 30) { poisoned = true; closeAll() }; null }   // guard 2
    }
    /** why the last [openFile] gave nothing: a short code shown with the "could not open" message, so a report can say what happened */
    @Volatile var lastError = ""; private set
    fun openFile(f: File): String? {
        val d = dir ?: run { lastError = "off"; return null }; if (!usable) { lastError = offReason(); return null }; if (!f.isFile) { lastError = "nofile"; return null }
        if (!looksLikePdf(f)) { lastError = "header"; return null }
        var pfd: ParcelFileDescriptor? = null
        return try {
            pfd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)
            val r = guarded { PdfRenderer(pfd) }; val sizes = ArrayList<FloatArray>(r.pageCount)
            guarded { for (i in 0 until r.pageCount) { r.openPage(i).use { p -> sizes.add(floatArrayOf(p.width.toFloat(), p.height.toFloat())) } } }
            val key = "f" + seq.getAndIncrement(); docs[key] = Doc(f, pfd, r, sizes, owned = false); evictIfNeeded(); d.exists(); key
        } catch (e: Throwable) { lastError = e.javaClass.simpleName.take(40); android.util.Log.w("Pagae", "PdfRenderer refused ${f.length()} bytes: $e")
            if (android.os.Build.VERSION.SDK_INT < 30) { poisoned = true; closeAll() }; try { pfd?.close() } catch (_: Exception) {}; null }   // guard 2
    }
    fun close(doc: String) { unpark(doc); docs.remove(doc)?.let { synchronized(it) { it.close() } } }
    fun fileOf(doc: String): File? = if (usable) (docs[doc]?.file ?: parked[doc]?.file)?.takeIf { it.isFile } else null
    /** page sizes in points of an open document, or null when it is not open (used by the native book) */
    fun pageSizes(doc: String): List<FloatArray>? = if (usable) (docs[doc]?.sizes ?: parked[doc]?.sizes) else null
    /** one page as a bitmap for the native book; null on any failure. Call from a worker thread. */
    fun renderBitmap(doc: String, index: Int, w: Int, h: Int): Bitmap? {
        val d = live(doc) ?: return null
        if (index < 0 || index >= d.sizes.size || w < 8 || h < 8 || w.toLong() * h > MAX_PIXELS) return null
        return try {
            d.used = System.nanoTime(); val t0 = System.nanoTime()
            val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); bmp.eraseColor(Color.WHITE)
            synchronized(d) { guarded { d.renderer.openPage(index).use { p -> val m = Matrix(); m.setScale(w / p.width.toFloat(), h / p.height.toFloat()); p.render(bmp, null, m, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) } } }
            renders.incrementAndGet(); renderNanos.addAndGet(System.nanoTime() - t0); bmp
        } catch (_: Throwable) { failures.incrementAndGet(); null }
    }

    /** a part (x, y, tw, th) of a page drawn at w x h: the sharp tiles of the native viewer when zoomed in. Call from a worker thread. */
    fun renderTile(doc: String, index: Int, w: Int, h: Int, x: Int, y: Int, tw: Int, th: Int, rot: Int = 0, into: Bitmap? = null): Bitmap? {
        val d = live(doc) ?: return null
        if (index < 0 || index >= d.sizes.size || w < 8 || h < 8 || tw < 1 || th < 1 || x < 0 || y < 0 || w > 40_000 || h > 40_000 || tw.toLong() * th > MAX_PIXELS) return null
        return try {
            d.used = System.nanoTime(); val t0 = System.nanoTime()
            val bmp = into?.takeIf { it.width == tw && it.height == th && it.isMutable } ?: Bitmap.createBitmap(tw, th, Bitmap.Config.ARGB_8888); bmp.eraseColor(Color.WHITE)
            // w x h is the drawn (turned) page; the page itself is drawn at w0 x h0 and turned by [rot] degrees clockwise
            val r = ((rot % 360) + 360) % 360; val w0 = if (r % 180 == 0) w else h; val h0 = if (r % 180 == 0) h else w
            synchronized(d) { guarded { d.renderer.openPage(index).use { p -> val m = Matrix(); m.setScale(w0 / p.width.toFloat(), h0 / p.height.toFloat())
                when (r) { 90 -> { m.postRotate(90f); m.postTranslate(h0.toFloat(), 0f) }; 180 -> { m.postRotate(180f); m.postTranslate(w0.toFloat(), h0.toFloat()) }; 270 -> { m.postRotate(270f); m.postTranslate(0f, w0.toFloat()) } }
                m.postTranslate(-x.toFloat(), -y.toFloat()); p.render(bmp, null, m, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) } } }
            renders.incrementAndGet(); renderNanos.addAndGet(System.nanoTime() - t0); bmp
        } catch (_: Throwable) { failures.incrementAndGet(); null }
    }

    /** PDF text (search, reading aloud, selection) on every Android version: the platform from Android 15 on, PdfBox before */
    val textSupported get() = platformText || com.ahmetefe.lumen.text.PdfBoxText.available
    /**
     * Where [query] occurs on a page: one entry per match, each a list of boxes (left, top, right, bottom as 0..1 of the page).
     * Null when text is not available (older Android, closed document, failure). Call from a worker thread.
     */
    fun searchPage(doc: String, index: Int, query: String): List<List<FloatArray>>? {
        if (query.isBlank()) return null
        val d = live(doc) ?: return null; if (index < 0 || index >= d.sizes.size) return null
        if (!platformText) return try { d.used = System.nanoTime(); boxPage(d, index)?.search(query)?.map { it.lines } } catch (_: Throwable) { failures.incrementAndGet(); null }
        if (android.os.Build.VERSION.SDK_INT < 35) return null
        return try { d.used = System.nanoTime(); synchronized(d) { guarded { d.renderer.openPage(index).use { p -> val w = p.width.toFloat(); val h = p.height.toFloat()
            p.searchText(query).map { m -> m.bounds.map { r -> floatArrayOf((r.left / w).coerceIn(0f, 1f), (r.top / h).coerceIn(0f, 1f), (r.right / w).coerceIn(0f, 1f), (r.bottom / h).coerceIn(0f, 1f)) } } } } }
        } catch (_: Throwable) { failures.incrementAndGet(); null }
    }

    /** text selected on a page: what it says and its boxes (left, top, right, bottom as 0..1 of the page) */
    class Selection(val text: String, val boxes: List<FloatArray>)
    /**
     * The text between two points of a page (fractions of the page), in reading order, as the platform selects it (Android 15+).
     * The same point twice selects the word there. Null when nothing is there or text cannot be read. Call from a worker thread.
     */
    fun select(doc: String, index: Int, ax: Double, ay: Double, bx: Double, by: Double): Selection? {
        val d = live(doc) ?: return null; if (index < 0 || index >= d.sizes.size) return null
        if (!platformText) return try { d.used = System.nanoTime(); val p = boxPage(d, index) ?: return null
            val pick = if (ax == bx && ay == by) p.wordAt(ax.toFloat(), ay.toFloat()) else p.select(ax.toFloat(), ay.toFloat(), bx.toFloat(), by.toFloat())
            pick?.takeIf { it.text.isNotBlank() }?.let { Selection(it.text.trim(), it.boxes) } } catch (_: Throwable) { failures.incrementAndGet(); null }
        if (android.os.Build.VERSION.SDK_INT < 35) return null
        return try { d.used = System.nanoTime(); synchronized(d) { guarded { d.renderer.openPage(index).use { p -> val w = p.width.toFloat(); val h = p.height.toFloat()
            fun pt(x: Double, y: Double) = android.graphics.pdf.models.selection.SelectionBoundary(android.graphics.Point((x.coerceIn(0.0, 1.0) * w).toInt(), (y.coerceIn(0.0, 1.0) * h).toInt()))
            val sel = p.selectContent(pt(ax, ay), pt(bx, by)) ?: return@use null
            val parts = sel.selectedTextContents; val text = parts.joinToString("") { it.text }.trim()
            val boxes = parts.flatMap { c -> c.bounds.map { r -> floatArrayOf((r.left / w).coerceIn(0f, 1f), (r.top / h).coerceIn(0f, 1f), (r.right / w).coerceIn(0f, 1f), (r.bottom / h).coerceIn(0f, 1f)) } }
            if (text.isEmpty() || boxes.isEmpty()) null else Selection(text, boxes) } } }
        } catch (_: Throwable) { failures.incrementAndGet(); null }
    }

    /** the text of a page in reading order (Android 15+), or null when it cannot be read. Call from a worker thread. */
    fun pageText(doc: String, index: Int): String? {
        val d = live(doc) ?: return null; if (index < 0 || index >= d.sizes.size) return null
        if (!platformText) return try { d.used = System.nanoTime(); boxPage(d, index)?.text } catch (_: Throwable) { failures.incrementAndGet(); null }
        if (android.os.Build.VERSION.SDK_INT < 35) return null
        return try { d.used = System.nanoTime(); synchronized(d) { guarded { d.renderer.openPage(index).use { p -> p.textContents.joinToString("\n") { it.text } } } } } catch (_: Throwable) { failures.incrementAndGet(); null }
    }

    /** answers /__pdf/<doc>/<page>?w=&h= ; null when the path is not ours */
    fun serve(uri: Uri): WebResourceResponse? {
        val path = uri.path ?: return null
        if (!path.startsWith("/__pdf/")) return null
        if (!usable) return fail(404, "closed")
        val t0 = System.nanoTime()
        return try {
            val parts = path.removePrefix("/__pdf/").split('/')
            val doc = live(parts[0]) ?: return fail(404, "closed")
            val index = parts[1].toInt()
            val w = uri.getQueryParameter("w")!!.toInt(); val h = uri.getQueryParameter("h")!!.toInt()
            val tile = uri.getQueryParameter("tw") != null
            val x = if (tile) uri.getQueryParameter("x")!!.toInt() else 0; val y = if (tile) uri.getQueryParameter("y")!!.toInt() else 0
            val ow = if (tile) uri.getQueryParameter("tw")!!.toInt() else w; val oh = if (tile) uri.getQueryParameter("th")!!.toInt() else h
            if (index < 0 || index >= doc.sizes.size || w < 8 || h < 8 || ow < 8 || oh < 8 || x < 0 || y < 0 || x + ow > w || y + oh > h
                || w > 40_000 || h > 40_000 || ow.toLong() * oh > MAX_PIXELS) return fail(400, "range")
            doc.used = System.nanoTime()
            val bmp = Bitmap.createBitmap(ow, oh, Bitmap.Config.ARGB_8888)
            val buf: ByteBuffer
            try {
                bmp.eraseColor(Color.WHITE)                    // PDF pages are transparent where nothing is drawn
                synchronized(doc) { guarded {                  // PdfRenderer allows one open page at a time
                    doc.renderer.openPage(index).use { p ->
                        val m = Matrix(); m.setScale(w / p.width.toFloat(), h / p.height.toFloat()); if (tile) m.postTranslate(-x.toFloat(), -y.toFloat())
                        p.render(bmp, null, m, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    }
                } }
                buf = ByteBuffer.allocate(ow * oh * 4); bmp.copyPixelsToBuffer(buf)   // ARGB_8888 is stored as R,G,B,A bytes
            } finally { bmp.recycle() }
            renders.incrementAndGet(); renderNanos.addAndGet(System.nanoTime() - t0)
            WebResourceResponse("application/octet-stream", null, 200, "OK",
                mapOf("Cache-Control" to "no-store", "X-Pdf-W" to ow.toString(), "X-Pdf-H" to oh.toString()), ByteArrayInputStream(buf.array()))
        } catch (e: Throwable) { failures.incrementAndGet(); fail(500, if (e is OutOfMemoryError) "memory" else "render") }
    }
    private fun fail(code: Int, why: String) = WebResourceResponse("text/plain", "utf-8", code, "Error", mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(why.toByteArray()))

    fun closeAll() { parked.keys.toList().forEach { unpark(it) }; val all = docs.values.toList(); docs.clear(); all.forEach { synchronized(it) { it.close() } }; uploads.keys.toList().forEach { Bridge().abort(it) } }
}
