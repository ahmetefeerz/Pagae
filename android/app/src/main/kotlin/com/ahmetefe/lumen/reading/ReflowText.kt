package com.ahmetefe.lumen.reading

import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import java.io.File
import kotlin.math.abs

/**
 * The text runs of each page for reading mode, read with PdfBox (every Android version): each word with its start, baseline,
 * width and font size in PDF points (y up, as pdf.js gives them), rotated text marked. Pages without text (scans) can take
 * recognised text instead.
 */
class ReflowText private constructor(private val doc: PDDocument) : AutoCloseable {
    val pageCount get() = doc.numberOfPages
    companion object { fun open(f: File): ReflowText? = try { ReflowText(PDDocument.load(f, MemoryUsageSetting.setupTempFileOnly())) } catch (_: Throwable) { null } }

    fun page(i: Int): ReflowCore.Page {
        val pg = doc.getPage(i); val box = pg.cropBox; val rot = pg.rotation % 180 != 0
        var W = (if (rot) box.height else box.width).toDouble(); var H = (if (rot) box.width else box.height).toDouble()
        val items = ArrayList<ReflowCore.Item>()
        try {
            val s = object : PDFTextStripper() {
                override fun writeString(text: String?, positions: MutableList<TextPosition>?) {
                    val ps = positions ?: return; if (ps.isEmpty()) return; val f = ps.first(); val l = ps.last()
                    if (f.pageWidth > 0) { W = f.pageWidth.toDouble(); H = f.pageHeight.toDouble() }
                    val str = ps.joinToString("") { it.unicode ?: "" }; if (str.isEmpty()) return
                    val fs = (f.fontSizeInPt.takeIf { it > 0 } ?: (f.heightDir * 1.4f)).toDouble().let { if (it <= 0) 10.0 else it }
                    val vertical = f.dir != 0f && abs(f.dir - 180f) > 1f
                    items.add(ReflowCore.Item(str, f.xDirAdj.toDouble(), H - f.yDirAdj.toDouble(), (l.xDirAdj + l.widthDirAdj - f.xDirAdj).toDouble().coerceAtLeast(0.0), fs, vertical))
                }
            }
            s.startPage = i + 1; s.endPage = i + 1; s.sortByPosition = false; s.suppressDuplicateOverlappingText = true; s.getText(doc)
        } catch (_: Throwable) { }
        return ReflowCore.extractPage(items, W, H)
    }
    override fun close() { try { doc.close() } catch (_: Throwable) { } }
}

/** a scanned page's recognised text as a page (one paragraph per blank-line block), so it goes through the same rebuilding */
fun ocrPage(text: String, W: Double = 595.0, H: Double = 842.0): ReflowCore.Page {
    val lines = ArrayList<ReflowCore.Line>(); var y = H * 0.9; val fs = 10.0
    for (block in text.split(Regex("\\n\\s*\\n"))) { val t = block.replace(Regex("\\s+"), " ").trim(); if (t.isEmpty()) continue
        val ln = ReflowCore.Line(y, fs, arrayListOf(ReflowCore.Item(t, 50.0, y, 400.0, fs))); ln.text = t; ln.x0 = 50.0; ln.x1 = 450.0; lines.add(ln); y -= fs * 4 }
    return ReflowCore.Page(lines.map { listOf(it) }, 1, Math.round(text.length / 5.8).toInt(), W, H)   // each block its own group: its own paragraph
}
