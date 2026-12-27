package com.ahmetefe.lumen

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream

/** Why a file could not be brought in; the page shows the translated message for each kind. */
enum class ImportFailure(val code: String) { EMPTY("empty"), INCOMPLETE("incomplete"), DENIED("denied"), UNAVAILABLE("unavailable"), UNREADABLE("unreadable") }

/** Result of copying a shared document into the app's cache. */
sealed class ImportResult {
    data class Ok(val file: File, val name: String) : ImportResult()
    data class Failed(val reason: ImportFailure) : ImportResult()
}

/**
 * File work of the shell: reading what other apps hand over, and the cache folders the page shares files through.
 * Rules kept from the Java shell: a copy is written to a ".part" file and renamed only when complete and not empty; a size the
 * provider does not know is "unknown", never "zero"; nothing here runs on the UI thread.
 */
class FileIo(private val ctx: Context) {
    val incomingDir: File get() = File(ctx.cacheDir, "incoming").apply { mkdirs() }
    val sharedDir: File get() = File(ctx.cacheDir, "shared").apply { mkdirs() }
    private val authority get() = ctx.packageName + ".share"

    fun shareUri(f: File): Uri = FileProvider.getUriForFile(ctx, authority, f)

    /** deletes files (and the one-file transfer folders) older than the given age (never younger than one hour) */
    fun cleanOld(dir: File, olderThanMs: Long) {
        val now = System.currentTimeMillis(); val limit = maxOf(olderThanMs, HOUR)
        dir.listFiles()?.forEach { if (now - it.lastModified() > limit) { if (it.isDirectory) it.listFiles()?.forEach { c -> c.delete() }; it.delete() } }
    }

    /**
     * A new outgoing file for the page (share / print / save). Every transfer gets its own folder, so the file keeps its real
     * name for the receiving app while two transfers of the same name never truncate each other: before 1.8.4 a second
     * "book.pdf" emptied the first one while another app (or the save dialog) was still reading it, which left 0 KB PDFs.
     * The id is "t<n>/<name>".
     */
    fun beginShared(name: String): String {
        val dir = sharedDir; cleanOld(dir, 0)
        val sub = "t" + System.currentTimeMillis() + "_" + seq.incrementAndGet(); val d = File(dir, sub).apply { mkdirs() }
        val f = File(d, safeName(name)); FileOutputStream(f).close(); return sub + "/" + f.name
    }

    /** a file the page created with [beginShared] (or a plain name from older pages); it may not leave the shared folder */
    fun sharedFile(id: String?): File? {
        if (id.isNullOrEmpty() || id.startsWith(".") || id.contains("..") || id.contains('\\')) return null
        val parts = id.split('/'); if (parts.size > 2 || (parts.size == 2 && !SUB.matches(parts[0])) || parts.any { it.isEmpty() || it.startsWith(".") }) return null
        val f = File(sharedDir, id); return if (f.isFile) f else null
    }

    /**
     * Copies a finished outgoing file to a document the user created (Save as). Returns false, and removes the half-written
     * document, if anything goes wrong or fewer bytes arrived than the file holds: a failed save must not leave an empty PDF
     * behind in Downloads. "wt" truncates on providers whose plain "w" keeps old bytes.
     */
    fun saveTo(src: File, dst: Uri): Boolean {
        val want = src.length(); val had = sizeOf(dst)
        val ok = want > 0 && try {
            val out = try { ctx.contentResolver.openOutputStream(dst, "wt") } catch (_: Exception) { null } ?: ctx.contentResolver.openOutputStream(dst) ?: throw java.io.IOException("no stream")
            java.io.FileInputStream(src).use { i -> out.use { o -> copy(i, o) } } == want
        } catch (_: Exception) { false }
        if (!ok && had <= 0) try { android.provider.DocumentsContract.deleteDocument(ctx.contentResolver, dst) } catch (_: Exception) { }
        return ok
    }
    /** bytes in a chosen document, or 0 when unknown */
    private fun sizeOf(u: Uri): Long = try { ctx.contentResolver.openFileDescriptor(u, "r")?.use { it.statSize } ?: 0 } catch (_: Exception) { 0 }
    /** the empty document "Save as" made goes when nothing could be written; one the user already had stays */
    fun dropIfEmpty(dst: Uri) { if (sizeOf(dst) == 0L) try { android.provider.DocumentsContract.deleteDocument(ctx.contentResolver, dst) } catch (_: Exception) { } }

    /**
     * Saves a copy straight into the phone's Downloads folder (Download/Pagae), without a dialog: Android 10 and newer, through
     * MediaStore, which needs no permission. Returns the place the user will find it ("Download/Pagae/Notes (1).pdf": the
     * system picks the free name), or null when it could not be saved or the phone is older (the caller then offers "Save as").
     * The entry stays hidden (IS_PENDING) until every byte is written, and is removed if the copy fails.
     */
    fun saveToDownloads(src: File, name: String, mime: String): String? {
        if (android.os.Build.VERSION.SDK_INT < 29 || src.length() <= 0) return null
        val r = ctx.contentResolver; val folder = android.os.Environment.DIRECTORY_DOWNLOADS + "/Pagae"
        val v = android.content.ContentValues().apply {
            put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, safeName(name)); put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime)
            put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, folder); put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = try { r.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) } catch (_: Exception) { null } ?: return null
        val ok = try { (r.openOutputStream(uri, "w") ?: throw java.io.IOException("no stream")).use { o -> java.io.FileInputStream(src).use { i -> copy(i, o) } } == src.length() } catch (_: Exception) { false }
        if (!ok) { try { r.delete(uri, null, null) } catch (_: Exception) { }; return null }
        try { r.update(uri, android.content.ContentValues().apply { put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0) }, null, null) } catch (_: Exception) { }
        return "Download/Pagae/" + displayName(uri)
    }

    /** "Open in another app": the file offered to every app that can show this kind of file (read-only access) */
    fun viewIntent(f: File, mime: String): android.content.Intent =
        android.content.Intent.createChooser(android.content.Intent(android.content.Intent.ACTION_VIEW).setDataAndType(shareUri(f), mime).addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION), null)

    fun displayName(uri: Uri): String {
        try {
            ctx.contentResolver.query(uri, null, null, null, null)?.use { c ->
                if (c.moveToFirst()) { val i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME); if (i >= 0) c.getString(i)?.let { return it } }
            }
        } catch (_: Exception) { }
        return uri.lastPathSegment ?: "book"
    }

    /** size the provider reports, or -1 when it does not know (which is not the same as an empty file) */
    fun providerSize(uri: Uri): Long {
        try {
            ctx.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
                if (c.moveToFirst()) { val i = c.getColumnIndex(OpenableColumns.SIZE); if (i >= 0 && !c.isNull(i)) return c.getLong(i) }
            }
        } catch (_: Exception) { }
        return -1
    }

    /** "Open with" / "Share to Pagae": stream copy into cache/incoming, served to the page as /incoming/<name> */
    fun importShared(uri: Uri): ImportResult {
        return try {
            val name = displayName(uri); val dir = incomingDir; cleanOld(dir, 10 * 60 * 1000L)
            // several files shared at once (photos for an album) never share a name
            val out = File(dir, "book-" + System.currentTimeMillis() + "-" + seq.incrementAndGet() + ".bin"); val part = File(dir, out.name + ".part")
            val total = try {
                val input = ctx.contentResolver.openInputStream(uri) ?: throw FileNotFoundException("no stream")
                input.use { i -> FileOutputStream(part).use { o -> copy(i, o) } }
            } catch (e: Exception) { part.delete(); throw e }
            when {
                total <= 0 -> { part.delete(); ImportResult.Failed(ImportFailure.EMPTY) }
                !part.renameTo(out) -> { part.delete(); ImportResult.Failed(ImportFailure.INCOMPLETE) }
                else -> ImportResult.Ok(out, name)
            }
        } catch (e: SecurityException) { ImportResult.Failed(ImportFailure.DENIED)
        } catch (e: FileNotFoundException) { ImportResult.Failed(ImportFailure.UNAVAILABLE)
        } catch (e: Exception) { ImportResult.Failed(ImportFailure.UNREADABLE) }
    }

    /** a picked file whose provider does not know its size: copied to cache/shared/p<time>/<name> and handed over as that copy */
    fun copyPickedToCache(uri: Uri): Uri? {
        var part: File? = null
        return try {
            val root = sharedDir; val now = System.currentTimeMillis()
            root.listFiles()?.forEach { d -> if (d.isDirectory && d.name.startsWith("p") && now - d.lastModified() > HOUR) { d.listFiles()?.forEach { it.delete() }; d.delete() } }
            val dir = File(root, "p$now").apply { mkdirs() }
            var name = displayName(uri).replace(Regex("[\\\\/:*?\"<>|\\x00-\\x1f]"), "_"); if (name.length > 120) name = name.substring(name.length - 120)
            val p = File(dir, "$name.part"); part = p
            val input = ctx.contentResolver.openInputStream(uri) ?: return null
            val total = input.use { i -> FileOutputStream(p).use { o -> copy(i, o) } }
            if (total <= 0) { p.delete(); return null }
            val done = File(dir, name); if (!p.renameTo(done)) { p.delete(); return null }
            shareUri(done)
        } catch (_: Exception) { part?.delete(); null }
    }

    companion object {
        private const val HOUR = 60 * 60 * 1000L
        private val seq = java.util.concurrent.atomic.AtomicInteger()
        private val SUB = Regex("t\\d+_\\d+")
        /** copies everything, returns the number of bytes; [cancelled] is asked between blocks */
        fun copy(input: InputStream, output: OutputStream, cancelled: (() -> Boolean)? = null): Long {
            val buf = ByteArray(65536); var total = 0L
            while (true) { if (cancelled != null && cancelled()) return -1; val n = input.read(buf); if (n <= 0) break; output.write(buf, 0, n); total += n }
            return total
        }
        /** file names the page asks for are reduced to plain characters before they touch the disk */
        /** a shared file keeps its real title (letters of any script: "Fiziğe Giriş.pdf", not "Fizi_e Giri_.pdf"); path and control characters go */
        fun safeName(name: String): String { var s = name.replace(Regex("[^\\p{L}\\p{M}\\p{N}._ ()'-]"), "_"); if (s.length > 150) s = s.substring(s.length - 150); if (s.isEmpty() || s.startsWith(".")) s = "file$s"; return s }
    }
}
