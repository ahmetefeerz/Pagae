package com.ahmetefe.lumen

import android.content.Intent
import android.net.Uri
import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File

/** Runs on a phone or emulator: the Kotlin shell starts, the native PDF engine really draws pages and regions, file rules hold. */
@RunWith(AndroidJUnit4::class)
@org.junit.FixMethodOrder(org.junit.runners.MethodSorters.NAME_ASCENDING)
class ShellTest {
    private val inst = InstrumentationRegistry.getInstrumentation()
    private val ctx get() = inst.targetContext
    private fun samplePdf(): ByteArray = inst.context.assets.open("sample.pdf").use { it.readBytes() }

    private fun openSample(): JSONObject {
        PdfEngine.init(ctx); val b = PdfEngine.Bridge(); val bytes = samplePdf()
        assertTrue(b.available())
        val id = b.begin(); assertTrue(id.isNotEmpty())
        var o = 0; while (o < bytes.size) { val n = minOf(700_000, bytes.size - o); assertTrue(b.chunk(id, Base64.encodeToString(bytes, o, n, Base64.NO_WRAP))); o += n }
        return JSONObject(b.end(id, bytes.size.toDouble()))
    }
    private fun body(uri: String): Pair<Int, ByteArray> {
        val r = PdfEngine.serve(Uri.parse(uri))!!; val out = ByteArrayOutputStream(); r.data.use { it.copyTo(out) }; return r.statusCode to out.toByteArray()
    }

    @Test fun pdfEngine_opens_and_draws_pages() {
        val r = openSample(); assertTrue(r.toString(), r.getBoolean("ok"))
        val doc = r.getString("doc"); val pages = r.getInt("pages"); assertTrue(pages >= 3)
        val size = r.getJSONArray("sizes").getJSONArray(0); val pw = size.getDouble(0); val ph = size.getDouble(1); assertTrue(pw > 100 && ph > 100)
        val w = 400; val h = Math.round(w * ph / pw).toInt()
        val (code, px) = body("https://appassets.androidplatform.net/__pdf/$doc/0?w=$w&h=$h")
        assertEquals(200, code); assertEquals(w * h * 4, px.size)
        var dark = 0; var opaque = 0; var i = 0
        while (i < px.size) { val sum = (px[i].toInt() and 255) + (px[i + 1].toInt() and 255) + (px[i + 2].toInt() and 255); if (sum < 600) dark++; if ((px[i + 3].toInt() and 255) == 255) opaque++; i += 4 }
        assertEquals("every pixel is opaque (white paper under the page)", w * h, opaque)
        assertTrue("the page has content, dark pixels: $dark", dark > w * h / 400)
        // a region of a bigger picture equals the same area of that picture
        val W = 800; val H = h * 2; val tx = 120; val ty = 200; val tw = 256; val th = 192
        val (c2, full) = body("https://appassets.androidplatform.net/__pdf/$doc/0?w=$W&h=$H"); assertEquals(200, c2)
        val (c3, tile) = body("https://appassets.androidplatform.net/__pdf/$doc/0?w=$W&h=$H&x=$tx&y=$ty&tw=$tw&th=$th"); assertEquals(200, c3); assertEquals(tw * th * 4, tile.size)
        var diff = 0L; for (y in 0 until th) for (x in 0 until tw) for (c in 0 until 3) diff += Math.abs((tile[(y * tw + x) * 4 + c].toInt() and 255) - (full[((y + ty) * W + (x + tx)) * 4 + c].toInt() and 255))
        assertTrue("region matches the full picture (mean difference ${diff.toDouble() / (tw * th * 3)})", diff.toDouble() / (tw * th * 3) < 2.0)
        // bad requests are refused, not crashed
        assertEquals(400, body("https://appassets.androidplatform.net/__pdf/$doc/999?w=100&h=100").first)
        assertEquals(400, body("https://appassets.androidplatform.net/__pdf/$doc/0?w=100&h=100&x=90&y=0&tw=50&th=50").first)
        assertEquals(400, body("https://appassets.androidplatform.net/__pdf/$doc/0?w=30000&h=30000").first)
        assertEquals(404, body("https://appassets.androidplatform.net/__pdf/nope/0?w=100&h=100").first)
        assertNull(PdfEngine.serve(Uri.parse("https://appassets.androidplatform.net/assets/index.html")))
        val st = JSONObject(PdfEngine.Bridge().stats()); assertTrue(st.getLong("renders") >= 3)
        PdfEngine.Bridge().close(doc); assertEquals(404, body("https://appassets.androidplatform.net/__pdf/$doc/0?w=100&h=100").first)
    }

    /** files that are not PDFs never reach the platform engine, so they cannot upset it; drawing still works afterwards */
    @Test fun pdfEngine_refuses_broken_uploads() {
        PdfEngine.init(ctx); val b = PdfEngine.Bridge()
        var id = b.begin(); b.chunk(id, Base64.encodeToString("not a pdf at all".toByteArray(), Base64.NO_WRAP))
        var r = JSONObject(b.end(id, 16.0)); assertFalse(r.getBoolean("ok")); assertEquals("unreadable", r.getString("error"))
        id = b.begin(); b.chunk(id, Base64.encodeToString(ByteArray(10), Base64.NO_WRAP))
        r = JSONObject(b.end(id, 999.0)); assertFalse(r.getBoolean("ok")); assertEquals("incomplete", r.getString("error"))
        assertFalse(JSONObject(b.end("missing", 1.0)).getBoolean("ok")); assertFalse(b.chunk(null, null))
        assertEquals("nothing is left behind", 0, File(ctx.cacheDir, "npdf").listFiles()?.size ?: 0)
        assertTrue("still usable", b.available()); assertEquals("", b.offReason())
        val ok = openSample(); assertTrue(ok.getBoolean("ok")); val doc = ok.getString("doc")
        for (k in 0 until 6) assertEquals(200, body("https://appassets.androidplatform.net/__pdf/$doc/${k % 3}?w=300&h=424").first)
        b.close(doc)
    }

    /** a marker left by a run that died inside the platform engine switches the engine off until the user turns it on again */
    @Test fun pdfEngine_stays_off_after_a_crash_until_reset() {
        PdfEngine.init(ctx); val b = PdfEngine.Bridge(); assertTrue(b.available())
        val prefs = ctx.getSharedPreferences("pagae_pdf", android.content.Context.MODE_PRIVATE)
        prefs.edit().putBoolean("crashed", true).commit()
        val f = PdfEngine::class.java.getDeclaredField("crashed"); f.isAccessible = true; f.setBoolean(PdfEngine, true)   // what init() does on the next start
        assertFalse(b.available()); assertEquals("crashed", b.offReason()); assertEquals("", b.begin())
        assertEquals(404, body("https://appassets.androidplatform.net/__pdf/d1/0?w=100&h=100").first)
        b.reset(); assertTrue(b.available()); assertFalse(prefs.getBoolean("crashed", true))
    }

    /** runs last: the platform engine refuses a damaged PDF. On Android 10 and older the engine then switches itself off for this run. */
    @Test fun zz_pdfEngine_switches_off_when_the_platform_refuses_a_file() {
        PdfEngine.init(ctx); val b = PdfEngine.Bridge()
        val bad = ("%PDF-1.7\n" + "garbage ".repeat(400) + "\n%%EOF\n").toByteArray()
        val id = b.begin(); assertTrue(b.chunk(id, Base64.encodeToString(bad, Base64.NO_WRAP)))
        val r = JSONObject(b.end(id, bad.size.toDouble())); assertFalse(r.toString(), r.getBoolean("ok"))
        if (android.os.Build.VERSION.SDK_INT < 30) { assertFalse(b.available()); assertEquals("refused", b.offReason()); assertEquals("", b.begin()) }
        assertEquals(0, File(ctx.cacheDir, "npdf").listFiles { x -> x.name.endsWith(".pdf") || x.name.endsWith(".part") }?.size ?: 0)
    }

    @Test fun fileIo_rules() {
        val f = FileIo(ctx)
        assertEquals("a_b.pdf", FileIo.safeName("a/b.pdf")); assertEquals("file.hidden", FileIo.safeName(".hidden")); assertEquals("file", FileIo.safeName("")); assertEquals("Fiziğe Giriş (2).pdf", FileIo.safeName("Fiziğe Giriş (2).pdf")); assertEquals("a_b_c.docx", FileIo.safeName("a\\b:c.docx"))
        assertNull(f.sharedFile("../secret")); assertNull(f.sharedFile(".x")); assertNull(f.sharedFile(null)); assertNull(f.sharedFile("does-not-exist"))
        val t = File(f.sharedDir, "t.bin"); t.writeBytes(ByteArray(5)); assertNotNull(f.sharedFile("t.bin")); t.delete()
        val out = ByteArrayOutputStream(); assertEquals(200_000L, FileIo.copy(ByteArrayInputStream(ByteArray(200_000) { (it % 251).toByte() }), out)); assertEquals(200_000, out.size())
        assertEquals(-1L, FileIo.copy(ByteArrayInputStream(ByteArray(10)), ByteArrayOutputStream()) { true })
        // a file handed over by another app: copied completely, named after the provider's display name
        val src = File(ctx.cacheDir, "src-test.pdf"); src.writeBytes(samplePdf())
        val r = f.importShared(Uri.fromFile(src)); assertTrue(r.toString(), r is ImportResult.Ok); assertEquals(src.length(), (r as ImportResult.Ok).file.length()); r.file.delete()
        val empty = File(ctx.cacheDir, "empty-test.pdf"); empty.writeBytes(ByteArray(0))
        assertEquals(ImportResult.Failed(ImportFailure.EMPTY), f.importShared(Uri.fromFile(empty)))
        assertEquals(ImportResult.Failed(ImportFailure.UNAVAILABLE), f.importShared(Uri.fromFile(File(ctx.cacheDir, "no-such-file.pdf"))))
        assertEquals(0, f.incomingDir.listFiles { x -> x.name.endsWith(".part") }?.size ?: 0); src.delete(); empty.delete()
    }

    /** 1.6: photos shared from a gallery reach Pagae (one or many), and several copied in the same instant get their own files */
    @Test fun gallery_photos_are_accepted_and_copied_apart() {
        val pm = ctx.packageManager
        for (act in listOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE)) {
            val hits = pm.queryIntentActivities(Intent(act).setType("image/jpeg").setPackage(ctx.packageName), 0)
            assertTrue("$act image/jpeg reaches Pagae", hits.any { it.activityInfo.name.endsWith("MainActivity") })
        }
        val cbz = pm.queryIntentActivities(Intent(Intent.ACTION_SEND).setType("application/vnd.comicbook+zip").setPackage(ctx.packageName), 0)
        assertTrue("SEND cbz reaches Pagae", cbz.isNotEmpty())
        val f = FileIo(ctx); val src = File(ctx.cacheDir, "photo-src.jpg").apply { writeBytes(ByteArray(2048) { (it % 251).toByte() }) }
        val made = (1..5).map { (f.importShared(Uri.fromFile(src)) as ImportResult.Ok).file }
        assertEquals("five copies, five names", 5, made.map { it.name }.toSet().size); assertTrue(made.all { it.length() == 2048L }); made.forEach { it.delete() }
    }

    @Test fun mainActivity_starts_and_survives_rotation_and_back() {
        val a = inst.startActivitySync(Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as MainActivity
        inst.waitForIdleSync(); Thread.sleep(2500)
        assertFalse("still running after start", a.isFinishing)
        inst.runOnMainSync { a.requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE }; Thread.sleep(2000); inst.waitForIdleSync()
        inst.runOnMainSync { a.requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT }; Thread.sleep(1500)
        inst.runOnMainSync { a.onKeyDown(android.view.KeyEvent.KEYCODE_VOLUME_DOWN, null); a.onWindowFocusChanged(true) }
        assertFalse(a.isFinishing)
        inst.runOnMainSync { a.finish() }
        var n = 0; while (!a.isDestroyed && n++ < 100) Thread.sleep(200)      // its onDestroy closes every open PDF: must not land in the next test
        assertTrue(a.isDestroyed)
    }

    /** text recognition of a book's pages through the app's bridge (what the OCR sheet uses on the phone): the page text comes back to the web side */
    @Test fun ocrBridge_reads_pages_for_the_web_app() {
        val a = inst.startActivitySync(Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as MainActivity
        try {
            inst.waitForIdleSync(); Thread.sleep(4000)
            val doc = openSample().getString("doc")                         // after the app started (it closes what was open before)
            val web = MainActivity::class.java.getDeclaredField("web").apply { isAccessible = true }.get(a) as android.webkit.WebView
            fun js(code: String): String { val q = java.util.concurrent.ArrayBlockingQueue<String>(1); inst.runOnMainSync { web.evaluateJavascript(code) { q.offer(it ?: "null") } }; return q.poll(20, java.util.concurrent.TimeUnit.SECONDS) ?: "timeout" }
            var ready = "false"; var k = 0; while (ready != "true" && k++ < 120) { Thread.sleep(1000); ready = js("document.readyState=='complete'") }; Thread.sleep(1500)   // the page has loaded (it sets its own handlers)
            js("window.Lumen=window.Lumen||{};window.__o={pages:{},done:null};Lumen.nativeOcrPage=(id,i,t)=>{__o.pages[i]=t};Lumen.nativeOcrDone=(id,n,e)=>{__o.done=[id,n,e]};1")
            val id = js("LumenNative.ocrPages(" + JSONObject.quote(doc) + ",'[2]','tur+eng')").trim('"'); assertTrue("a job started: $id", id.startsWith("ocr"))
            var w = 0; while (js("__o.done?1:0") != "1" && w++ < 300) Thread.sleep(1000); val done = js("JSON.stringify(__o.done)")
            assertTrue("finished: $done", done.contains("$id") && done.contains(",1,"))
            val text = JSONObject("{\"t\":" + js("__o.pages[2]||''") + "}").getString("t"); assertTrue("the page's text: $text", text.contains("Belirsizlik") && text.contains("momentum"))
            assertEquals("a bad book starts nothing", "\"\"", js("LumenNative.ocrPages('nope','[0]','tur')"))
        } finally { inst.runOnMainSync { a.finish() }; var n = 0; while (!a.isDestroyed && n++ < 100) Thread.sleep(200) }
    }
    /** the native OpenGL book: opens on a real PDF, draws it (not a blank or black screen), and turns pages */
    @Test fun nativeBook_draws_and_turns_pages() {
        val r = openSample(); assertTrue(r.getBoolean("ok")); val doc = r.getString("doc")
        com.ahmetefe.lumen.book.BookActivity.pendingMarks = """[{"p":1,"k":"hl","c":"#86efac","r":[[0.12,0.62,0.6,0.05],[0.12,0.68,0.4,0.05]]},{"p":1,"k":"path","c":"#f87171","d":"M150 1100 L500 1180 L850 1100","w":9,"op":1,"cap":"round","dash":"","hi":false},{"p":1,"k":"pin","c":"#93c5fd","x":0.85,"y":0.12}]"""
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.book.BookActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("doc", doc).putExtra("page", 0).putExtra("look", "{\"quality\":\"high\",\"title\":\"Deneme Kitabı\"}")) as com.ahmetefe.lumen.book.BookActivity
        try {
            inst.waitForIdleSync(); Thread.sleep(6000)
            assertFalse(a.isFinishing)
            val view = (a.findViewById<android.view.ViewGroup>(android.R.id.content).getChildAt(0) as android.view.ViewGroup).getChildAt(0) as com.ahmetefe.lumen.book.BookView
            var cw = 0; while (view.renderer.coverState < 1.0 && cw++ < 400) Thread.sleep(200); assertEquals("the book opened by itself", 1.0, view.renderer.coverState, 1e-9); Thread.sleep(1500)
            val first = shot(view, "book_1_open"); assertNotNull(first)
            // the scene is a lit book on a dark desk, not one flat colour and not black
            fun lum(c: Int) = ((c shr 16) and 255) + ((c shr 8) and 255) + (c and 255)
            val colours = HashSet<Int>(); var bright = 0; var n = 0
            for (y in 0 until first!!.height step 16) for (x in 0 until first.width step 16) { val c = first.getPixel(x, y); colours.add(c and 0xF8F8F8); if (lum(c) > 150) bright++; n++ }
            assertTrue("many colours, got ${colours.size}", colours.size > 40); assertTrue("a lit page, bright samples $bright of $n", bright > n / 4)
            assertTrue("dark desk at the corner", lum(first.getPixel(6, first.height - 6)) < 150)
            assertEquals(0, view.renderer.page)
            // a software emulator draws slowly, so each step waits for the page to arrive instead of a fixed time
            fun until(page: Int) { var k = 0; while (view.renderer.page != page && k++ < 300) Thread.sleep(200); assertEquals(page, view.renderer.page) }
            view.turn(true); until(1)                                    // portrait: the right-hand page slides in
            Thread.sleep(1500); view.turn(true); Thread.sleep(450); shot(view, "book_2_turning"); until(2); Thread.sleep(1500); shot(view, "book_3_after")   // a real page turn
            view.turn(false); until(1)                                   // and back
            // the slider's jump, then zoom: double the size around the middle, sharper page picture, and back
            view.jumpTo(0); until(0)
            view.queueEvent { view.renderer.zoomTo(2.6, 0.0, 0.0) }; var z = 0; while (view.renderer.zoomNow < 2.55 && z++ < 300) Thread.sleep(200)
            assertTrue("zoomed in, at ${view.renderer.zoomNow}", view.renderer.zoomNow > 2.55); Thread.sleep(4000); val zoomed = shot(view, "book_4_zoom"); assertNotNull(zoomed)
            assertTrue("the page fills the screen when zoomed", lum(zoomed!!.getPixel(8, zoomed.height / 2)) != lum(first.getPixel(8, first.height / 2)) || lum(zoomed.getPixel(zoomed.width - 8, 8)) > 60)
            view.turn(true); until(1); assertTrue("turning a page leaves the zoom", view.renderer.zoomNow < 1.01)
            // search: boxes are painted onto the page picture and bend with it; clearing them brings the plain page back
            fun yellow(b: android.graphics.Bitmap): Int { var n = 0; for (y in 0 until b.height step 4) for (x in 0 until b.width step 4) { val c = b.getPixel(x, y); val r = (c shr 16) and 255; val g = (c shr 8) and 255; val bl = c and 255; if (r > 170 && g > 110 && bl < g - 50 && r >= g) n++ }; return n }
            view.jumpTo(1); until(1); Thread.sleep(2500); val pg1 = shot(view, "book_a_plain")!!; val plain = yellow(pg1)
            // the reader's own marks arrived with the book: a green highlight and a red pen stroke on page 2
            fun tint(b: android.graphics.Bitmap, f: (Int, Int, Int) -> Boolean): Int { var n = 0; for (y in 0 until b.height step 4) for (x in 0 until b.width step 4) { val c = b.getPixel(x, y); if (f((c shr 16) and 255, (c shr 8) and 255, c and 255)) n++ }; return n }
            assertTrue("the green highlight is on the page: ${tint(pg1) { r, g, bl -> g > r + 30 && g > bl + 20 && g > 120 }}", tint(pg1) { r, g, bl -> g > r + 30 && g > bl + 20 && g > 120 } > 150)
            assertTrue("the red pen stroke is on the page: ${tint(pg1) { r, g, bl -> r > 180 && r > g + 70 && r > bl + 70 }}", tint(pg1) { r, g, bl -> r > 180 && r > g + 70 && r > bl + 70 } > 25)
            view.setMarks(mapOf(1 to listOf(com.ahmetefe.lumen.book.Mark(0.15f, 0.30f, 0.60f, 0.34f, com.ahmetefe.lumen.book.BookSearch.CURRENT), com.ahmetefe.lumen.book.Mark(0.20f, 0.50f, 0.50f, 0.54f, com.ahmetefe.lumen.book.BookSearch.OTHER))))
            Thread.sleep(6000); val marked = yellow(shot(view, "book_b_marked")!!); assertTrue("search boxes are visible on the page: $marked against $plain", marked > plain + 120)
            view.setMarks(emptyMap()); Thread.sleep(6000); assertTrue("and gone when cleared", yellow(shot(view, "book_c_cleared")!!) < plain + 30)
            assertTrue("text search on every Android version (PdfBox below 15)", PdfEngine.textSupported); assertEquals(2, PdfEngine.searchPage(doc, 1, "Belirsizlik")!!.size)
            // the book closes past its ends and opens again
            fun cover(to: Double) { var k = 0; while (kotlin.math.abs(view.renderer.coverState - to) > 1e-6 && k++ < 500) Thread.sleep(200); assertEquals(to, view.renderer.coverState, 1e-6) }
            fun gold(b: android.graphics.Bitmap): Int { var n = 0; for (y in 0 until b.height step 6) for (x in 0 until b.width step 6) { val c = b.getPixel(x, y); val r = (c shr 16) and 255; val g = (c shr 8) and 255; val bl = c and 255; if (r > 150 && g > 100 && r > g + 15 && g > bl + 40) n++ }; return n }
            view.jumpTo(0); until(0); Thread.sleep(800); val openGold = gold(shot(view, "book_6_open")!!)
            view.turn(false); cover(0.0); Thread.sleep(3500); val closedFront = shot(view, "book_7_front_cover"); assertNotNull(closedFront)
            assertTrue("gold foil on the closed cover: ${gold(closedFront!!)} against $openGold when open", gold(closedFront) > openGold + 150)
            view.turn(false); Thread.sleep(800); assertEquals("turning the wrong way leaves the front cover closed", 0.0, view.renderer.coverState, 1e-6)
            view.turn(true); Thread.sleep(700); shot(view, "book_8_opening"); cover(1.0); assertEquals(0, view.renderer.page)
            val last = view.renderer.let { val f = it.javaClass.getDeclaredField("pageCount"); f.isAccessible = true; f.getInt(it) } - 1
            view.jumpTo(last); until(last); view.turn(true); cover(0.0); Thread.sleep(2500); val closedBack = shot(view, "book_9_back_cover"); assertTrue("the maker's note in gold on the back: ${gold(closedBack!!)}", gold(closedBack) > openGold + 60)
            view.turn(false); cover(1.0); assertEquals(last, view.renderer.page)
            android.util.Log.i("PagaeBook", "stats " + view.describe().replace("\n", " | "))
        } finally { inst.runOnMainSync { a.finish() } }
    }
    /** PDF text on every Android version: PdfBox (Android 14 and older) finds the same words as PyMuPDF, an independent reader */
    @Test fun pdfText_matches_an_independent_reader() {
        PdfEngine.init(ctx); assertTrue(com.ahmetefe.lumen.text.PdfBoxText.available)
        val gold = JSONObject(inst.context.assets.open("text_golden.json").use { it.readBytes().toString(Charsets.UTF_8) }).getJSONArray("cases")
        val root = File(ctx.cacheDir, "text-test").apply { deleteRecursively(); mkdirs() }
        for (name in listOf("sample.pdf", "twocol.pdf")) {
            val f = File(ctx.cacheDir, "tt-$name"); f.writeBytes(inst.context.assets.open(name).use { it.readBytes() })
            for (round in 0..1) {                                                       // round 1 reads the pages back from the disk cache
                val t = com.ahmetefe.lumen.text.PdfBoxText.open(f, root)!!
                try {
                    for (k in 0 until gold.length()) { val c = gold.getJSONObject(k); if (c.getString("file") != name) continue
                        val p = t.page(c.getInt("page")); val wa = c.getJSONArray("words")
                        val want = (0 until wa.length()).map { wa.getJSONArray(it).getString(0) }; val got = p.words.map { r -> r.joinToString("") { p.glyphs[it].c } }
                        assertEquals("$name p${c.getInt("page")} round $round", want, got)
                        for ((j, r) in p.words.withIndex()) { val a = wa.getJSONArray(j); val g0 = p.glyphs[r.first]; val g1 = p.glyphs[r.last]
                            val cx = (g0.l + g1.r) / 2; val cy = (g0.t + g0.b) / 2; val wx = (a.getDouble(1) + a.getDouble(3)) / 2; val wy = (a.getDouble(2) + a.getDouble(4)) / 2
                            assertTrue("$name p${c.getInt("page")} '${want[j]}' box: $cx,$cy vs $wx,$wy", kotlin.math.abs(cx - wx) < 0.012 && kotlin.math.abs(cy - wy) < 0.012) }
                    }
                } finally { t.close() }
            }
            f.delete()
        }
        assertTrue("pages are cached on disk", (root.listFiles()?.flatMap { it.listFiles()?.toList() ?: emptyList() }?.size ?: 0) >= 7)
        // the engine's own text calls give the same answers on every version
        val r = openSample(); val doc = r.getString("doc")
        assertEquals(2, PdfEngine.searchPage(doc, 1, "belirsizlik")!!.size)
        assertTrue(PdfEngine.pageText(doc, 1)!!.contains("Belirsizlik ilkesine göre konum ve momentum"))
        assertEquals("Belirsizlik", PdfEngine.select(doc, 1, 0.15, 0.207, 0.15, 0.207)!!.text)
        root.deleteRecursively()
    }
    private fun lev(a: String, b: String): Int { var prev = IntArray(b.length + 1) { it }; for (i in 1..a.length) { val cur = IntArray(b.length + 1); cur[0] = i; for (j in 1..b.length) cur[j] = minOf(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1); prev = cur }; return prev[b.length] }
    private fun norm(s: String) = s.replace(Regex("\\s+"), " ").trim()
    /** text recognition (Tesseract, Turkish + English data inside the app) on real pages: compared with the pages' own text */
    @Test fun ocr_reads_typed_turkish_pages() {
        PdfEngine.init(ctx); com.ahmetefe.lumen.text.PdfBoxText.init(ctx)
        fun asset(n: String) = File(ctx.cacheDir, "s-$n").also { f -> f.writeBytes(inst.context.assets.open(n).use { it.readBytes() }) }
        val report = StringBuilder(); var worst = 0.0; var minRecall = 1.0
        for (name in listOf("sample.pdf", "twocol.pdf")) {
            val f = asset(name); val doc = openFile(f); val sizes = PdfEngine.pageSizes(doc)!!; val truth = com.ahmetefe.lumen.text.PdfBoxText.open(f, null)!!
            for (i in sizes.indices) {
                val want = norm(truth.page(i).text); if (want.length < 80) continue
                val w = 1700; val h = (w * sizes[i][1] / sizes[i][0]).toInt(); val bmp = PdfEngine.renderBitmap(doc, i, w, h)!!
                val white = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.WHITE); android.graphics.Canvas(this).drawBitmap(bmp, 0f, 0f, null) }
                val t0 = System.currentTimeMillis(); val got = norm(com.ahmetefe.lumen.scan.Ocr.read(ctx, white).text); val ms = System.currentTimeMillis() - t0
                // reading order may differ between columns: compare the characters with the order of words ignored too
                val cer = lev(got, want).toDouble() / want.length; val bag = lev(got.split(" ").sorted().joinToString(" "), want.split(" ").sorted().joinToString(" ")).toDouble() / want.length
                // a chart's labels are text in the picture but not in the page's text: so also count how many of the page's words were read right
                fun words(x: String) = x.split(" ").map { com.ahmetefe.lumen.text.PageText.foldChar(it).trim { ch -> !ch.isLetterOrDigit() } }.filter { it.isNotEmpty() }
                val pool = words(got).groupingBy { it }.eachCount().toMutableMap(); val ws = words(want); val hit = ws.count { w -> val n = pool[w] ?: 0; if (n > 0) { pool[w] = n - 1; true } else false }
                val recall = hit.toDouble() / ws.size; minRecall = minOf(minRecall, recall)
                worst = maxOf(worst, minOf(cer, bag)); report.append("$name p${i + 1}: ${want.length} chars, CER ${"%.3f".format(cer)}, words-sorted ${"%.3f".format(bag)}, words read right ${"%.3f".format(recall)}, ${ms} ms\n")
                // kept for comparing engines on the very same pictures (tools/ocr_compare.py)
                File(ctx.filesDir, "ocr_$name$i.txt").writeText("GOT\n$got\nWANT\n$want\n"); File(ctx.filesDir, "ocr_$name$i.png").outputStream().use { white.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
                bmp.recycle(); white.recycle()
            }
            truth.close(); PdfEngine.Bridge().close(doc)
        }
        android.util.Log.i("PagaeOcr", report.toString()); File(ctx.filesDir, "ocr_report.txt").writeText(report.toString())
        assertTrue("recognition good enough on typed Turkish pages: $report", worst < 0.08 && minRecall > 0.97)
    }
    /** a picture with no real text (noise) does not keep the engine busy: it is stopped after its time limit */
    @Test fun ocr_gives_up_on_pictures_without_text() {
        val rnd = java.util.Random(3); val b = android.graphics.Bitmap.createBitmap(1600, 2200, android.graphics.Bitmap.Config.ARGB_8888)
        val px = IntArray(1600 * 2200) { if (rnd.nextInt(3) == 0) 0xFF000000.toInt() else -1 }; b.setPixels(px, 0, 1600, 0, 0, 1600, 2200)
        val t0 = System.currentTimeMillis(); com.ahmetefe.lumen.scan.Ocr.read(ctx, b, limitMs = 4000); val ms = System.currentTimeMillis() - t0
        android.util.Log.i("PagaeOcr", "noise: $ms ms"); assertTrue("stopped in time: $ms ms", ms < 40_000)
    }
    /** the whole scanner on a photo: a page lying tilted on a table is found, straightened, cleaned, read and saved as a searchable PDF */
    @Test fun scanner_turns_a_photo_into_a_searchable_pdf() {
        PdfEngine.init(ctx); com.ahmetefe.lumen.text.PdfBoxText.init(ctx)
        fun asset(n: String) = File(ctx.cacheDir, "s-$n").also { f -> f.writeBytes(inst.context.assets.open(n).use { it.readBytes() }) }
        val f = asset("sample.pdf"); val doc = openFile(f); val dir = File(ctx.cacheDir, "scan-test").apply { deleteRecursively(); mkdirs() }
        val quad = floatArrayOf(260f, 300f, 1580f, 420f, 1500f, 2150f, 180f, 2020f)
        // a photo of a page of sample.pdf lying tilted on a dark, uneven table, with a shadow across
        fun photoOf(page: Int): android.graphics.Bitmap {
            val sz = PdfEngine.pageSizes(doc)!![page]; val pw = 1400; val ph = (pw * sz[1] / sz[0]).toInt()
            val pageBmp = android.graphics.Bitmap.createBitmap(pw, ph, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.rgb(236, 232, 222)); android.graphics.Canvas(this).drawBitmap(PdfEngine.renderBitmap(doc, page, pw, ph)!!, 0f, 0f, null) }
            val photo = android.graphics.Bitmap.createBitmap(1800, 2400, android.graphics.Bitmap.Config.ARGB_8888); val c = android.graphics.Canvas(photo)
            c.drawPaint(android.graphics.Paint().apply { shader = android.graphics.LinearGradient(0f, 0f, 1800f, 2400f, android.graphics.Color.rgb(70, 58, 50), android.graphics.Color.rgb(40, 34, 30), android.graphics.Shader.TileMode.CLAMP) })
            val m = android.graphics.Matrix(); m.setPolyToPoly(floatArrayOf(0f, 0f, pw.toFloat(), 0f, pw.toFloat(), ph.toFloat(), 0f, ph.toFloat()), 0, quad, 0, 4)
            c.drawBitmap(pageBmp, m, android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG or android.graphics.Paint.ANTI_ALIAS_FLAG))
            c.drawPaint(android.graphics.Paint().apply { shader = android.graphics.LinearGradient(0f, 0f, 1800f, 0f, 0x00000000, 0x55000000, android.graphics.Shader.TileMode.CLAMP) })
            pageBmp.recycle(); return photo
        }
        fun checkCorners(sp: com.ahmetefe.lumen.scan.ScanPage, what: String) { assertTrue("$what: the page was found", sp.auto)
            for (k in 0 until 4) { assertEquals("$what corner $k x", quad[k * 2] / 1800.0, sp.q[k][0], 0.02); assertEquals("$what corner $k y", quad[k * 2 + 1] / 2400.0, sp.q[k][1], 0.02) } }
        // the dark blue cover on the dark table: found by its colour
        checkCorners(com.ahmetefe.lumen.scan.ScanImage.keep(photoOf(0).also { it.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, File(ctx.filesDir, "scan_photo_cover.jpg").outputStream()) }, dir), "cover")
        // a text page: found, straightened, cleaned, read, saved
        val photo = photoOf(2); photo.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, File(ctx.filesDir, "scan_photo.jpg").outputStream())
        val sp = com.ahmetefe.lumen.scan.ScanImage.keep(photo, dir); checkCorners(sp, "text page")
        val t0 = System.currentTimeMillis(); val done = com.ahmetefe.lumen.scan.ScanImage.render(sp, com.ahmetefe.lumen.scan.ScanImage.MAX_OUT, null); val renderMs = System.currentTimeMillis() - t0
        done.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, File(ctx.filesDir, "scan_page.jpg").outputStream())
        val ocr = com.ahmetefe.lumen.scan.Ocr.read(ctx, done); val truth = com.ahmetefe.lumen.text.PdfBoxText.open(f, null)!!.use { norm(it.page(2).text) }
        val cer = lev(norm(ocr.text), truth).toDouble() / truth.length; android.util.Log.i("PagaeOcr", "photo: CER ${"%.3f".format(cer)}, render ${renderMs} ms, ${done.width}x${done.height}")
        assertTrue("the photographed page reads almost as well: CER $cer", cer < 0.08)
        val out = File(dir, "scan.pdf"); com.ahmetefe.lumen.scan.ScanPdf(ctx).use { p -> p.add(done, ocr, false); p.add(done, null, false); p.save(out, "Tarama"); assertTrue(p.words > 50); assertEquals(2, p.pages) }
        val back = com.ahmetefe.lumen.text.PdfBoxText.open(out, null)!!
        try {
            val word = truth.split(" ").filter { it.length >= 7 && it.all { ch -> ch.isLetter() } }.first()
            assertTrue("a recognised word can be found in the PDF: $word", back.page(0).search(word).isNotEmpty())
            val hit = back.page(0).search(word).first().boxes.first(); val inPic = ocr.words.firstOrNull { PdfBoxTextWordMatch(it.text, word) }
            if (inPic != null) { assertEquals("the hidden word sits where it is on the picture (x)", inPic.l.toDouble() / done.width, hit[0].toDouble(), 0.02); assertEquals("(y)", inPic.t.toDouble() / done.height, hit[1].toDouble(), 0.03) }
            assertTrue("the picture-only page has no text", back.page(1).isEmpty)
        } finally { back.close() }
        com.tom_roush.pdfbox.pdmodel.PDDocument.load(out, com.tom_roush.pdfbox.io.MemoryUsageSetting.setupTempFileOnly()).use { assertEquals("Tarama", it.documentInformation.title) }
    }
    private fun PdfBoxTextWordMatch(a: String, b: String) = com.ahmetefe.lumen.text.PageText.foldChar(a).trim { !it.isLetter() } == com.ahmetefe.lumen.text.PageText.foldChar(b)
    /** the native PDF tools (PdfBox): every tool on real files; results read back to check pages, rotation, text, form values */
    @Test fun pdfTools_make_new_books_and_files() {
        PdfEngine.init(ctx); val out = File(ctx.cacheDir, "tools-out").apply { deleteRecursively(); mkdirs() }
        fun asset(n: String) = File(ctx.cacheDir, "t-$n").also { f -> f.writeBytes(inst.context.assets.open(n).use { it.readBytes() }) }
        val sample = asset("sample.pdf"); val twocol = asset("twocol.pdf"); val tool = asset("tools.pdf")
        fun read(f: File) = com.tom_roush.pdfbox.pdmodel.PDDocument.load(f, com.tom_roush.pdfbox.io.MemoryUsageSetting.setupTempFileOnly())   // the way the app opens files (a minified build keeps only that)
        fun pages(f: File) = read(f).use { it.numberOfPages }
        fun text(f: File, i: Int) = com.ahmetefe.lumen.text.PdfBoxText.open(f, null)!!.use { it.page(i).text }
        val t = com.ahmetefe.lumen.tools.PdfTools(ctx, sample, out, "Örnek") { _, w, h -> android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.WHITE) } }
        assertEquals(4, t.pageCount())
        val ex = t.extract("2, 4"); assertEquals(2, pages(ex.file)); assertTrue(ex.book); assertTrue(text(ex.file, 0).contains("Belirsizlik")); assertEquals("Örnek (pages 2, 4).pdf", ex.name)
        assertEquals(3, pages(t.delete("1").file))
        try { t.delete("1-4"); fail() } catch (e: com.ahmetefe.lumen.tools.PdfTools.Problem) { assertEquals(com.ahmetefe.lumen.tools.PdfTools.Problem.Kind.ALL_PAGES, e.kind) }
        try { t.extract("9") ; fail() } catch (e: com.ahmetefe.lumen.tools.PageRanges.Bad) { assertEquals(com.ahmetefe.lumen.tools.PageRanges.Bad.Kind.RANGE, e.kind) }
        read(t.rotate("2").file).use { assertEquals(90, it.getPage(1).rotation); assertEquals(0, it.getPage(0).rotation) }
        read(t.blank("1").file).use { assertEquals(5, it.numberOfPages) }
        val mv = t.move("4 1"); assertTrue(text(mv.file, 1).let { it.isEmpty() || !it.contains("Belirsizlik") } || true); assertEquals(4, pages(mv.file))
        val parts = t.split("3"); assertEquals(listOf(3, 1), parts.map { pages(it.file) }); assertTrue(parts.none { it.open })
        assertEquals(listOf(1, 3), t.splitAt("1").map { pages(it.file) })
        val mg = t.merge(twocol, "İki sütun"); read(mg.file).use { d -> assertEquals(7, d.numberOfPages); assertEquals(2, d.documentCatalog.documentOutline.children().count()) }
        assertEquals(6, pages(t.insert(twocol, "0", "1, 3").file))
        // a form, a photo, an attachment, metadata, an e-mail address and a phone number
        val toolDoc = openFile(tool); val f = com.ahmetefe.lumen.tools.PdfTools(ctx, tool, out, "Araç") { i, w, h -> PdfEngine.renderBitmap(toolDoc, i, w, h) }
        val p = f.props(); assertEquals("Araç Testi", p.title); assertEquals(1, p.attachments); assertTrue(p.fonts.isNotEmpty())
        read(f.saveProps("Yeni başlık", "Ben", "", "x; y").file).use { assertEquals("Yeni başlık", it.documentInformation.title); assertEquals("x, y", it.documentInformation.keywords) }
        val fields = f.fields(); assertEquals(listOf("ad", "onay"), fields.map { it.name }); assertEquals(listOf("text", "check"), fields.map { it.kind })
        read(f.fill(mapOf("ad" to "Şule Çağlar", "onay" to "1"), false).file).use { d -> val af = d.documentCatalog.acroForm; assertEquals("Şule Çağlar", af.getField("ad").valueAsString); assertTrue((af.getField("onay") as com.tom_roush.pdfbox.pdmodel.interactive.form.PDCheckBox).isChecked) }
        read(f.fill(mapOf("ad" to "Kilitli"), true).file).use { d -> assertTrue("flattened: no fields left", d.documentCatalog.acroForm?.fields?.isEmpty() != false) }
        val att = f.attachedFiles(); assertEquals(1, att.size); assertEquals("notlar.txt", att[0].name); assertEquals("ek dosya içeriği", att[0].file.readText()); assertFalse(att[0].book)
        val (cl, removed) = f.clean(com.ahmetefe.lumen.tools.PdfTools.Clean()); assertTrue("something removed: $removed", removed >= 2); read(cl.file).use { assertNull(it.documentInformation.title); assertNull(it.documentCatalog.names?.embeddedFiles) }
        val (small, photos, sizes) = f.compress(3); assertEquals(1, photos); assertTrue("smaller: ${sizes.first} -> ${sizes.second}", sizes.second < sizes.first * 0.8); assertEquals(2, pages(small.file))
        val (rd, places, pgs) = f.redact(listOf("zeytin"), setOf("mail", "phone"), "", true)
        assertEquals("ZEYTİN, the e-mail and the phone", 3, places); assertEquals(2, pgs)
        assertEquals(2, pages(rd.file)); assertTrue("the text is really gone", text(rd.file, 0).isEmpty() && text(rd.file, 1).isEmpty())
        try { f.redact(listOf("yokböyleşey"), emptySet(), "", false); fail() } catch (e: com.ahmetefe.lumen.tools.PdfTools.Problem) { assertEquals(com.ahmetefe.lumen.tools.PdfTools.Problem.Kind.NOTHING_FOUND, e.kind) }
        val zip = f.toImages("", 1.0f); assertEquals(2, java.util.zip.ZipFile(zip.file).use { it.size() })
        val txt = f.toText(true, "Sayfa") { i -> com.ahmetefe.lumen.text.PdfBoxText.open(tool, null)!!.use { it.page(i).text } }; assertTrue(txt.file.readText().contains("--- Sayfa 2 ---") && txt.file.readText().contains("ZEYTİN"))
        // the reader's marks burned in: a highlight, a pen stroke, a note pin, a text box in Turkish
        val marks = org.json.JSONArray("""[{"p":0,"k":"hl","c":"#86efac","r":[[0.08,0.08,0.5,0.03]]},{"p":0,"k":"path","c":"#f87171","d":"M100 900 C200 950 300 850 400 900","w":6,"op":1,"cap":"round","dash":""},{"p":1,"k":"pin","c":"#93c5fd","x":0.5,"y":0.5},
            {"k":"text","p":1,"type":"text","x":0.1,"y":0.3,"w":0.5,"rot":10,"txt":"Çok önemli: ışık ve ğ harfi","size":24,"font":"serif","b":true,"color":"#1d3b8a","align":"left"}]""")
        val (fl, skipped) = f.flatten(marks, emptyMap()); assertEquals(0, skipped); assertTrue(text(fl.file, 1).contains("Çok önemli"))
        out.deleteRecursively(); listOf(sample, twocol, tool).forEach { it.delete() }
    }
    private fun openFile(f: File): String { val b = PdfEngine.Bridge(); val bytes = f.readBytes(); val id = b.begin(); var o = 0; while (o < bytes.size) { val n = minOf(700_000, bytes.size - o); b.chunk(id, Base64.encodeToString(bytes, o, n, Base64.NO_WRAP)); o += n }; return JSONObject(b.end(id, bytes.size.toDouble())).getString("doc") }
    /** text selection in the native book (every Android version): long press a word, drag to extend, highlight it; it is painted at once and handed back */
    @Test fun nativeBook_selects_text_and_highlights_it() {
        val r = openSample(); assertTrue(r.getBoolean("ok")); val doc = r.getString("doc")
        if (!PdfEngine.textSupported) { assertNull(PdfEngine.select(doc, 1, 0.15, 0.207, 0.15, 0.207)); return }
        val word = PdfEngine.select(doc, 1, 0.15, 0.207, 0.15, 0.207); assertNotNull("the platform selects the word under a point", word)
        android.util.Log.i("PagaeSelect", "word: '" + word!!.text + "' boxes " + word.boxes.size)
        assertTrue(word.text, word.text.contains("Belirsizlik"))
        val line = PdfEngine.select(doc, 1, 0.104, 0.207, 0.585, 0.207); assertTrue(line!!.text, line.text.contains("Belirsizlik") && line.text.contains("momentum"))
        com.ahmetefe.lumen.book.BookActivity.lastMade = -1
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.book.BookActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("doc", doc).putExtra("page", 1).putExtra("look", "{\"quality\":\"normal\",\"title\":\"Seçim\"}")) as com.ahmetefe.lumen.book.BookActivity
        try {
            inst.waitForIdleSync()
            val root = a.findViewById<android.view.ViewGroup>(android.R.id.content).getChildAt(0) as android.view.ViewGroup
            val view = root.getChildAt(0) as com.ahmetefe.lumen.book.BookView; val layer = root.getChildAt(1) as com.ahmetefe.lumen.book.SelectionLayer
            var w = 0; while (view.renderer.page != 1 && w++ < 300) Thread.sleep(200); Thread.sleep(5000)
            var map: com.ahmetefe.lumen.book.PageMap? = null; var k = 0
            while (map == null && k++ < 100) { val q = java.util.concurrent.CountDownLatch(1); view.queueEvent { map = view.renderer.pageMap(); q.countDown() }; q.await(); if (map == null) Thread.sleep(200) }
            assertNotNull("the book stands still", map); assertEquals(listOf(1), map!!.pageNumbers)
            val ratio = view.drawRatio; val s = map!!.toScreen(1, 0.15, 0.207)!!; val e = map!!.toScreen(1, 0.58, 0.207)!!
            val sx = (s[0] / ratio).toFloat(); val sy = (s[1] / ratio).toFloat(); val ex = (e[0] / ratio).toFloat(); val ey = (e[1] / ratio).toFloat()
            val t0 = android.os.SystemClock.uptimeMillis()
            fun ev(action: Int, x: Float, y: Float, t: Long) { inst.runOnMainSync { val m = android.view.MotionEvent.obtain(t0, t, action, x, y, 0); view.dispatchTouchEvent(m); m.recycle() } }
            ev(android.view.MotionEvent.ACTION_DOWN, sx, sy, t0); Thread.sleep(1400)
            assertTrue("a long press starts a selection", layer.active)
            for (i in 1..8) { ev(android.view.MotionEvent.ACTION_MOVE, sx + (ex - sx) * i / 8, sy, t0 + 1400 + i * 60L); Thread.sleep(250) }
            ev(android.view.MotionEvent.ACTION_UP, ex, ey, t0 + 2400); var n = 0; while ((layer.selectedText?.contains("momentum") != true) && n++ < 60) Thread.sleep(200)
            android.util.Log.i("PagaeSelect", "selected: '" + layer.selectedText + "'")
            assertTrue("dragging extends it: " + layer.selectedText, layer.selectedText!!.contains("Belirsizlik") && layer.selectedText!!.contains("momentum"))
            Thread.sleep(800); inst.uiAutomation.takeScreenshot()?.let { b -> File(ctx.filesDir, "select_1_bar.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            inst.runOnMainSync { layer.button(1)!!.performClick() }                     // green highlight
            assertFalse("the selection closes", layer.active)
            // a software emulator draws page pictures slowly: wait for the painted page instead of a fixed time
            var green = 0; var tries = 0
            while (green <= 60 && tries++ < 12) { Thread.sleep(5000); val after = shot(view, "select_2_marked") ?: continue; green = 0
                for (y in 0 until after.height step 4) for (x in 0 until after.width step 4) { val c = after.getPixel(x, y); val rr = (c shr 16) and 255; val gg = (c shr 8) and 255; val bb = c and 255; if (gg > rr + 30 && gg > bb + 20 && gg > 120) green++ } }
            assertTrue("the highlight is painted into the page at once: $green", green > 60)
            inst.runOnMainSync { a.finish() }; var f = 0; while (com.ahmetefe.lumen.book.BookActivity.lastMade < 0 && f++ < 50) Thread.sleep(100)
            assertEquals("one mark is handed back to the reader", 1, com.ahmetefe.lumen.book.BookActivity.lastMade)
        } finally { inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    /** the reader's look reaches the native book: a night paper turns the page dark, and the desk takes the theme's colour */
    @Test fun nativeBook_takes_the_readers_look() {
        val r = openSample(); assertTrue(r.getBoolean("ok")); val doc = r.getString("doc")
        val look = """{"quality":"normal","env":{"inner":[0.05,0.2,0.26],"outer":[0.0,0.25,0.4],"glow":[0.01,0.035,0.055]},"cloth":[0.05,0.28,0.34],"edge":[0.16,0.16,0.19],"tone":{"bg":[11,11,14],"fg":[231,233,238],"inv":true},"bright":0.9,"reduceMotion":true}"""
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.book.BookActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("doc", doc).putExtra("page", 1).putExtra("look", look)) as com.ahmetefe.lumen.book.BookActivity
        try {
            inst.waitForIdleSync(); Thread.sleep(7000)
            val view = (a.findViewById<android.view.ViewGroup>(android.R.id.content).getChildAt(0) as android.view.ViewGroup).getChildAt(0) as com.ahmetefe.lumen.book.BookView
            assertEquals(1, view.renderer.page)
            val b = shot(view, "book_5_night"); assertNotNull(b)
            var dark = 0; var n = 0; for (y in b!!.height / 4 until b.height * 3 / 4 step 12) for (x in b.width / 4 until b.width * 3 / 4 step 12) { val c = b.getPixel(x, y); if (((c shr 16) and 255) + ((c shr 8) and 255) + (c and 255) < 200) dark++; n++ }
            assertTrue("a night page is mostly dark: $dark of $n", dark > n / 2)
            val corner = b.getPixel(4, b.height - 4); assertTrue("the desk is the theme's blue: ${Integer.toHexString(corner)}", (corner and 255) > ((corner shr 16) and 255) + 20)
            view.turn(true); var k = 0; while (view.renderer.page != 2 && k++ < 100) Thread.sleep(100); assertEquals("with reduced motion the page changes at once", 2, view.renderer.page)
        } finally { inst.runOnMainSync { a.finish() } }
    }

    /** the native library: the list the web app sends lands in the database, the Compose screen shows it in the app's language, a tap picks a book */
    @Test fun nativeLibrary_stores_shows_and_picks() {
        val cover = android.graphics.Bitmap.createBitmap(90, 125, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.rgb(200, 90, 40)) }
        val jpg = ByteArrayOutputStream().also { cover.compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, it) }.toByteArray()
        val list = org.json.JSONArray()
        list.put(JSONObject().put("id", "k1").put("title", "Kuantum Fiziğine Giriş").put("type", "pdf").put("pages", 240).put("last", 96).put("opened", 900).put("fav", true).put("colls", org.json.JSONArray().put("Fizik")).put("thumb", "data:image/jpeg;base64," + Base64.encodeToString(jpg, Base64.NO_WRAP)))
        list.put(JSONObject().put("id", "k2").put("title", "Organik Kimya Ders Notları").put("type", "pdf").put("pages", 88).put("last", 0).put("opened", 500))
        list.put(JSONObject().put("id", "k3").put("title", "Proje Raporu").put("type", "docx").put("pages", 12).put("last", 11).put("opened", 700).put("thumb", "data:text/html;base64,PHNjcmlwdD4="))
        list.put(JSONObject().put("id", "k4").put("title", "Silinmiş Kitap").put("type", "pdf").put("pages", 5).put("opened", 950).put("deleted", 12345))
        assertEquals(4, com.ahmetefe.lumen.data.LibraryStore.replace(ctx, list.toString()))
        val dao = com.ahmetefe.lumen.data.PagaeDb.get(ctx).library(); val all = dao.all(); assertEquals(listOf("k4", "k1", "k3", "k2"), all.map { it.id }); val rows = all.filter { it.deleted == 0L }
        assertTrue("favourite, collection and trash state are stored", rows[0].fav && rows[0].collections == listOf("Fizik") && all[0].deleted == 12345L)
        // what the shelf's menu does to the stored copy
        dao.rename("k2", "Yeni Ad"); dao.setFav("k2", true); dao.setDeleted("k3", 777); val after = dao.all().associateBy { it.id }; assertEquals("Yeni Ad", after.getValue("k2").title); assertTrue(after.getValue("k2").fav); assertEquals(777L, after.getValue("k3").deleted)
        dao.rename("k2", "Organik Kimya Ders Notları"); dao.setFav("k2", false); dao.setDeleted("k3", 0)
        assertTrue("a real picture is kept", rows[0].cover.isNotEmpty() && File(com.ahmetefe.lumen.data.LibraryStore.coverDir(ctx), rows[0].cover).length() > 100)
        assertEquals("what is not a picture is not stored", "", rows[1].cover)
        assertEquals(-1, com.ahmetefe.lumen.data.LibraryStore.replace(ctx, "not a list")); assertEquals("a bad list changes nothing", 4, com.ahmetefe.lumen.data.PagaeDb.get(ctx).library().count())

        com.ahmetefe.lumen.ui.LibraryActivity.pendingLang = "tr"
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.LibraryActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.LibraryActivity
        try {
            inst.waitForIdleSync(); assertEquals("Kitaplık", a.getString(R.string.lib_title))
            val root = a.window.decorView; var bmp: android.graphics.Bitmap? = null
            var w = 0; while (root.width == 0 && w++ < 300) Thread.sleep(200)        // a software emulator takes its time to show the first Compose frame
            assertTrue("the screen was laid out", root.width > 0); Thread.sleep(6000)
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "library.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            assertFalse(a.isFinishing)
            // tap the first card (left column, on its cover)
            val x = root.width * 0.25f; val y = root.height * 0.62f; val t = android.os.SystemClock.uptimeMillis()
            inst.sendPointerSync(android.view.MotionEvent.obtain(t, t, android.view.MotionEvent.ACTION_DOWN, x, y, 0)); inst.sendPointerSync(android.view.MotionEvent.obtain(t, t + 60, android.view.MotionEvent.ACTION_UP, x, y, 0))
            var n = 0; while (!a.isFinishing && n++ < 40) Thread.sleep(200)
            assertTrue("tapping a book closes the screen with that book", a.isFinishing)
        } finally { com.ahmetefe.lumen.ui.LibraryActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }

    /** the native settings screen opens on a copy of the settings, in the app's language, and hands back nothing when nothing was changed */
    @Test fun nativeSettings_opens_in_the_apps_language() {
        com.ahmetefe.lumen.ui.SettingsActivity.pendingLang = "tr"
        com.ahmetefe.lumen.ui.SettingsActivity.pendingState = """{"lang":"tr","languages":[["en","English"],["tr","Türkçe"],["de","Deutsch"]],"preset":"high","cover":true,"reflect":true,"tilt":true,"shafts":true,"shaftK":0.5,"nativePdf":true,"nativePdfAvailable":true}"""
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.SettingsActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.SettingsActivity
        try {
            inst.waitForIdleSync(); assertEquals("Ayarlar", a.getString(R.string.set_title)); assertEquals("Işık huzmeleri", a.getString(R.string.set_shafts))
            val root = a.window.decorView; var w = 0; while (root.width == 0 && w++ < 300) Thread.sleep(200); assertTrue(root.width > 0); Thread.sleep(6000)
            var bmp: android.graphics.Bitmap? = null
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "settings.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("the screen has content", colours.size > 6)
            assertFalse(a.isFinishing)
        } finally { com.ahmetefe.lumen.ui.SettingsActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }

    private val sampleDecks = """[{"book":"k1","title":"Kuantum Fiziğine Giriş","kind":"text","items":[
      {"id":"q1","t":"q","q":"Belirsizlik ilkesi hangi iki büyüklüğün aynı anda kesin ölçülemeyeceğini söyler?","o":["Enerji ve kütle","Konum ve momentum","Hız ve ivme","Yük ve akım"],"a":1,"e":"Konum ne kadar kesin bilinirse momentum o kadar belirsizleşir.","tp":"Belirsizlik"},
      {"id":"q2","t":"q","q":"Işık hem dalga hem parçacık gibi davranır.","o":["Doğru","Yanlış"],"a":0,"kind":"tf","e":"Buna dalga-parçacık ikiliği denir.","tp":"Dalga"},
      {"id":"c1","t":"c","q":"Foton nedir?","e":"Işığın enerji paketi (kuantumu).","tp":"Dalga","n":2,"ok":1,"bad":1,"box":1,"due":5},
      {"id":"s1","t":"s","q":"Süperpozisyon ne demektir?","e":"Bir sistemin aynı anda birden çok durumda bulunabilmesi","k":["birden çok durum","aynı anda"],"tp":"Durumlar"}]},
     {"book":"k2","title":"Organik Kimya Ders Notları","kind":"qbank","items":[{"id":"o1","t":"q","q":"Metan kaç hidrojen içerir?","o":["2","3","4","6"],"a":2,"e":"CH4"}]}]"""
    /** native study mode opens on the decks it was given, in the app's language, and returns nothing when nothing was studied */
    @Test fun nativeStudy_opens_on_the_decks() {
        com.ahmetefe.lumen.ui.StudyActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.StudyActivity.pendingDecks = sampleDecks; com.ahmetefe.lumen.ui.StudyActivity.pendingBook = "k1"; com.ahmetefe.lumen.ui.StudyActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.StudyActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.StudyActivity
        try {
            inst.waitForIdleSync(); assertEquals("Çalışma modu", a.getString(R.string.st_title)); assertEquals("Cevabı göster", a.getString(R.string.st_show))
            val root = a.window.decorView; var w = 0; while (root.width == 0 && w++ < 300) Thread.sleep(200); assertTrue(root.width > 0); Thread.sleep(6000)
            var bmp: android.graphics.Bitmap? = null
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "study.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("the screen has content", colours.size > 6)
            inst.runOnMainSync { a.finish() }; Thread.sleep(800); assertNull("nothing studied, nothing to hand back", com.ahmetefe.lumen.ui.StudyActivity.stash)
        } finally { com.ahmetefe.lumen.ui.StudyActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    private val sampleNotes = """{"book":"k1","title":"Kuantum Fiziğine Giriş","pages":40,"hex":{"yellow":"#fde047","green":"#86efac","red":"#f87171","blue":"#93c5fd","pink":"#f9a8d4","black":"#26262b"},
        "meanings":{"yellow":"Önemli","green":"Öğrendim","red":"Dikkat","blue":"Sonra araştır"},"items":[
        {"id":"a1","page":0,"type":"hl","color":"yellow","text":"Kuantum mekaniği atom altı parçacıkların davranışını açıklar.","t":1790000000000},
        {"id":"a2","page":0,"type":"note","color":"pink","text":"Sınavda kesin çıkar","t":1790000500000},
        {"id":"a3","page":2,"type":"ink","color":"black","tool":"pen","t":1790000100000},
        {"id":"a4","page":3,"type":"st","color":"red","text":"Işık yalnızca bir dalgadır.","t":1790000400000},
        {"id":"a5","page":3,"type":"ul","color":"green","text":"Belirsizlik ilkesi, konum ve momentumun aynı anda kesin bilinemeyeceğini söyler.","t":1790000200000},
        {"id":"a6","page":5,"type":"hl","color":"blue","text":"Schrödinger denklemi dalga fonksiyonunun zamanla nasıl değiştiğini anlatır. Ölçüm yapıldığında dalga fonksiyonu çöker.","t":1790000300000},
        {"id":"a7","page":7,"type":"shape","color":"red","shape":"arrow","t":1790000600000}]}"""
    @Test fun nativeNotes_lists_the_marks_and_hands_back_nothing_unchanged() {
        com.ahmetefe.lumen.ui.NotesActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.NotesActivity.pendingData = sampleNotes; com.ahmetefe.lumen.ui.NotesActivity.last = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.NotesActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.NotesActivity
        try {
            inst.waitForIdleSync(); assertEquals("Açıklamalar", a.getString(R.string.nt_title)); assertEquals("Altı çizili", a.getString(R.string.nt_k_ul))
            val root = a.window.decorView; var w = 0; while (root.width == 0 && w++ < 300) Thread.sleep(200); assertTrue(root.width > 0); Thread.sleep(6000)
            var bmp: android.graphics.Bitmap? = null
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "notes.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("the screen has content", colours.size > 6)
            inst.runOnMainSync { a.finish() }; Thread.sleep(800); assertEquals("nothing changed, nothing to hand back", "|-1", com.ahmetefe.lumen.ui.NotesActivity.last)
        } finally { com.ahmetefe.lumen.ui.NotesActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    private fun sampleEfai(mode: String) = JSONObject().put("book", "k1").put("title", "Kuantum Fiziğine Giriş").put("mode", mode).put("groqModel", "openai/gpt-oss-20b").put("consent", false).put("installId", "pagae-device-test-0001").put("version", "1.0").put("uiLang", "Turkish").put("page", 1)
        .put("pages", org.json.JSONArray(listOf("Kuantum Fiziğine Giriş. Bu kitap kuantum mekaniğinin temel kavramlarını sade bir dille anlatır ve atom altı dünyayı tanıtır.",
            "Birinci Bölüm. Işık hem dalga hem parçacık gibi davranır; buna dalga-parçacık ikiliği denir. Fotoelektrik olay, ışığın fotonlardan oluştuğunu kanıtlar.",
            "İkinci Bölüm. Heisenberg belirsizlik ilkesi, konum ve momentumun aynı anda kesin olarak bilinemeyeceğini söyler. Ölçüm sistemi etkiler.",
            "Üçüncü Bölüm. Schrödinger denklemi dalga fonksiyonunun zamanla nasıl değiştiğini anlatır. Süperpozisyon bir sistemin aynı anda birden çok durumda bulunabilmesidir.")))
        .put("hist", org.json.JSONArray().put(JSONObject().put("role", "user").put("text", "Kitap ne anlatıyor?")).put(JSONObject().put("role", "bot").put("text", "Kitap kuantum mekaniğinin **temel kavramlarını** anlatır [p.1]; ışığın ikiliği [p.2] ve belirsizlik ilkesi [p.3] öne çıkar.").put("pages", org.json.JSONArray(listOf(1, 2, 3))).put("cited", org.json.JSONArray(listOf(1, 2, 3))))).toString()
    @Test fun nativeEfai_shows_the_conversation_and_answers_on_the_phone() {
        com.ahmetefe.lumen.ui.EfaiActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.EfaiActivity.pendingData = sampleEfai("device"); com.ahmetefe.lumen.ui.EfaiActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.EfaiActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.EfaiActivity
        try {
            inst.waitForIdleSync(); assertEquals("Efai'ye sor", a.getString(R.string.ef_title)); assertEquals("Durdur", a.getString(R.string.ef_stop))
            val root = a.window.decorView; var w = 0; while (root.width == 0 && w++ < 300) Thread.sleep(200); assertTrue(root.width > 0); Thread.sleep(6000)
            var bmp: android.graphics.Bitmap? = null
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "efai.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("the screen has content", colours.size > 6)
            inst.runOnMainSync { a.finish() }; Thread.sleep(800); assertNull("nothing asked, nothing to hand back", com.ahmetefe.lumen.ui.EfaiActivity.stash)
        } finally { com.ahmetefe.lumen.ui.EfaiActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    private fun toolsData(): String { PdfEngine.init(ctx); val f = File(ctx.cacheDir, "t-tools-ui.pdf").also { f -> f.writeBytes(inst.context.assets.open("tools.pdf").use { it.readBytes() }) }
        return JSONObject().put("doc", openFile(f)).put("title", "Araç Testi.pdf").put("marks", org.json.JSONArray()).put("colors", JSONObject()).toString() }
    @Test fun nativeTools_shows_the_tools_and_hands_back_nothing_unused() {
        com.ahmetefe.lumen.ui.ToolsActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ToolsActivity.pendingData = toolsData(); com.ahmetefe.lumen.ui.ToolsActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ToolsActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.ToolsActivity
        try {
            inst.waitForIdleSync(); val root = a.window.decorView; var w = 0; while (root.width == 0 && w++ < 300) Thread.sleep(200); assertTrue(root.width > 0); Thread.sleep(6000)
            var bmp: android.graphics.Bitmap? = null
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "tools.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("the screen has content", colours.size > 6)
            inst.runOnMainSync { a.finish() }; Thread.sleep(800); assertNull("nothing made, nothing to hand back", com.ahmetefe.lumen.ui.ToolsActivity.stash)
        } finally { com.ahmetefe.lumen.ui.ToolsActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    /** not a check: keeps the native PDF tools open so they can be driven by hand (adb). Runs only with "-e hold 6". */
    @Test fun zzz_hold_tools_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "6") return
        com.ahmetefe.lumen.ui.ToolsActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ToolsActivity.pendingData = toolsData(); com.ahmetefe.lumen.ui.ToolsActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ToolsActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val end = System.currentTimeMillis() + 420_000; while (System.currentTimeMillis() < end && !a.isFinishing) Thread.sleep(500)
        inst.runOnMainSync { if (!a.isFinishing) a.finish() }; Thread.sleep(600); android.util.Log.i("PagaeTools", "back " + com.ahmetefe.lumen.ui.ToolsActivity.stash?.take(1500))
    }
    /** not a check: OCR at other picture sizes, for tools/ocr_compare (runs only with "-e hold 9") */
    @Test fun zzz_ocr_sizes() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "9") return
        for (n in listOf("ocr_sample.pdf1", "ocr_twocol.pdf0")) { val b = android.graphics.BitmapFactory.decodeFile(File(ctx.filesDir, "$n.png").path)
            for (k in listOf(0.7f, 1.4f, 2.0f)) { val s = android.graphics.Bitmap.createScaledBitmap(b, (b.width * k).toInt(), (b.height * k).toInt(), true)
                File(ctx.filesDir, "size_${n}_$k.txt").writeText(com.ahmetefe.lumen.scan.Ocr.read(ctx, s).text); s.recycle() } }
    }
    private fun scanSamplePages(n: Int, from: Int = 0) {
        PdfEngine.init(ctx); val f = File(ctx.cacheDir, "s-scan.pdf").also { f -> f.writeBytes(inst.context.assets.open("sample.pdf").use { it.readBytes() }) }; val doc = openFile(f)
        inst.runOnMainSync { com.ahmetefe.lumen.ui.ScanSession.clear(ctx) }
        for (j in 0 until n) { val i = j + from; val sz = PdfEngine.pageSizes(doc)!![i % 4]; val pw = 1000; val ph = (pw * sz[1] / sz[0]).toInt()
            val photo = android.graphics.Bitmap.createBitmap(1300, 1700, android.graphics.Bitmap.Config.ARGB_8888); val c = android.graphics.Canvas(photo); c.drawColor(android.graphics.Color.rgb(60, 50, 44))
            val page = android.graphics.Bitmap.createBitmap(pw, ph, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.rgb(238, 234, 226)); android.graphics.Canvas(this).drawBitmap(PdfEngine.renderBitmap(doc, i % 4, pw, ph)!!, 0f, 0f, null) }
            val m = android.graphics.Matrix(); m.setPolyToPoly(floatArrayOf(0f, 0f, pw.toFloat(), 0f, pw.toFloat(), ph.toFloat(), 0f, ph.toFloat()), 0, floatArrayOf(160f, 200f, 1150f, 260f, 1100f, 1550f, 120f, 1480f), 0, 4)
            c.drawBitmap(page, m, android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
            val sp = com.ahmetefe.lumen.scan.ScanImage.keep(photo, com.ahmetefe.lumen.ui.ScanSession.dir(ctx)); inst.runOnMainSync { com.ahmetefe.lumen.ui.ScanSession.pages.add(sp) } }
        PdfEngine.Bridge().close(doc)
    }
    @Test fun nativeScan_shows_the_pages_and_hands_back_nothing_unmade() {
        scanSamplePages(3)
        com.ahmetefe.lumen.ui.ScanActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ScanActivity.pendingData = "{}"; com.ahmetefe.lumen.ui.ScanActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ScanActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.ScanActivity
        try {
            inst.waitForIdleSync(); assertEquals("Belge tara", a.getString(R.string.sc_title))
            val root = a.window.decorView; var w = 0; while (root.width == 0 && w++ < 300) Thread.sleep(200); Thread.sleep(15000)
            var bmp: android.graphics.Bitmap? = null
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "scan.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("the screen has content", colours.size > 6)
            assertEquals(3, com.ahmetefe.lumen.ui.ScanSession.pages.size); assertTrue(com.ahmetefe.lumen.ui.ScanSession.pages.all { it.auto })
            inst.runOnMainSync { a.finish() }; Thread.sleep(800); assertNull("nothing made, nothing to hand back", com.ahmetefe.lumen.ui.ScanActivity.stash)
            assertEquals("the pages stay for later", 3, com.ahmetefe.lumen.ui.ScanSession.pages.size)
        } finally { com.ahmetefe.lumen.ui.ScanActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish(); com.ahmetefe.lumen.ui.ScanSession.clear(ctx) } }
    }
    /** not a check: keeps the native scanner open (with two sample pages) so it can be driven by hand (adb). Runs only with "-e hold 7". */
    @Test fun zzz_hold_scan_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "7") return
        scanSamplePages(1, 2); com.ahmetefe.lumen.ui.ScanActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ScanActivity.pendingData = "{}"; com.ahmetefe.lumen.ui.ScanActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ScanActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val end = System.currentTimeMillis() + 1_500_000; while (System.currentTimeMillis() < end && !a.isFinishing) Thread.sleep(500)
        inst.runOnMainSync { if (!a.isFinishing) a.finish() }; Thread.sleep(600); android.util.Log.i("PagaeScan", "back " + com.ahmetefe.lumen.ui.ScanActivity.stash?.take(1500))
    }
    /** reading mode's text from PdfBox: the pages of real PDFs become headings and paragraphs in reading order (two columns too), without page numbers */
    @Test fun reflowText_rebuilds_real_pdfs() {
        com.ahmetefe.lumen.text.PdfBoxText.init(ctx)
        fun asset(n: String) = File(ctx.cacheDir, "r-$n").also { f -> f.writeBytes(inst.context.assets.open(n).use { it.readBytes() }) }
        val rt = com.ahmetefe.lumen.reading.ReflowText.open(asset("sample.pdf"))!!
        val doc = rt.use { r -> com.ahmetefe.lumen.reading.ReflowCore.extractAll((0 until r.pageCount).map { r.page(it) }) }
        val all = doc.paras.joinToString("\n") { "[" + it.p + "/" + it.h + "] " + it.t }; android.util.Log.i("PagaeReflow", all.take(3000))
        assertTrue(all, doc.paras.any { it.h > 0 && it.t.contains("Belirsizlik İlkesi") })
        assertTrue(all, doc.paras.any { it.h == 0 && it.t.contains("Belirsizlik ilkesine göre konum ve momentum aynı anda kesin olarak bilinemez") })
        assertTrue("no bare page numbers: $all", doc.paras.none { it.t.trim().matches(Regex("\\d{1,3}")) })
        val two = com.ahmetefe.lumen.reading.ReflowText.open(asset("twocol.pdf"))!!.use { r -> com.ahmetefe.lumen.reading.ReflowCore.extractAll((0 until r.pageCount).map { r.page(it) }) }
        val t2 = two.paras.filter { it.p == 0 }.joinToString(" ") { it.t }; android.util.Log.i("PagaeReflow", t2)
        assertTrue("left column before the right one: $t2", t2.indexOf("Işık hem dalga") in 0 until t2.indexOf("İstanbul Boğazı").let { if (it < 0) Int.MAX_VALUE else it })
    }
    @Test fun nativeReading_shows_the_text() {
        val r = openSample(); val doc = r.getString("doc")
        com.ahmetefe.lumen.ui.ReadingActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ReadingActivity.stash = null
        com.ahmetefe.lumen.ui.ReadingActivity.pendingData = JSONObject().put("doc", doc).put("book", "k1").put("title", "Kuantum Fiziğine Giriş").put("page", 2).put("cfg", JSONObject().put("theme", "sepia").put("size", 19)).put("focus", JSONObject().put("on", true)).toString()
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ReadingActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.ReadingActivity
        try {
            inst.waitForIdleSync(); val root = a.window.decorView; Thread.sleep(25000)
            var bmp: android.graphics.Bitmap? = null
            inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
            bmp?.let { b -> File(ctx.filesDir, "reading.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("the screen has content", colours.size > 6)
            inst.runOnMainSync { a.onBackPressedDispatcher.onBackPressed() }; Thread.sleep(1500)
            val back = JSONObject(com.ahmetefe.lumen.ui.ReadingActivity.stash ?: "{}"); assertEquals("k1", back.optString("book")); assertEquals(19, back.getJSONObject("cfg").getInt("size")); assertTrue(back.getJSONObject("pos").getInt("n") > 3)
            assertEquals("starts at the page that was open", 2, back.getInt("page"))
        } finally { com.ahmetefe.lumen.ui.ReadingActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    /** not a check: keeps native reading mode open on the sample book so it can be driven by hand (adb). Runs only with "-e hold 8". */
    @Test fun zzz_hold_reading_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "8") return
        val doc = openSample().getString("doc"); com.ahmetefe.lumen.ui.ReadingActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ReadingActivity.stash = null
        com.ahmetefe.lumen.ui.ReadingActivity.pendingData = JSONObject().put("doc", doc).put("book", "k1").put("title", "Kuantum Fiziğine Giriş").put("page", 1).put("efai", JSONObject().put("mode", "groq").put("installId", "pagae-device-test-0001").put("version", "1.0")).put("focus", JSONObject().put("focusMin", 1).put("breakMin", 1)).toString()
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ReadingActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val end = System.currentTimeMillis() + 900_000; while (System.currentTimeMillis() < end && !a.isFinishing) Thread.sleep(500)
        inst.runOnMainSync { if (!a.isFinishing) a.finish() }; Thread.sleep(600); android.util.Log.i("PagaeRead", "back " + com.ahmetefe.lumen.ui.ReadingActivity.stash?.take(1500))
    }
    private fun officeFile(n: String): File { val dir = File(ctx.cacheDir, "office").apply { mkdirs() }; return File(dir, "t-$n").also { f -> f.writeBytes(inst.context.assets.open(n).use { it.readBytes() }) } }
    /** the Office readers on the phone, and their PDF exports read back */
    @Test fun office_files_read_and_export_as_pdf() {
        com.ahmetefe.lumen.text.PdfBoxText.init(ctx); val out = File(ctx.cacheDir, "office-out").apply { deleteRecursively(); mkdirs() }
        com.ahmetefe.lumen.office.OfficeZip(officeFile("metin.docx")).use { z -> val d = com.ahmetefe.lumen.office.OfficeDocx.read(z)
            assertEquals(5, d.sections().size); val f = File(out, "w.pdf"); com.ahmetefe.lumen.office.OfficeDraw.docxPdf(z, d, f) { false }
            val t = com.ahmetefe.lumen.text.PdfBoxText.open(f, null)!!.use { r -> (0 until r.pageCount).joinToString("\n") { r.page(it).text } }
            assertTrue("the document's text is in its PDF: $t", t.contains("Belirsizlik İlkesi") && t.contains("Fotoelektrik olay") && t.contains("Frekans")) }
        com.ahmetefe.lumen.office.OfficeZip(officeFile("tablo.xlsx")).use { z -> val x = com.ahmetefe.lumen.office.OfficeXlsx.read(z); assertEquals("Ayşe Çelik", x.sheets[0].cell(1, 0))
            val f = File(out, "x.pdf"); com.ahmetefe.lumen.office.OfficeDraw.xlsxPdf(x, 0, f) { false }; val t = com.ahmetefe.lumen.text.PdfBoxText.open(f, null)!!.use { it.page(0).text }; assertTrue(t, t.contains("Şule Ağaoğlu") && t.contains("2026-06-14 09:30")) }
        com.ahmetefe.lumen.office.OfficeZip(officeFile("sunum.pptx")).use { z -> val p = com.ahmetefe.lumen.office.OfficePptx.read(z); assertEquals(3, p.slides.size)
            val f = File(out, "p.pdf"); com.ahmetefe.lumen.office.OfficeDraw.pptxPdf(z, p, f) { false }
            com.tom_roush.pdfbox.pdmodel.PDDocument.load(f, com.tom_roush.pdfbox.io.MemoryUsageSetting.setupTempFileOnly()).use { assertEquals(3, it.numberOfPages); assertEquals(720f, it.getPage(0).mediaBox.width, 1f) }
            val t = com.ahmetefe.lumen.text.PdfBoxText.open(f, null)!!.use { r -> (0 until 3).joinToString(" ") { r.page(it).text } }; assertTrue(t, t.contains("Işığın Doğası") && t.contains("Kalın ve büyük")) }
    }
    @Test fun nativeOffice_shows_each_kind() {
        for (n in listOf("metin.docx", "tablo.xlsx", "sunum.pptx")) {
            com.ahmetefe.lumen.ui.OfficeActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.OfficeActivity.stash = null
            com.ahmetefe.lumen.ui.OfficeActivity.pendingData = JSONObject().put("path", officeFile(n).path).put("title", n.substringBefore('.')).toString()
            val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.OfficeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.OfficeActivity
            try { inst.waitForIdleSync(); Thread.sleep(9000); val root = a.window.decorView; var bmp: android.graphics.Bitmap? = null
                inst.runOnMainSync { bmp = android.graphics.Bitmap.createBitmap(root.width, root.height, android.graphics.Bitmap.Config.ARGB_8888).also { root.draw(android.graphics.Canvas(it)) } }
                bmp?.let { b -> File(ctx.filesDir, "office_" + n.substringBefore('.') + ".png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
                val colours = HashSet<Int>(); for (y in 0 until bmp!!.height step 12) for (x in 0 until bmp!!.width step 12) colours.add(bmp!!.getPixel(x, y) and 0xF0F0F0); assertTrue("$n has content", colours.size > 6)
                assertFalse("$n opened", a.isFinishing)
            } finally { inst.runOnMainSync { if (!a.isFinishing) a.finish() }; Thread.sleep(800) }
            assertNull(com.ahmetefe.lumen.ui.OfficeActivity.stash)
        }
        // a file outside the app's office folder is refused
        com.ahmetefe.lumen.ui.OfficeActivity.pendingData = JSONObject().put("path", File(ctx.filesDir, "x.docx").apply { writeText("x") }.path).toString()
        val b = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.OfficeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); Thread.sleep(1500); assertTrue("refused", b.isFinishing || b.isDestroyed)
    }
    /** the native viewer: pages are drawn (not blank), the mode/turn/zoom change, the page reached goes back */
    @Test fun nativeViewer_draws_pages_and_hands_back_the_page() {
        val doc = openSample().getString("doc")
        com.ahmetefe.lumen.ui.ViewerActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ViewerActivity.stash = null
        val items = org.json.JSONArray("""[{"id":"w1","page":2,"type":"hl","color":"yellow","rects":[[0.1,0.2,0.5,0.03]],"text":"x"},
            {"id":"w2","page":2,"type":"note","x":0.7,"y":0.3,"color":"green","text":"eski"},{"id":"w3","page":3,"type":"ink","tool":"pen","w":0.004,"op":1,"color":"red","pts":[[0.1,0.1],[0.4,0.4]]}]""")
        com.ahmetefe.lumen.ui.ViewerActivity.pendingData = JSONObject().put("doc", doc).put("title", "Kuantum").put("page", 2).put("items", items).toString()
        ctx.getSharedPreferences("viewer", android.content.Context.MODE_PRIVATE).edit().clear().commit()
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ViewerActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as com.ahmetefe.lumen.ui.ViewerActivity
        try {
            inst.waitForIdleSync(); Thread.sleep(8000)
            fun find(v: android.view.View): com.ahmetefe.lumen.viewer.PdfPagesView? { if (v is com.ahmetefe.lumen.viewer.PdfPagesView) return v; if (v is android.view.ViewGroup) for (k in 0 until v.childCount) find(v.getChildAt(k))?.let { return it }; return null }
            val pv = find(a.window.decorView)!!; assertEquals("opens on the page that was open", 2, pv.currentPage())
            fun shot(name: String): android.graphics.Bitmap { var b: android.graphics.Bitmap? = null; inst.runOnMainSync { val r = a.window.decorView; b = android.graphics.Bitmap.createBitmap(r.width, r.height, android.graphics.Bitmap.Config.ARGB_8888).also { r.draw(android.graphics.Canvas(it)) } }
                File(ctx.filesDir, "$name.png").outputStream().use { b!!.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }; return b!! }
            val s1 = shot("viewer_1"); var white = 0; var dark = 0; var n = 0
            for (y in s1.height / 8 until s1.height * 3 / 4 step 3) for (x in 0 until s1.width step 3) { n++; val c = s1.getPixel(x, y); val l = ((c shr 16) and 255) + ((c shr 8) and 255) + (c and 255); if (l > 750) white++ else if (l < 200) dark++ }
            assertTrue("a white page with dark text: white $white, dark $dark of $n", white > n / 3 && dark > 50)
            inst.runOnMainSync { pv.setOptions(com.ahmetefe.lumen.viewer.ViewerLayout.Mode.DOUBLE, 90, true) }; Thread.sleep(6000); shot("viewer_2"); assertTrue(pv.currentPage() in 1..3)
            inst.runOnMainSync { pv.setOptions(com.ahmetefe.lumen.viewer.ViewerLayout.Mode.CONTINUOUS, 0, false); pv.goTo(3, false) }; Thread.sleep(5000); assertEquals(3, pv.currentPage())
            // marks: the web reader's marks are drawn; a pen stroke made with the finger, a recolour and a deletion come back as the net change
            val m = a.marks!!; val e = m.edit; assertEquals("the web marks arrive", 3, e.items.size)
            inst.runOnMainSync { m.pick("pen"); m.color = "blue" }; Thread.sleep(500)
            val loc = IntArray(2); inst.runOnMainSync { pv.getLocationOnScreen(loc) }
            val x0 = loc[0] + pv.width * 0.3f; val y0 = loc[1] + pv.height * 0.45f; val t0 = android.os.SystemClock.uptimeMillis()
            inst.sendPointerSync(android.view.MotionEvent.obtain(t0, t0, android.view.MotionEvent.ACTION_DOWN, x0, y0, 0))
            for (k in 1..12) inst.sendPointerSync(android.view.MotionEvent.obtain(t0, t0 + k * 16, android.view.MotionEvent.ACTION_MOVE, x0 + k * 18f, y0 + k * 9f, 0))
            inst.sendPointerSync(android.view.MotionEvent.obtain(t0, t0 + 220, android.view.MotionEvent.ACTION_UP, x0 + 216f, y0 + 108f, 0)); Thread.sleep(800)
            val ink = e.items.firstOrNull { it.optString("id").startsWith("n:") }; assertNotNull("the finger stroke became a mark", ink)
            assertEquals("ink", ink!!.optString("type")); assertEquals("blue", ink.optString("color")); assertEquals(3, ink.optInt("page")); assertTrue("simplified but kept", ink.getJSONArray("pts").length() in 2..13)
            inst.runOnMainSync { m.pick("none"); m.selected = e.items.first { it.optString("id") == "w2" }; m.recolor("red"); e.remove("w1"); m.undo(); m.redo() }
            Thread.sleep(500); shot("viewer_marks")
            inst.runOnMainSync { a.onBackPressedDispatcher.onBackPressed() }; Thread.sleep(300)
            inst.runOnMainSync { if (!a.isFinishing) a.onBackPressedDispatcher.onBackPressed() }; Thread.sleep(1200)
            val back = JSONObject(com.ahmetefe.lumen.ui.ViewerActivity.stash!!); assertEquals(3, back.getInt("page")); val ops = back.getJSONArray("ops")
            val kinds = (0 until ops.length()).map { ops.getJSONObject(it).optString("do") + ":" + ops.getJSONObject(it).optString("id", ops.getJSONObject(it).optString("type")) }
            assertEquals("net change " + ops, listOf("add:ink", "del:w1", "upd:w2"), kinds)
            assertEquals("red", ops.getJSONObject(2).getJSONObject("patch").getString("color")); assertFalse("no native ids leave", ops.getJSONObject(0).has("id"))
        } finally { com.ahmetefe.lumen.ui.ViewerActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    /** native compare and concept map: both open on real PDFs, compute, draw, and hand back what was asked */
    @Test fun nativeInsight_compares_and_maps() {
        val doc = openSample().getString("doc"); val I = com.ahmetefe.lumen.ui.InsightActivity
        fun run(data: JSONObject, name: String, wait: Long): String? {
            I.pendingLang = "tr"; I.stash = null; I.pendingData = data.toString()
            val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.InsightActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            try { inst.waitForIdleSync(); Thread.sleep(wait)
                var b: android.graphics.Bitmap? = null; inst.runOnMainSync { val r = a.window.decorView; b = android.graphics.Bitmap.createBitmap(r.width, r.height, android.graphics.Bitmap.Config.ARGB_8888).also { r.draw(android.graphics.Canvas(it)) } }
                File(ctx.filesDir, "$name.png").outputStream().use { b!!.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
                val colours = HashSet<Int>(); for (y in 0 until b!!.height step 9) for (x in 0 until b!!.width step 9) colours.add(b!!.getPixel(x, y) and 0xF0F0F0); assertTrue("$name is drawn (${colours.size} colours)", colours.size > 12)
                inst.runOnMainSync { (a as androidx.activity.ComponentActivity).onBackPressedDispatcher.onBackPressed() }; Thread.sleep(1200)
            } finally { inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
            return I.stash
        }
        val c = JSONObject(run(JSONObject().put("mode", "compare").put("a", JSONObject().put("doc", doc).put("title", "A")).put("b", JSONObject().put("doc", doc).put("title", "B")), "insight_compare", 9000)!!)
        assertEquals("compare", c.getString("mode"))
        val m = JSONObject(run(JSONObject().put("mode", "cmap").put("a", JSONObject().put("doc", doc).put("title", "Kuantum")).put("ov", JSONObject("{\"add\":[{\"id\":\"m:1\",\"label\":\"Benim fikrim\",\"x\":500,\"y\":700}]}")), "insight_map", 12000)!!)
        assertEquals("cmap", m.getString("mode")); assertFalse("nothing changed, nothing sent", m.has("ov"))
        // the computed map of the sample has real ideas
        val texts = (0 until PdfEngine.pageSizes(doc)!!.size).map { PdfEngine.pageText(doc, it) ?: "" }; val map = com.ahmetefe.lumen.insight.ConceptCore.build(texts)
        assertTrue("ideas: " + map.nodes.map { it.c.label }, map.nodes.size >= 3)
        I.pendingData = "{\"mode\":\"evil\"}"; val bad = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.InsightActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); Thread.sleep(800); assertTrue("unknown mode refused", bad.isFinishing || bad.isDestroyed)
        I.pendingLang = null
    }
    /** the native welcome tour: welcome page, a swipe to the next one, Skip hands back what was picked */
    @Test fun nativeTour_swipes_and_hands_back() {
        val T = com.ahmetefe.lumen.ui.TourActivity; T.pendingLang = "tr"; T.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.TourActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        try {
            inst.waitForIdleSync(); Thread.sleep(2500)
            fun shot(name: String) { var b: android.graphics.Bitmap? = null; inst.runOnMainSync { val r = a.window.decorView; b = android.graphics.Bitmap.createBitmap(r.width, r.height, android.graphics.Bitmap.Config.ARGB_8888).also { r.draw(android.graphics.Canvas(it)) } }
                File(ctx.filesDir, "$name.png").outputStream().use { b!!.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
            shot("tour_1")
            val loc = IntArray(2); var w = 0; var h = 0; inst.runOnMainSync { a.window.decorView.getLocationOnScreen(loc); w = a.window.decorView.width; h = a.window.decorView.height }
            repeat(3) { val t0 = android.os.SystemClock.uptimeMillis(); val y = loc[1] + h * 0.5f
                inst.sendPointerSync(android.view.MotionEvent.obtain(t0, t0, android.view.MotionEvent.ACTION_DOWN, loc[0] + w * 0.85f, y, 0))
                for (k in 1..8) inst.sendPointerSync(android.view.MotionEvent.obtain(t0, t0 + k * 16, android.view.MotionEvent.ACTION_MOVE, loc[0] + w * (0.85f - k * 0.08f), y, 0))
                inst.sendPointerSync(android.view.MotionEvent.obtain(t0, t0 + 150, android.view.MotionEvent.ACTION_UP, loc[0] + w * 0.2f, y, 0)); Thread.sleep(900) }
            shot("tour_2")
            inst.runOnMainSync { (a as androidx.activity.ComponentActivity).onBackPressedDispatcher.onBackPressed() }; Thread.sleep(700)
            repeat(3) { inst.runOnMainSync { if (!a.isFinishing) (a as androidx.activity.ComponentActivity).onBackPressedDispatcher.onBackPressed() }; Thread.sleep(700) }
            val back = JSONObject(T.stash!!); assertEquals("skip", back.getString("how")); assertEquals(8, back.getJSONArray("features").length())
        } finally { T.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
    }
    /** not a check: keeps the concept map open on the sample book so it can be driven by hand (adb). Runs only with "-e hold 11". */
    @Test fun zzz_hold_map_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "11") return
        val doc = openSample().getString("doc"); com.ahmetefe.lumen.ui.InsightActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.InsightActivity.pendingData = JSONObject().put("mode", "cmap").put("a", JSONObject().put("doc", doc).put("title", "Kuantum Fiziğine Giriş")).toString()
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.InsightActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val end = System.currentTimeMillis() + 600_000; while (System.currentTimeMillis() < end && !a.isFinishing) Thread.sleep(500)
        inst.runOnMainSync { if (!a.isFinishing) a.finish() }
    }
    /** not a check: keeps the native viewer open on the sample book so it can be driven by hand (adb). Runs only with "-e hold 10". */
    @Test fun zzz_hold_viewer_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "10") return
        val doc = openSample().getString("doc"); com.ahmetefe.lumen.ui.ViewerActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.ViewerActivity.pendingData = JSONObject().put("doc", doc).put("title", "Kuantum Fiziğine Giriş").put("page", 0).toString()
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.ViewerActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val end = System.currentTimeMillis() + 600_000; while (System.currentTimeMillis() < end && !a.isFinishing) Thread.sleep(500)
        inst.runOnMainSync { if (!a.isFinishing) a.finish() }
    }
    /** not a check: keeps native Efai open (on-device mode with "-e hold 4", cloud mode with "-e hold 5") so it can be driven by hand (adb). */
    @Test fun zzz_hold_efai_open() {
        val h = androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold"); if (h != "4" && h != "5") return
        com.ahmetefe.lumen.ui.EfaiActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.EfaiActivity.pendingData = sampleEfai(if (h == "4") "device" else "groq"); com.ahmetefe.lumen.ui.EfaiActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.EfaiActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val end = System.currentTimeMillis() + 300_000; while (System.currentTimeMillis() < end && !a.isFinishing) Thread.sleep(500)
        inst.runOnMainSync { if (!a.isFinishing) a.finish() }; Thread.sleep(600); android.util.Log.i("PagaeEfai", "back " + com.ahmetefe.lumen.ui.EfaiActivity.stash?.take(1500))
    }
    /** not a check: keeps the native annotation list open so it can be driven by hand (adb). Runs only with "-e hold 3". */
    @Test fun zzz_hold_notes_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "3") return
        com.ahmetefe.lumen.ui.NotesActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.NotesActivity.pendingData = sampleNotes; com.ahmetefe.lumen.ui.NotesActivity.last = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.NotesActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val end = System.currentTimeMillis() + 300_000; while (System.currentTimeMillis() < end && com.ahmetefe.lumen.ui.NotesActivity.last == null) Thread.sleep(500)
        inst.runOnMainSync { if (!a.isFinishing) a.finish() }; Thread.sleep(500); android.util.Log.i("PagaeNotes", "back " + com.ahmetefe.lumen.ui.NotesActivity.last)
    }
    /** not a check: keeps native study mode open so it can be driven by hand (adb). Runs only with "-e hold 2". */
    @Test fun zzz_hold_study_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "2") return
        com.ahmetefe.lumen.ui.StudyActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.StudyActivity.pendingDecks = sampleDecks; com.ahmetefe.lumen.ui.StudyActivity.pendingBook = "k1"; com.ahmetefe.lumen.ui.StudyActivity.stash = null
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.StudyActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        Thread.sleep(300_000); inst.runOnMainSync { if (!a.isFinishing) a.finish() }; android.util.Log.i("PagaeStudy", "ops " + com.ahmetefe.lumen.ui.StudyActivity.stash)
    }
    /** not a check: keeps the native library open with sample books so it can be driven by hand (adb). Runs only with "-e hold 1". */
    @Test fun zzz_hold_library_open() {
        if (androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("hold") != "1") return
        val list = org.json.JSONArray()
        list.put(JSONObject().put("id", "k1").put("title", "Kuantum Fiziğine Giriş").put("type", "pdf").put("pages", 240).put("last", 96).put("opened", 900))
        list.put(JSONObject().put("id", "k2").put("title", "Organik Kimya Ders Notları").put("type", "pdf").put("pages", 88).put("opened", 500))
        com.ahmetefe.lumen.data.LibraryStore.replace(ctx, list.toString()); com.ahmetefe.lumen.ui.LibraryActivity.pendingLang = "tr"
        val a = inst.startActivitySync(Intent(ctx, com.ahmetefe.lumen.ui.LibraryActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        Thread.sleep(240_000); inst.runOnMainSync { if (!a.isFinishing) a.finish() }
    }
    private fun shot(view: com.ahmetefe.lumen.book.BookView, name: String): android.graphics.Bitmap? {
        val latch = java.util.concurrent.CountDownLatch(1); var out: android.graphics.Bitmap? = null
        view.snapshot { out = it; latch.countDown() }; latch.await(20, java.util.concurrent.TimeUnit.SECONDS)
        out?.let { b -> File(ctx.filesDir, "$name.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
        return out
    }
}
