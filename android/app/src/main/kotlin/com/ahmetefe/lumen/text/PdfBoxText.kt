package com.ahmetefe.lumen.text

import android.content.Context
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.security.MessageDigest
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/**
 * PDF text with character boxes on every Android version, read with PdfBox-Android (the platform reads text only from
 * Android 15 on). One open [PDDocument] per book, loaded with temporary files instead of memory; pages are read on demand
 * and kept: in memory for the pages near the reader, on disk (compressed, per book) so a book is read only once.
 */
class PdfBoxText private constructor(private val doc: PDDocument, private val cacheDir: File?) : AutoCloseable {
    private val mem = object : LinkedHashMap<Int, PageText>(32, 0.75f, true) { override fun removeEldestEntry(e: MutableMap.MutableEntry<Int, PageText>) = size > 24 }
    val pageCount get() = doc.numberOfPages

    companion object {
        @Volatile private var ready = false
        fun init(ctx: Context) { if (!ready) { try { PDFBoxResourceLoader.init(ctx.applicationContext); ready = true } catch (_: Throwable) { } } }
        val available get() = ready
        /** opens a book for reading text; [cacheRoot] holds the per-book page cache (null: memory only). Null when PdfBox cannot read it. */
        fun open(file: File, cacheRoot: File?): PdfBoxText? = try {
            val d = PDDocument.load(file, MemoryUsageSetting.setupTempFileOnly())
            PdfBoxText(d, cacheRoot?.let { File(it, key(file)).apply { mkdirs() } })
        } catch (_: Throwable) { null }
        /** the cache folder name for a file: its length and a digest of its start and end (cheap, and stable across re-imports) */
        fun key(f: File): String {
            val md = MessageDigest.getInstance("SHA-1"); val n = f.length(); md.update(n.toString().toByteArray())
            f.inputStream().use { s -> val b = ByteArray(65536); val k = s.read(b); if (k > 0) md.update(b, 0, k) }
            if (n > 65536) java.io.RandomAccessFile(f, "r").use { r -> r.seek(n - 65536); val b = ByteArray(65536); r.readFully(b); md.update(b) }
            return md.digest().joinToString("") { "%02x".format(it) }.take(24)
        }
        /** the version of what is stored; bump when extraction changes so old caches are read again */
        private const val FORMAT = 2
    }

    /** the page's text and character boxes (empty for a page without text, e.g. a scan) */
    @Synchronized fun page(i: Int): PageText {
        if (i < 0 || i >= doc.numberOfPages) return PageText.EMPTY
        mem[i]?.let { return it }
        val p = load(i) ?: extract(i).also { save(i, it) }
        mem[i] = p; return p
    }

    private fun extract(i: Int): PageText = try {
        val out = ArrayList<Glyph>()
        val s = object : PDFTextStripper() {
            override fun writeString(text: String?, positions: MutableList<TextPosition>?) {
                for (tp in positions ?: return) {
                    val w = tp.pageWidth.takeIf { it > 0 } ?: continue; val h = tp.pageHeight.takeIf { it > 0 } ?: continue
                    val fs = tp.fontSizeInPt.takeIf { it > 0 } ?: tp.heightDir * 1.4f
                    val fd = try { tp.font?.fontDescriptor } catch (_: Throwable) { null }
                    var asc = (fd?.ascent ?: 0f) / 1000f; var desc = (fd?.descent ?: 0f) / 1000f
                    if (asc <= 0.3f || asc > 1.3f) asc = 0.86f; if (desc >= 0f || desc < -0.6f) desc = -0.22f
                    val x = tp.xDirAdj; val y = tp.yDirAdj; val gw = tp.widthDirAdj
                    out.add(Glyph(tp.unicode ?: continue, (x / w).coerceIn(0f, 1f), ((y - asc * fs) / h).coerceIn(0f, 1f), ((x + gw) / w).coerceIn(0f, 1f), ((y - desc * fs) / h).coerceIn(0f, 1f)))
                }
            }
            override fun writeWordSeparator() { out.add(Glyph(" ", 0f, 0f, 0f, 0f)) }
            override fun writeLineSeparator() { out.add(Glyph("\n", 0f, 0f, 0f, 0f)) }
        }
        s.startPage = i + 1; s.endPage = i + 1; s.sortByPosition = false; s.suppressDuplicateOverlappingText = true
        s.getText(doc)
        PageText.of(Lines.group(out))
    } catch (_: Throwable) { PageText.EMPTY }

    private fun file(i: Int) = cacheDir?.let { File(it, "p$i.bin") }
    private fun save(i: Int, p: PageText) {
        val f = file(i) ?: return
        try { DataOutputStream(GZIPOutputStream(f.outputStream().buffered())).use { o ->
            o.writeInt(FORMAT); val lines = p.runs; o.writeInt(lines.size)        // the lines and words as found, not guessed again from the boxes
            for (line in lines) { o.writeInt(line.size); for (word in line) { o.writeInt(word.size); for (g in word) { o.writeUTF(g.c); o.writeFloat(g.l); o.writeFloat(g.t); o.writeFloat(g.r); o.writeFloat(g.b) } } }
        } } catch (_: Throwable) { f.delete() }
    }
    private fun load(i: Int): PageText? {
        val f = file(i)?.takeIf { it.isFile } ?: return null
        return try { DataInputStream(GZIPInputStream(f.inputStream().buffered())).use { inp ->
            if (inp.readInt() != FORMAT) return null
            val lines = List(inp.readInt()) { List(inp.readInt()) { List(inp.readInt()) { Glyph(inp.readUTF(), inp.readFloat(), inp.readFloat(), inp.readFloat(), inp.readFloat()) } } }
            PageText.of(lines)
        } } catch (_: Throwable) { f.delete(); null }
    }

    override fun close() { try { doc.close() } catch (_: Throwable) { } }
}
