package com.ahmetefe.lumen.scan

import android.content.Context
import android.graphics.Bitmap
import com.googlecode.tesseract.android.TessBaseAPI
import java.io.File

/**
 * Text recognition on the phone with Tesseract (native, multi-threaded) and the Turkish + English data the app already
 * carries for its web OCR - nothing is downloaded and nothing leaves the phone. Measured on the same pictures, Tesseract with
 * this data read Turkish pages better than ML Kit's Latin model (dotless ı especially), so it is the engine here.
 * One engine at a time; calls block (run them off the main thread); [stop] interrupts a page being read.
 */
object Ocr {
    /** a recognised word and its box in the picture's pixels */
    class Word(val text: String, val l: Int, val t: Int, val r: Int, val b: Int, val conf: Float)
    /** a page's text (paragraphs separated by blank lines) and its words */
    class Page(val text: String, val words: List<Word>, val w: Int, val h: Int) {
        /** the same page read on a picture [k] times the size (word boxes and size scaled): text read on a small copy fits the full-size page */
        fun scaled(k: Float): Page = if (k == 1f) this else Page(text, words.map { Word(it.text, (it.l * k).toInt(), (it.t * k).toInt(), (it.r * k).toInt(), (it.b * k).toInt(), it.conf) }, (w * k).toInt(), (h * k).toInt())
    }
    class Unavailable : Exception("text recognition data missing")

    const val LANGS = "tur+eng"
    private var api: TessBaseAPI? = null; private var langs = ""
    @Volatile private var busy: TessBaseAPI? = null

    /** the language data, copied once from the app's files to a folder Tesseract can read */
    private fun dataDir(ctx: Context): File {
        val root = File(ctx.noBackupFilesDir, "ocr"); val dir = File(root, "tessdata").apply { mkdirs() }
        for (l in listOf("tur", "eng")) {
            val f = File(dir, "$l.traineddata"); if (f.isFile && f.length() > 1_000_000) continue
            val tmp = File(dir, "$l.part"); ctx.assets.open("vendor/ocr/lang/$l.traineddata").use { i -> tmp.outputStream().use { i.copyTo(it, 1 shl 16) } }
            if (!tmp.renameTo(f)) { tmp.delete(); throw Unavailable() }
        }
        return root
    }
    @Synchronized private fun engine(ctx: Context, lang: String): TessBaseAPI {
        api?.let { if (langs == lang) return it; it.recycle(); api = null }
        val t = TessBaseAPI(); if (!t.init(dataDir(ctx).path, lang, TessBaseAPI.OEM_LSTM_ONLY)) { t.recycle(); throw Unavailable() }
        t.pageSegMode = TessBaseAPI.PageSegMode.PSM_AUTO; t.setVariable("preserve_interword_spaces", "0")
        api = t; langs = lang; return t
    }

    private val watch = java.util.concurrent.Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "ocr-watch").apply { isDaemon = true } }
    /**
     * Reads the text in an upright page picture; [lang] like "tur+eng", "tur" or "eng". A picture without real text (a photo,
     * a pattern) can keep the engine busy for long: after [limitMs] it is stopped and the page keeps what was found.
     */
    @Synchronized fun read(ctx: Context, bmp: Bitmap, lang: String = LANGS, limitMs: Long = 180_000): Page {
        val t = engine(ctx, lang); busy = t
        val guard = watch.schedule({ try { t.stop() } catch (_: Throwable) { } }, limitMs, java.util.concurrent.TimeUnit.MILLISECONDS)
        try {
            t.setImage(bmp)
            t.getHOCRText(0)                                // recognises with the engine's progress monitor, so stop() can interrupt it
            val text = t.utF8Text ?: ""                     // the result of that recognition (not run again)
            val words = ArrayList<Word>()
            t.resultIterator?.let { it ->
                try {
                    it.begin(); val level = TessBaseAPI.PageIteratorLevel.RIL_WORD
                    do {
                        val w = it.getUTF8Text(level)?.trim() ?: continue; val c = it.confidence(level); val r = it.getBoundingRect(level)
                        if (w.isNotEmpty() && c > 35f && r.width() > 0 && r.height() > 0) words.add(Word(w, r.left, r.top, r.right, r.bottom, c))
                    } while (it.next(level))
                } finally { it.delete() }
            }
            t.clear()
            return Page(clean(text), words, bmp.width, bmp.height)
        } finally { guard.cancel(false); busy = null }
    }
    /** interrupts the page being read (it returns what it has, usually nothing) */
    fun stop() { try { busy?.stop() } catch (_: Throwable) { } }
    /** the same tidying the web OCR did: runs of spaces become one, at most one blank line */
    fun clean(s: String) = s.replace(Regex("[ \\t]+"), " ").replace(Regex("\\n{3,}"), "\n\n").trim()

    @Synchronized fun close() { try { api?.recycle() } catch (_: Throwable) { }; api = null; langs = "" }
}
