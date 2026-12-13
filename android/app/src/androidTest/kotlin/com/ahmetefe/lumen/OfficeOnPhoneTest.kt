package com.ahmetefe.lumen

import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.ahmetefe.lumen.office.OfficeEdit
import com.ahmetefe.lumen.office.OfficePptx
import com.ahmetefe.lumen.office.OfficeRenditions
import com.ahmetefe.lumen.office.OfficeZip
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/** v62 on a phone or emulator: Office files laid out as Pagae pages (real text, page sizes, the kept copies) and corrected through Android's own XML writer */
@RunWith(AndroidJUnit4::class)
class OfficeOnPhoneTest {
    private val inst = InstrumentationRegistry.getInstrumentation()
    private val ctx get() = inst.targetContext
    private fun fixture(name: String): File { val f = File(ctx.cacheDir, "office/t-$name"); f.parentFile!!.mkdirs(); inst.context.assets.open("office/$name").use { i -> f.outputStream().use { i.copyTo(it) } }; return f }
    private class Pages(val count: Int, val w: Int, val h: Int, val text: String)
    private fun read(pdf: File): Pages {
        val (n, w, h) = ParcelFileDescriptor.open(pdf, ParcelFileDescriptor.MODE_READ_ONLY).use { fd -> PdfRenderer(fd).use { r -> r.openPage(0).use { p -> Triple(r.pageCount, p.width, p.height) } } }
        // the text as the app itself reads it (reading mode's PdfBox path), so the shrunk build is checked the same way
        com.ahmetefe.lumen.text.PdfBoxText.init(ctx)
        val text = com.ahmetefe.lumen.reading.ReflowText.open(pdf)!!.use { r -> (0 until r.pageCount).joinToString("\n") { i -> r.page(i).groups.flatten().joinToString("\n") { l -> l.items.joinToString(" ") { it.s } } } }
        return Pages(n, w, h, text)
    }

    @Test fun office_files_become_pages_with_real_text() {
        OfficeRenditions.dir(ctx).deleteRecursively(); val report = StringBuilder()
        val docx = read(OfficeRenditions.make(ctx, fixture("metin.docx"), "docx", "t-docx"))
        report.append("docx ${docx.count}p ${docx.w}x${docx.h}; ")
        assertEquals(595, docx.w); assertEquals(842, docx.h); assertTrue(docx.text, docx.text.contains("Fotoelektrik")); assertTrue(docx.text.contains("Kuantum"))
        val xlsx = read(OfficeRenditions.make(ctx, fixture("tablo.xlsx"), "xlsx", "t-xlsx"))
        report.append("xlsx ${xlsx.count}p ${xlsx.w}x${xlsx.h}; ")
        assertTrue("landscape", xlsx.w > xlsx.h); assertTrue(xlsx.text, xlsx.text.contains("Final") && xlsx.text.contains("85.5"))
        val pptx = read(OfficeRenditions.make(ctx, fixture("sunum.pptx"), "pptx", "t-pptx"))
        val slides = OfficeZip(fixture("sunum.pptx")).use { OfficePptx.read(it) }.slides.size
        report.append("pptx ${pptx.count}p ${pptx.w}x${pptx.h}")
        assertEquals(slides, pptx.count); assertEquals(4.0 / 3.0, pptx.w.toDouble() / pptx.h, 0.02); assertTrue(pptx.text, pptx.text.contains("sunum") && pptx.text.contains("denemesi"))
        android.util.Log.i("OfficeOnPhoneTest", report.toString())
    }

    @Test fun kept_pages_are_found_named_safely_and_let_go() {
        val d = OfficeRenditions.dir(ctx); d.deleteRecursively(); d.mkdirs()
        assertNull(OfficeRenditions.file(ctx, "../x")); assertNull(OfficeRenditions.file(ctx, "a/b")); assertNull(OfficeRenditions.file(ctx, ""))
        assertEquals("", OfficeRenditions.url(ctx, "nothing"))
        OfficeRenditions.make(ctx, fixture("tablo.xlsx"), "xlsx", "keep-1"); assertTrue(OfficeRenditions.url(ctx, "keep-1").matches(Regex("/opages/v\\d+-keep-1\\.pdf")))
        File(d, "v0-old.pdf").writeText("old"); for (i in 0 until OfficeRenditions.MAX_FILES + 4) File(d, "v${com.ahmetefe.lumen.office.OfficePages.VERSION}-f$i.pdf").apply { writeText("x"); setLastModified(1000L * i) }
        OfficeRenditions.prune(d, OfficeRenditions.file(ctx, "keep-1"))
        val left = d.listFiles()!!.map { it.name }; assertTrue(left.toString(), left.size <= OfficeRenditions.MAX_FILES && "v0-old.pdf" !in left && OfficeRenditions.file(ctx, "keep-1")!!.name in left && "v${com.ahmetefe.lumen.office.OfficePages.VERSION}-f0.pdf" !in left)
    }

    @Test fun corrections_survive_androids_xml_writer() {
        for ((name, kind) in listOf("metin.docx" to "docx", "sunum.pptx" to "pptx", "tablo.xlsx" to "xlsx")) {
            val e = OfficeEdit.open(fixture(name), kind); val it = e.items.first { it.editable && it.text.length > 2 }
            val out = File(ctx.cacheDir, "office/out.$kind"); assertEquals(name, 1, e.save(mapOf(it.id to "Düzeltildi ğüşiöç"), out))
            val again = OfficeEdit.open(out, kind); assertEquals(name, e.items.size, again.items.size); assertEquals(name, "Düzeltildi ğüşiöç", again.items[it.id].text)
            val pdf = read(OfficeRenditions.make(ctx, out, kind, "edited-$kind")); assertTrue(name, pdf.count > 0 && pdf.text.contains("Düzeltildi"))
        }
    }

    /** the correction screen in Turkish (pictures for review), and its save: a new copy in the incoming folder, listed for the library */
    @Test fun correction_screen_shows_and_saves_a_copy() {
        val shots = File(ctx.filesDir, "oedit"); shots.mkdirs()
        for ((name, kind) in listOf("tablo.xlsx" to "xlsx", "metin.docx" to "docx")) {
            val f = fixture(name); com.ahmetefe.lumen.ui.OfficeEditActivity.pendingLang = "tr"; com.ahmetefe.lumen.ui.OfficeEditActivity.stash = null
            com.ahmetefe.lumen.ui.OfficeEditActivity.pendingData = org.json.JSONObject().put("path", f.path).put("kind", kind).put("title", name.substringBefore('.')).toString()
            val a = inst.startActivitySync(android.content.Intent(ctx, com.ahmetefe.lumen.ui.OfficeEditActivity::class.java).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
            try {
                Thread.sleep(4000); inst.waitForIdleSync()
                var b: android.graphics.Bitmap? = null; inst.runOnMainSync { val r = a.window.decorView; b = android.graphics.Bitmap.createBitmap(r.width, r.height, android.graphics.Bitmap.Config.ARGB_8888).also { r.draw(android.graphics.Canvas(it)) } }
                File(shots, "$kind.png").outputStream().use { b!!.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
                if (kind == "docx") {
                    val doc = OfficeEdit.open(f, kind); val item = doc.items.first { it.text.startsWith("Fotoelektrik") }
                    val m = a.javaClass.getDeclaredMethod("save", OfficeEdit::class.java, String::class.java, Map::class.java, Function1::class.java).apply { isAccessible = true }
                    val done = java.util.concurrent.CountDownLatch(1); var err: String? = "not called"
                    inst.runOnMainSync { m.invoke(a, doc, "metin", mapOf(item.id to "Fotoelektrik olay düzeltildi."), { e: String? -> err = e; done.countDown() }) }
                    assertTrue(done.await(20, java.util.concurrent.TimeUnit.SECONDS)); assertNull(err)
                    val list = org.json.JSONArray(com.ahmetefe.lumen.ui.OfficeEditActivity.stash!!); val o = list.getJSONObject(0)
                    assertTrue(o.getBoolean("open")); assertEquals("metin (düzeltildi).docx", o.getString("name"))
                    val out = File(FileIo(ctx).incomingDir, o.getString("path")); assertTrue(out.isFile)
                    assertEquals("Fotoelektrik olay düzeltildi.", OfficeEdit.open(out, "docx").items[item.id].text)
                    Thread.sleep(800); assertTrue("screen closed after saving", a.isFinishing || a.isDestroyed); var w = 0; while (f.exists() && w++ < 30) Thread.sleep(100); assertTrue("its copy is let go", !f.exists())
                }
            } finally { com.ahmetefe.lumen.ui.OfficeEditActivity.pendingLang = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() } }
        }
    }

    /** Pagae 1.7 Studio: it opens all three kinds (pictures for review), and a save puts the file into the incoming folder and tells the web side */
    @Test fun editor_opens_all_three_and_saves_over_the_book() {
        val shots = File(ctx.filesDir, "ostudio"); shots.mkdirs()
        for ((name, kind) in listOf("metin.docx" to "docx", "tablo.xlsx" to "xlsx", "sunum.pptx" to "pptx")) {
            val f = fixture(name); val C = com.ahmetefe.lumen.ui.OfficeStudioActivity
            C.pendingLang = "tr"; C.pendingData = org.json.JSONObject().put("path", f.path).put("id", "t-$kind").put("title", name.substringBefore('.')).toString()
            val got = java.util.concurrent.atomic.AtomicReference<String?>(null); val heard = java.util.concurrent.Semaphore(0); C.listener = { j -> got.set(j); heard.release() }
            val a = inst.startActivitySync(android.content.Intent(ctx, com.ahmetefe.lumen.ui.OfficeStudioActivity::class.java).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
            try {
                Thread.sleep(4000); inst.waitForIdleSync(); assertTrue("$kind stays open", !a.isFinishing)
                var b: android.graphics.Bitmap? = null; inst.runOnMainSync { val r = a.window.decorView; b = android.graphics.Bitmap.createBitmap(r.width, r.height, android.graphics.Bitmap.Config.ARGB_8888).also { r.draw(android.graphics.Canvas(it)) } }
                File(shots, "$kind.png").outputStream().use { b!!.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
                val m = a.javaClass.getDeclaredMethod("save", Function1::class.java, Boolean::class.javaPrimitiveType, Function1::class.java, Boolean::class.javaPrimitiveType, String::class.java).apply { isAccessible = true }
                val done = java.util.concurrent.CountDownLatch(1); var err: String? = "not called"
                val write: (File) -> Unit = { out -> when (kind) { "docx" -> com.ahmetefe.lumen.office.WordDoc.open(f).save(out); "xlsx" -> com.ahmetefe.lumen.office.SheetDoc.open(f).save(out); else -> com.ahmetefe.lumen.office.SlideDoc.open(f).save(out) } }
                inst.runOnMainSync { m.invoke(a, write, false, { e: String? -> err = e; done.countDown() }, false, null) }
                assertTrue(done.await(20, java.util.concurrent.TimeUnit.SECONDS)); assertNull(err); assertTrue("web side told", heard.tryAcquire(5, java.util.concurrent.TimeUnit.SECONDS))
                val o = org.json.JSONObject(got.get()!!); assertEquals("t-$kind", o.getString("id")); assertEquals(name, o.getString("name"))
                val out = File(FileIo(ctx).incomingDir, o.getString("path")); assertTrue(out.isFile && out.length() > 0); assertTrue(OfficeZip(out).use { true })
                assertTrue("a plain save is not a copy", !o.optBoolean("copy") && !o.has("op"))
                // 1.7 menu: "save as a copy" names the copy and says so; the screen stays open
                val done2 = java.util.concurrent.CountDownLatch(1)
                inst.runOnMainSync { m.invoke(a, write, false, { _: String? -> done2.countDown() }, true, null) }
                assertTrue(done2.await(20, java.util.concurrent.TimeUnit.SECONDS) && heard.tryAcquire(5, java.util.concurrent.TimeUnit.SECONDS))
                val c = org.json.JSONObject(got.get()!!); assertTrue(c.getBoolean("copy")); assertTrue(c.getString("name"), c.getString("name").startsWith(name.substringBefore('.') + " (") && c.getString("name").endsWith(".$kind")); assertTrue("still open", !a.isFinishing)
            } finally { C.pendingLang = null; C.pendingData = null; inst.runOnMainSync { if (!a.isFinishing) a.finish() }; var w = 0; while (!a.isDestroyed && w++ < 50) Thread.sleep(100) }
        }
    }
}
