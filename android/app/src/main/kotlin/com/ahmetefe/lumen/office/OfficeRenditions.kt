package com.ahmetefe.lumen.office

import android.content.Context
import java.io.File

/**
 * The pages made from Office files ([OfficePages]), kept in the cache so a document opens at once the second time. One file per
 * book and size, named after the layout version, so pages from an older layout are made again; the oldest are let go when there
 * are too many or they take too much room.
 */
object OfficeRenditions {
    private val KEY = Regex("[A-Za-z0-9_-]{1,80}")
    const val MAX_FILES = 16
    const val MAX_BYTES = 256L shl 20

    fun dir(ctx: Context) = File(ctx.cacheDir, "opages")
    /** the pages for [key], or null for a key that is not a plain name */
    fun file(ctx: Context, key: String): File? = if (KEY.matches(key)) File(dir(ctx), "v${OfficePages.VERSION}-$key.pdf") else null
    /** the web path of the pages for [key] when they are made, else "" */
    fun url(ctx: Context, key: String): String {
        val f = file(ctx, key) ?: return ""; if (!f.isFile || f.length() == 0L) return ""
        f.setLastModified(System.currentTimeMillis()); return "/opages/" + f.name
    }
    /** lays out [src] as pages for [key] (blocking); a half-made file never takes the name */
    fun make(ctx: Context, src: File, kind: String, key: String): File {
        val out = file(ctx, key) ?: throw IllegalArgumentException("key"); val d = out.parentFile!!.apply { mkdirs() }
        val tmp = File(d, out.name + ".part")
        try { OfficePages.render(src, kind, tmp, fit = key.endsWith("-fit")); if (tmp.length() == 0L || !tmp.renameTo(out)) throw java.io.IOException("could not write") }
        finally { tmp.delete() }
        prune(d, out); return out
    }
    /** keeps the newest pages within [MAX_FILES] and [MAX_BYTES] ([keep] always stays) */
    fun prune(d: File, keep: File?) {
        val all = (d.listFiles() ?: return).filter { it.isFile }.sortedByDescending { if (it == keep) Long.MAX_VALUE else it.lastModified() }
        var n = 0; var bytes = 0L
        for (f in all) {
            if (f.name.endsWith(".part") && System.currentTimeMillis() - f.lastModified() > 3600_000L) { f.delete(); continue }
            if (f.name.endsWith(".part")) continue
            val stale = !f.name.startsWith("v${OfficePages.VERSION}-")
            n++; bytes += f.length()
            if (f != keep && (stale || n > MAX_FILES || bytes > MAX_BYTES)) f.delete()
        }
    }
}
