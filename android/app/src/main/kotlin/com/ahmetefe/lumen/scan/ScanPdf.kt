package com.ahmetefe.lumen.scan

import android.content.Context
import android.graphics.Bitmap
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.pdmodel.font.PDType0Font
import com.tom_roush.pdfbox.pdmodel.graphics.image.JPEGFactory
import com.tom_roush.pdfbox.pdmodel.graphics.state.RenderingMode
import com.tom_roush.pdfbox.util.Matrix
import java.io.File
import kotlin.math.max

/**
 * Builds a PDF from finished scan pages: each page is its picture (JPEG), with the recognised words laid over it as invisible
 * text exactly where they are on the picture, so the PDF can be searched, selected and read aloud like a typed one.
 * Each word is stretched to its box (font size from the box height, horizontal scaling to its width), so a selection covers
 * what you see.
 */
class ScanPdf(private val ctx: Context) : AutoCloseable {
    private val doc = PDDocument(MemoryUsageSetting.setupTempFileOnly())
    private val font by lazy { ctx.assets.open("vendor/fonts/DejaVuSans.ttf").use { PDType0Font.load(doc, it, true) } }
    var words = 0; private set
    val pages get() = doc.numberOfPages

    /** adds a page: the picture (JPEG at [quality]; black and white never above 0.8), and [ocr]'s words (null: picture only) */
    fun add(bmp: Bitmap, ocr: Ocr.Page?, bw: Boolean, quality: Float = 0.84f) {
        val ps = ScanCore.pageSize(bmp.width, bmp.height); val pw = ps[0]; val ph = ps[1]
        val page = PDPage(PDRectangle(pw, ph)); doc.addPage(page)
        val img = JPEGFactory.createFromImage(doc, bmp, if (bw) minOf(0.8f, quality) else quality)
        PDPageContentStream(doc, page).use { cs ->
            cs.drawImage(img, 0f, 0f, pw, ph)
            if (ocr != null && ocr.words.isNotEmpty()) {
                val s = pw / bmp.width
                cs.beginText(); cs.setRenderingMode(RenderingMode.NEITHER)
                for (w in ocr.words) {
                    val wpt = (w.r - w.l) * s; val hpt = (w.b - w.t) * s; if (wpt < 1f || hpt < 1f) continue
                    val base = try { font.getStringWidth(w.text) / 1000f } catch (_: Throwable) { 0f }; if (base <= 0f) continue   // a character the font does not have
                    val fs = max(2f, hpt / 1.16f); val stretch = (wpt / (base * fs) * 100f).coerceIn(10f, 1000f)
                    try {
                        cs.setFont(font, fs); cs.setHorizontalScaling(stretch)
                        cs.setTextMatrix(Matrix.getTranslateInstance(w.l * s, ph - w.b * s + hpt * 0.2f))
                        cs.showText(w.text); words++
                    } catch (_: Throwable) { }
                }
                cs.endText()
            }
        }
    }

    /** writes the PDF with a title */
    fun save(f: File, title: String) {
        doc.documentInformation.title = title; doc.documentInformation.producer = "Pagae"; doc.documentInformation.creator = "Pagae scanner"
        doc.save(f)
    }
    override fun close() { try { doc.close() } catch (_: Throwable) { } }
}
