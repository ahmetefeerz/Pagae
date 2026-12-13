package com.ahmetefe.lumen.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * v60: the web interface of v57 is the app again. What the native home screen of v58/v59 changed after the library was handed
 * over to it goes back to the web app once (web/js/handback.js): every book record, the books the web app does not have (their
 * bytes in pieces, with size and SHA-256 to check), the data and settings written natively since the handover, custom themes.
 */
object HandBack {
    fun wanted(ctx: Context) = Store.migratedAt(ctx) > 0 && Store.handedBackAt(ctx) == 0L
    private fun allowed(k: String) = k.startsWith("kv:lumen.") || k.startsWith("ls:lumen.")

    fun manifest(ctx: Context): String = try {
        val d = Store.dao(ctx); val since = Store.migratedAt(ctx)
        val recs = JSONArray(); for (r in d.records()) try { recs.put(JSONObject(r.json)) } catch (_: Exception) { }
        val files = JSONObject(); for (f in d.files()) if (Store.fileOf(ctx, f.id) != null) files.put(f.id, JSONObject().put("size", f.size).put("sha", f.sha))
        val keys = JSONArray(); for (k in d.kvChangedSince(since)) if (allowed(k)) keys.put(k)
        val themes = JSONArray(); for (t in d.themes()) try { themes.put(JSONObject(t.json)) } catch (_: Exception) { }
        JSONObject().put("records", recs).put("files", files).put("keys", keys).put("themes", themes).toString()
    } catch (e: Exception) { "" }

    fun kv(ctx: Context, key: String): String? = if (allowed(key)) Store.getKv(ctx, key) else null

    /** up to 1 MB of a book's bytes from [offset], as base64 */
    fun file(ctx: Context, id: String, offset: Long, len: Int): String? {
        val f = Store.fileOf(ctx, id) ?: return null; if (offset < 0 || offset >= f.length() || len <= 0) return null
        return try { java.io.RandomAccessFile(f, "r").use { r -> val b = ByteArray(minOf(len.toLong(), f.length() - offset, 1L shl 20).toInt()); r.seek(offset); r.readFully(b); android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP) } } catch (_: Exception) { null }
    }
}
