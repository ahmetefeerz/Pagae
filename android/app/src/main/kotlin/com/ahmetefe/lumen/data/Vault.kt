package com.ahmetefe.lumen.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.Executors

/**
 * 5.1: the second copy of the library. The web app keeps working on its own storage, but that is one browser database, and
 * a browser that finds it damaged deletes it whole. So everything a reader would miss is also kept here, in the app's own
 * database and files, and web/js/vault.js puts back at the next start whatever the browser no longer has:
 *  - "rec:<book id>" a book's record, "kv:<key>" its marks, notes, decks and talks, "ls:<key>" the settings,
 *  - "vh:<one of these>" a hash the web app made of the value, so it can tell what is missing or old without reading it all,
 *  - the books' bytes in files/books, written to a side file first and only then given their name.
 * Values go through Store's kv table, which already splits long ones. Nothing here leaves the phone.
 */
object Vault {
    /** what stays free on the phone at the least; a copy is never the reason a phone fills up */
    const val KEEP_FREE = 300L shl 20
    private val writer = Executors.newSingleThreadExecutor()
    private val KEY = Regex("(rec|kv|ls):.{1,200}", RegexOption.DOT_MATCHES_ALL)
    fun allowed(k: String) = KEY.matches(k)

    /** the hand-over of v58/v59 must be given back first: it uses the same tables */
    fun open(ctx: Context): Boolean {
        if (HandBack.wanted(ctx)) return false
        val p = ctx.getSharedPreferences("store", Context.MODE_PRIVATE); if (p.getInt("vault", 0) >= 1) return true
        // rows of a hand-over that is long finished would look like books the browser lost
        Store.dao(ctx).replaceAll(emptyList(), emptyList(), emptyList(), emptyList()); Store.booksDir(ctx).listFiles()?.forEach { it.delete() }
        return p.edit().putInt("vault", 1).commit()
    }

    /** {ok, at, have: {key: hash}, files: {book id: size}} */
    fun state(ctx: Context): String = try {
        writer.submit { }.get()   // what was handed over a moment ago is counted
        if (!open(ctx)) "{\"ok\":false}" else {
            val d = Store.dao(ctx); val have = JSONObject(); val files = JSONObject()
            for (r in d.kvRows("vh:", "vh;")) have.put(r.k.substring(3), r.v)
            for (f in d.files()) { val x = File(Store.booksDir(ctx), f.path); if (x.isFile && x.length() == f.size) files.put(f.id, f.size) }
            JSONObject().put("ok", true).put("at", ctx.getSharedPreferences("store", Context.MODE_PRIVATE).getLong("vaultAt", 0L)).put("have", have).put("files", files).toString()
        }
    } catch (_: Exception) { "{\"ok\":false}" }

    private fun stamp(ctx: Context) { ctx.getSharedPreferences("store", Context.MODE_PRIVATE).edit().putLong("vaultAt", System.currentTimeMillis()).apply() }

    fun put(ctx: Context, key: String, value: String, hash: String): Boolean {
        if (!allowed(key) || hash.length > 40) return false
        writer.execute { try { Store.putKv(ctx, key, value); Store.putKv(ctx, "vh:$key", hash); stamp(ctx) } catch (_: Exception) { /* a full phone: the next start sees the old hash and tries again */ } }
        return true
    }

    fun del(ctx: Context, key: String) {
        if (!allowed(key)) return
        if (key.startsWith("rec:")) synchronized(this) { if (job?.id == key.substring(4)) drop() }
        writer.execute { try { Store.delKv(ctx, "vh:$key"); Store.delKv(ctx, key)
            if (key.startsWith("rec:")) { val id = key.substring(4); Store.dao(ctx).delFile(id); File(Store.booksDir(ctx), Store.nameFor(id)).delete() } } catch (_: Exception) { } }
    }

    fun value(ctx: Context, key: String): String? = if (allowed(key)) try { Store.getKv(ctx, key) } catch (_: Exception) { null } else null

    // ---- a book's bytes, in pieces, one book at a time ---------------------------------------------------------------------
    private class Job(val id: String, val total: Long, val file: File) { val out = FileOutputStream(file); val md: MessageDigest = MessageDigest.getInstance("SHA-256"); var at = 0L }
    private var job: Job? = null
    fun roomFor(free: Long, size: Long) = free - size >= KEEP_FREE

    /** 1 taken, 2 taken and complete, 0 refused (start again), -1 not enough room */
    @Synchronized fun piece(ctx: Context, id: String, bytes: ByteArray, offset: Long, total: Long): Int {
        if (id.isEmpty() || id.length > 120 || total <= 0 || offset < 0) return 0
        try {
            if (offset == 0L) { drop(); val dir = Store.booksDir(ctx); if (!roomFor(dir.usableSpace, total)) return -1; job = Job(id, total, File(dir, Store.nameFor(id) + ".part")) }
            val j = job ?: return 0; if (j.id != id || j.total != total || j.at != offset || offset + bytes.size > total) { drop(); return 0 }
            j.out.write(bytes); j.md.update(bytes); j.at += bytes.size; if (j.at < total) return 1
            job = null
            writer.execute { try { j.out.fd.sync(); j.out.close(); val to = File(Store.booksDir(ctx), Store.nameFor(id)); if (to.exists()) to.delete()
                if (j.file.renameTo(to)) { Store.dao(ctx).putFiles(listOf(FileRow(id, to.name, total, j.md.digest().joinToString("") { "%02x".format(it) }))); stamp(ctx) } } catch (_: Exception) { j.file.delete() } }
            return 2
        } catch (_: Exception) { drop(); return 0 }
    }
    private fun drop() { job?.let { try { it.out.close() } catch (_: Exception) { }; it.file.delete() }; job = null }
    /** the name of a book's copy after its bytes were checked against their SHA-256, or "" */
    fun checked(ctx: Context, id: String): String = try { val r = Store.dao(ctx).file(id); val f = Store.fileOf(ctx, id); if (r != null && f != null && Store.sha256(f) == r.sha) f.name else "" } catch (_: Exception) { "" }
    fun sha(ctx: Context, id: String): String = try { Store.dao(ctx).file(id)?.sha ?: "" } catch (_: Exception) { "" }
}
