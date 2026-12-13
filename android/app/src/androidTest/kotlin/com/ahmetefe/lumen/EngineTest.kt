package com.ahmetefe.lumen

import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.ahmetefe.lumen.data.HandBack
import com.ahmetefe.lumen.data.KvRow
import com.ahmetefe.lumen.data.Store
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream
import java.io.File

/** v1.0 engine checks on a phone or emulator: PDFs handed over by the web app, documents closed for room, and the give-back of v58/v59 changes. */
@RunWith(AndroidJUnit4::class)
class EngineTest {
    private val inst = InstrumentationRegistry.getInstrumentation()
    private val ctx get() = inst.targetContext
    private fun bytes(name: String) = inst.context.assets.open(name).use { it.readBytes() }
    /** the web app's way in: the file in base64 pieces, then end() opens it */
    private fun upload(b: ByteArray): JSONObject {
        val br = PdfEngine.Bridge(); val id = br.begin(); assertTrue(id.isNotEmpty())
        var o = 0; while (o < b.size) { val n = minOf(b.size - o, 256 * 1024); assertTrue(br.chunk(id, Base64.encodeToString(b, o, n, Base64.NO_WRAP))); o += n }
        return JSONObject(br.end(id, b.size.toDouble()))
    }

    /**
     * PDFs the platform renderer may refuse but pdf.js opens: owner-password encryption (AES-256, RC4), junk before the header
     * or after the end, a broken cross-reference table. The 3D book and the viewer get them through a readable copy; a
     * password-protected file is reported as such (the web app asks for its password).
     */
    @Test fun pdfs_the_renderer_refuses_still_open_for_the_native_screens() {
        PdfEngine.init(ctx); val report = StringBuilder()
        for (name in listOf("enc_owner_aes256", "enc_owner_rc4", "junk_head", "junk_tail", "bad_xref")) {
            val r = upload(bytes("$name.pdf")); assertTrue("$name: $r", r.getBoolean("ok")); val doc = r.getString("doc")
            assertEquals(4, r.getInt("pages")); val sz = PdfEngine.pageSizes(doc)!!
            assertNotNull("$name draws", PdfEngine.renderBitmap(doc, 0, (sz[0][0] / 2).toInt(), (sz[0][1] / 2).toInt()))
            PdfEngine.close(doc); report.append(name).append(" ok\n")
        }
        val locked = upload(bytes("enc_user.pdf")); assertFalse(locked.getBoolean("ok")); assertEquals("protected", locked.getString("error"))
        assertFalse("not a PDF", upload("hello, world".toByteArray()).getBoolean("ok"))
        assertTrue("nothing left behind", File(ctx.cacheDir, "npdf").listFiles()?.none { it.name.endsWith(".pdf") || it.name.endsWith(".part") } ?: true)
        android.util.Log.i("PagaeTest", "refused-pdf report (Android ${android.os.Build.VERSION.SDK_INT}):\n$report")
    }

    /** documents closed to make room (more books open than the engine keeps) open again when their screen draws */
    @Test fun documents_closed_for_room_open_again() {
        PdfEngine.init(ctx); val sample = bytes("sample.pdf")
        val keys = (1..5).map { upload(sample).getString("doc") }
        val first = keys[0]; val sz = PdfEngine.pageSizes(first)!!
        assertNotNull("the first book draws again after four more were opened", PdfEngine.renderBitmap(first, 1, (sz[1][0] / 3).toInt(), (sz[1][1] / 3).toInt()))
        for (k in keys) assertNotNull(PdfEngine.renderTile(k, 0, 200, 280, 0, 0, 100, 100))
        PdfEngine.close(first); assertNull("closed on purpose stays closed", PdfEngine.renderBitmap(first, 0, 100, 140))
        keys.forEach { PdfEngine.close(it) }
        assertTrue("closing removes the copies", File(ctx.cacheDir, "npdf").listFiles()?.none { it.name.endsWith(".pdf") } ?: true)
    }

    /** what v58/v59 changed natively after the handover is offered back to the web app, once; data from the handover itself is not */
    @Test fun native_changes_from_v58_go_back_to_the_web_app() {
        val S = Store; val t0 = System.currentTimeMillis() - 60_000; val dao = S.dao(ctx)
        val id = "hb-test"; val pdf = bytes("sample.pdf"); val f = File(S.booksDir(ctx), S.nameFor(id)); f.writeBytes(pdf)
        try {
            S.markMigrated(ctx, t0, "{}"); ctx.getSharedPreferences("store", 0).edit().remove("handedBack").commit()
            dao.putFiles(listOf(com.ahmetefe.lumen.data.FileRow(id, f.name, pdf.size.toLong(), S.sha256(f))))
            S.putKv(ctx, "kv:lumen.hl.$id", "{\"v\":1,\"items\":[{\"id\":\"n1\",\"type\":\"note\",\"text\":\"geri\"}]}")
            S.putKv(ctx, "ls:lumen.sound", "false")
            dao.putKv(listOf(KvRow("kv:lumen.old", "\"eski\"", t0 - 1000)))   // written at the handover: not sent
            assertTrue(HandBack.wanted(ctx))
            val m = JSONObject(HandBack.manifest(ctx)); val keys = (0 until m.getJSONArray("keys").length()).map { m.getJSONArray("keys").getString(it) }
            assertTrue("changed data is offered: $keys", "kv:lumen.hl.$id" in keys && "ls:lumen.sound" in keys); assertFalse("handover data is not", "kv:lumen.old" in keys)
            val fm = m.getJSONObject("files").getJSONObject(id); val got = ByteArrayOutputStream(); var o = 0L
            while (o < fm.getLong("size")) { val b = Base64.decode(HandBack.file(ctx, id, o, 1 shl 20)!!, 0); got.write(b); o += b.size }
            assertTrue("every byte", got.toByteArray().contentEquals(pdf)); assertEquals(fm.getString("sha"), S.sha256(f))
            assertNull("only lumen.* data", HandBack.kv(ctx, "kv:other")); assertNull(HandBack.file(ctx, "../x", 0, 10))
            S.markHandedBack(ctx); assertFalse("once", HandBack.wanted(ctx)); assertEquals(0L, S.migratedAt(ctx))
        } finally { dao.delKv("kv:lumen.old"); S.delKv(ctx, "kv:lumen.hl.$id"); S.delKv(ctx, "ls:lumen.sound"); dao.delFile(id); f.delete() }
    }
}
