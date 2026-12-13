package com.ahmetefe.lumen.viewer

import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.interactive.documentnavigation.outline.PDOutlineNode
import java.io.File

/** a PDF's table of contents (its bookmarks), read with PdfBox: title, depth and the page each entry opens */
object PdfOutline {
    class Entry(val title: String, val level: Int, val page: Int)
    fun read(f: File): List<Entry> = try {
        PDDocument.load(f, MemoryUsageSetting.setupTempFileOnly()).use { d ->
            val out = ArrayList<Entry>()
            fun walk(n: PDOutlineNode, level: Int) { var c = n.firstChild; var guard = 0
                while (c != null && out.size < 5000 && guard++ < 5000) {
                    val page = try { c.findDestinationPage(d)?.let { d.pages.indexOf(it) } ?: -1 } catch (_: Exception) { -1 }
                    val t = (c.title ?: "").trim(); if (t.isNotEmpty()) out.add(Entry(t, level, page))
                    if (level < 8) walk(c, level + 1); c = c.nextSibling } }
            d.documentCatalog.documentOutline?.let { walk(it, 0) }; out
        }
    } catch (_: Throwable) { emptyList() }
}
