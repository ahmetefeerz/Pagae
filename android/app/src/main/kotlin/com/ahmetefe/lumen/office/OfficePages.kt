package com.ahmetefe.lumen.office

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.os.Build
import android.text.Layout
import android.text.SpannableStringBuilder
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.text.style.SubscriptSpan
import android.text.style.SuperscriptSpan
import android.text.style.UnderlineSpan
import java.io.File
import kotlin.math.max
import kotlin.math.min

/**
 * Word, Excel and PowerPoint files laid out as Pagae pages: a PDF with real (selectable, searchable) text that the PDF viewer
 * zooms sharply and the 3D book turns like any book. Word becomes A4 pages (headings, justified paragraphs, hanging list
 * labels, ruled tables, pictures, page numbers); Excel a printable grid per sheet (column letters and row numbers on every
 * page, numbers right-aligned); PowerPoint one page per slide at the slide's own size. The original file is never changed.
 */
object OfficePages {
    /** bumped whenever the layout changes, so pages laid out by an older version are made again */
    const val VERSION = 2

    /** [fit]: small tables are drawn as large as their page allows. Only for files without marks: marks are kept by their place on the page. */
    fun render(file: File, kind: String, out: File, fit: Boolean = false, cancelled: () -> Boolean = { false }) {
        OfficeZip(file).use { z ->
            when (kind) {
                "docx" -> docx(z, OfficeDocx.read(z), out, cancelled)
                "xlsx" -> xlsx(OfficeXlsx.read(z), out, fit, cancelled)
                "pptx" -> OfficeDraw.pptxPdf(z, OfficePptx.read(z), out, cancelled)
                else -> throw IllegalArgumentException("not an Office file")
            }
        }
    }

    // ---- Word ------------------------------------------------------------------------------------------------------------
    private const val W = 595; private const val H = 842
    private const val ML = 64f; private const val MR = 64f; private const val MT = 66f; private const val MB = 72f
    private const val CW = W - ML - MR
    private val INK = Color.rgb(29, 31, 36); private val HEAD = Color.rgb(24, 34, 58); private val LINK = Color.rgb(37, 88, 196)
    private val RULE = Color.rgb(201, 206, 216); private val SHADE = Color.rgb(238, 241, 246); private val FOOT = Color.rgb(140, 146, 158)
    private const val BODY = 10.5f
    private val HSIZE = floatArrayOf(21f, 16.5f, 13.5f, 12f, 11f, 10.5f)

    private class Pager(val pdf: PdfDocument) {
        var page: PdfDocument.Page? = null; var n = 0; var y = MT
        val c: Canvas get() = page!!.canvas
        val room get() = H - MB - y
        fun ensure() { if (page == null) next() }
        fun next() { finish(); page = pdf.startPage(PdfDocument.PageInfo.Builder(W, H, ++n).create()); y = MT }
        fun need(h: Float) { ensure(); if (h > room && y > MT + 0.5f) next() }
        fun finish() { val p = page ?: return
            val fp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 8f; color = FOOT; textAlign = Paint.Align.CENTER }
            p.canvas.drawText(n.toString(), W / 2f, H - MB / 2f + 3f, fp); pdf.finishPage(p); page = null }
    }

    private fun paint(size: Float, bold: Boolean = false, color: Int = INK) = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
        textSize = size; this.color = color; typeface = if (bold) Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD) else Typeface.SANS_SERIF }

    /** Layout's break and justification constants are the same numbers LineBreaker (API 29) names, which lint asks for */
    @android.annotation.SuppressLint("WrongConstant")
    private fun layout(text: CharSequence, tp: TextPaint, width: Int, align: Layout.Alignment = Layout.Alignment.ALIGN_NORMAL, justify: Boolean = false, spacing: Float = 1.3f): StaticLayout {
        val b = StaticLayout.Builder.obtain(text, 0, text.length, tp, max(1, width)).setAlignment(align).setLineSpacing(0f, spacing).setIncludePad(false)
            .setBreakStrategy(Layout.BREAK_STRATEGY_HIGH_QUALITY).setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NORMAL)
        if (justify && Build.VERSION.SDK_INT >= 26) b.setJustificationMode(Layout.JUSTIFICATION_MODE_INTER_WORD)
        return b.build()
    }

    private fun spans(rs: List<OfficeDocx.Run>, bold: Boolean = false): CharSequence {
        val ssb = SpannableStringBuilder()
        for (r in rs) { val a = ssb.length; ssb.append(r.t.replace('\t', ' ')); val e = ssb.length; if (e == a) continue
            val b = r.b || bold
            if (b && r.i) ssb.setSpan(StyleSpan(Typeface.BOLD_ITALIC), a, e, 0) else if (b) ssb.setSpan(StyleSpan(Typeface.BOLD), a, e, 0) else if (r.i) ssb.setSpan(StyleSpan(Typeface.ITALIC), a, e, 0)
            if (r.link != null) { ssb.setSpan(ForegroundColorSpan(LINK), a, e, 0); ssb.setSpan(UnderlineSpan(), a, e, 0) } else if (r.u) ssb.setSpan(UnderlineSpan(), a, e, 0)
            if (r.s) ssb.setSpan(StrikethroughSpan(), a, e, 0)
            if (r.sup) { ssb.setSpan(SuperscriptSpan(), a, e, 0); ssb.setSpan(RelativeSizeSpan(0.72f), a, e, 0) }
            if (r.sub) { ssb.setSpan(SubscriptSpan(), a, e, 0); ssb.setSpan(RelativeSizeSpan(0.72f), a, e, 0) } }
        return ssb
    }

    /** a laid-out block of text placed line by line, continuing on the next page where it does not fit */
    private fun place(pg: Pager, lay: StaticLayout, x: Float) {
        var line = 0
        while (line < lay.lineCount) {
            pg.need((lay.getLineBottom(line) - lay.getLineTop(line)).toFloat())
            var last = line; while (last + 1 < lay.lineCount && lay.getLineBottom(last + 1) - lay.getLineTop(line) <= pg.room) last++
            val top = lay.getLineTop(line).toFloat(); val bottom = lay.getLineBottom(last).toFloat()
            pg.c.save(); pg.c.translate(x, pg.y - top); pg.c.clipRect(-2f, top, CW + 4f, bottom); lay.draw(pg.c); pg.c.restore()
            pg.y += bottom - top; line = last + 1
        }
    }

    private fun alignOf(a: String) = when (a) { "center" -> Layout.Alignment.ALIGN_CENTER; "right", "end" -> Layout.Alignment.ALIGN_OPPOSITE; else -> Layout.Alignment.ALIGN_NORMAL }

    fun docx(z: OfficeZip, d: OfficeDocx, out: File, cancelled: () -> Boolean) {
        val pdf = PdfDocument(); val pg = Pager(pdf); val body = paint(BODY)
        try {
            for (b in d.blocks) { if (cancelled()) throw InterruptedException()
                when (b) {
                    is OfficeDocx.Heading -> {
                        val lv = b.level.coerceIn(1, 6); val size = HSIZE[lv - 1]
                        val lay = layout(spans(b.runs), paint(size, true, HEAD), CW.toInt(), spacing = 1.15f)
                        val before = if (pg.page == null || pg.y <= MT + 0.5f) 0f else if (lv == 1) 16f else 11f
                        // a heading keeps at least two lines of what follows with it
                        pg.need(before + lay.height + BODY * 2.8f); pg.y += before
                        place(pg, lay, ML)
                        if (lv == 1) { val rp = Paint().apply { color = RULE; strokeWidth = 0.7f }; pg.c.drawLine(ML, pg.y + 3.5f, W - MR, pg.y + 3.5f, rp); pg.y += 6f }
                        pg.y += if (lv <= 2) 7f else 5f; continue
                    }
                    is OfficeDocx.Para -> { pg.ensure()
                        place(pg, layout(spans(b.runs), body, CW.toInt(), alignOf(b.align), justify = b.align == "both" || b.align == "distribute"), ML); pg.y += 7f }
                    is OfficeDocx.Item -> { pg.ensure()
                        val indent = 16f + 18f * b.level.coerceIn(0, 6); val lab = b.label.ifEmpty { "" }
                        val labW = if (lab.isEmpty()) 0f else max(body.measureText(lab) + 6f, 14f)
                        val lay = layout(spans(b.runs), body, (CW - indent - labW).toInt())
                        pg.need((lay.getLineBottom(0) - lay.getLineTop(0)).toFloat())
                        if (lab.isNotEmpty()) pg.c.drawText(lab, ML + indent, pg.y - lay.getLineTop(0) + lay.getLineBaseline(0), body)
                        place(pg, lay, ML + indent + labW); pg.y += 3.5f }
                    is OfficeDocx.Table -> { pg.ensure(); table(pg, b); pg.y += 9f }
                    is OfficeDocx.Picture -> OfficeDraw.picture(z, b.path, 1600)?.let { bmp ->
                        var dw = if (b.w > 0) b.w / 12700f else bmp.width * 0.75f; var dh = if (b.h > 0) b.h / 12700f else bmp.height * 0.75f
                        val maxH = (H - MT - MB) * 0.7f
                        if (dw > CW) { dh *= CW / dw; dw = CW.toFloat() }; if (dh > maxH) { dw *= maxH / dh; dh = maxH }
                        pg.need(dh); val x = ML + (CW - dw) / 2f
                        pg.c.drawBitmap(bmp, null, RectF(x, pg.y, x + dw, pg.y + dh), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)); pg.y += dh + 9f; bmp.recycle() }
                    OfficeDocx.PageBreak -> if (pg.page != null && pg.y > MT + 0.5f) pg.next()
                }
            }
            pg.ensure(); pg.finish()
            out.outputStream().use { pdf.writeTo(it) }
        } finally { pdf.close() }
    }

    /** a cell's blocks as one piece of styled text (paragraphs on their own lines; pictures and deeper tables as their text) */
    private fun cellText(blocks: List<OfficeDocx.Block>, header: Boolean): CharSequence {
        val ssb = SpannableStringBuilder()
        for (b in blocks) { val part: CharSequence = when (b) {
                is OfficeDocx.Heading -> spans(b.runs, true); is OfficeDocx.Para -> spans(b.runs, header)
                is OfficeDocx.Item -> SpannableStringBuilder(if (b.label.isNotEmpty()) b.label + " " else "").append(spans(b.runs, header))
                is OfficeDocx.Table -> OfficeDocx.textOf(b); else -> "" }
            if (part.isEmpty()) continue; if (ssb.isNotEmpty()) ssb.append('\n'); ssb.append(part) }
        return ssb
    }

    private fun table(pg: Pager, t: OfficeDocx.Table) {
        val rows = t.rows.filter { it.isNotEmpty() }; if (rows.isEmpty()) return
        val cols = rows.maxOf { it.size }; val pad = 5f; val tp = paint(9.5f)
        val texts = rows.mapIndexed { ri, r -> List(cols) { ci -> cellText(r.getOrNull(ci) ?: emptyList(), ri == 0 && rows.size > 1) } }
        // column widths: what each column's text wants on one line, at least its longest word, fitted to the page
        val want = FloatArray(cols); val least = FloatArray(cols)
        for (r in texts) for (ci in 0 until cols) { val s = r[ci].toString()
            for (ln in s.split('\n')) want[ci] = max(want[ci], min(tp.measureText(ln), 260f) + 2 * pad)
            for (w in s.split(Regex("\\s+"))) least[ci] = max(least[ci], min(tp.measureText(w), 120f) + 2 * pad) }
        for (ci in 0 until cols) { want[ci] = max(want[ci], 30f); least[ci] = max(min(least[ci], want[ci]), 30f) }
        val widths = FloatArray(cols); val sumWant = want.sum()
        if (sumWant <= CW) for (ci in 0 until cols) widths[ci] = want[ci] * CW / sumWant
        else { val sumLeast = least.sum()
            if (sumLeast >= CW) for (ci in 0 until cols) widths[ci] = least[ci] * CW / sumLeast
            else { val extra = CW - sumLeast; val give = (sumWant - sumLeast).coerceAtLeast(1f); for (ci in 0 until cols) widths[ci] = least[ci] + extra * (want[ci] - least[ci]) / give } }
        val border = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = RULE; strokeWidth = 0.6f; style = Paint.Style.STROKE }
        val shade = Paint().apply { color = SHADE }
        val maxRow = H - MT - MB
        for ((ri, r) in texts.withIndex()) {
            val lays = r.mapIndexed { ci, s -> layout(s, tp, (widths[ci] - 2 * pad).toInt(), spacing = 1.2f) }
            val h = min((lays.maxOf { it.height } + 2 * pad), maxRow)
            pg.need(h); var x = ML; val y = pg.y
            if (ri == 0 && rows.size > 1) pg.c.drawRect(ML, y, ML + CW, y + h, shade)
            for (ci in 0 until cols) {
                pg.c.save(); pg.c.clipRect(x, y, x + widths[ci], y + h); pg.c.translate(x + pad, y + pad); lays[ci].draw(pg.c); pg.c.restore()
                pg.c.drawRect(x, y, x + widths[ci], y + h, border); x += widths[ci]
            }
            pg.y += h
        }
    }

    // ---- Excel -----------------------------------------------------------------------------------------------------------
    fun xlsx(x: OfficeXlsx, out: File, fit: Boolean, cancelled: () -> Boolean) {
        val PW = 842; val PH = 595; val M = 30f; val rowH = 15f; val headH = 16f; val numW = 34f; val pad = 4f
        val tp = paint(8.5f); val bold = paint(8.5f, true); val head = paint(8f, true, Color.rgb(96, 102, 116)); val title = paint(11f, true, HEAD)
        val grid = Paint().apply { color = Color.rgb(226, 229, 235); strokeWidth = 0.5f }; val band = Paint().apply { color = Color.rgb(242, 244, 248) }; val zebra = Paint().apply { color = Color.rgb(250, 251, 252) }
        val foot = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 7.5f; color = FOOT; textAlign = Paint.Align.RIGHT }
        val num = Regex("^-?[\\d.,]+%?$")
        val pdf = PdfDocument(); var n = 0
        try {
            for (s in x.sheets) {
                val last = s.rows.indexOfLast { it != null && it.any { v -> !v.isNullOrEmpty() } }
                val cols = s.cols.coerceAtLeast(1)
                val widths = FloatArray(cols) { c -> ((0..minOf(last, 500)).maxOfOrNull { r -> tp.measureText(s.cell(r, c)) } ?: 0f).coerceIn(28f, 220f) + 2 * pad }
                val firstBold = last >= 1 && (0 until cols).count { s.cell(0, it).isNotEmpty() } >= 2 && (0 until cols).all { s.cell(0, it).let { v -> v.isEmpty() || !num.matches(v) } }
                val colPages = ArrayList<IntRange>(); var c0 = 0
                while (c0 < cols) { var w = numW; var c1 = c0; while (c1 < cols && (w + widths[c1] <= PW - 2 * M || c1 == c0)) { w += widths[c1]; c1++ }; colPages.add(c0 until c1); c0 = c1 }
                val top = M + 22f; val room = PH - top - M - 10f
                // a table that is narrower than the page is drawn larger, up to its width (and, when it has few rows, its height): 8.5 pt on a phone is not readable
                val k = if (!fit || colPages.size > 1) 1f else { val kw = (PW - 2 * M) / (numW + widths.sum()); val kh = room / (headH + rowH * (max(last, 0) + 1)); (if (kh >= 1f) minOf(kw, kh) else kw).coerceIn(1f, 2.4f) }
                val perPage = ((room / k - headH) / rowH).toInt().coerceAtLeast(1)
                val rowsAll = (0..max(last, 0)).toList()
                for (chunk in rowsAll.chunked(perPage)) for ((cp, range) in colPages.withIndex()) { if (cancelled()) throw InterruptedException()
                    val page = pdf.startPage(PdfDocument.PageInfo.Builder(PW, PH, ++n).create()); val c = page.canvas
                    c.drawText(s.name + if (colPages.size > 1) "  ·  ${OfficeXlsx.colName(range.first)}–${OfficeXlsx.colName(range.last)}" else "", M, M + 11f, title)
                    c.save(); c.translate(M, top); c.scale(k, k); c.translate(-M, -top)
                    var xx = M + numW; val gw = numW + range.sumOf { widths[it].toDouble() }.toFloat()
                    c.drawRect(M, top, M + gw, top + headH, band)
                    for (k in range) { val label = OfficeXlsx.colName(k); c.drawText(label, xx + (widths[k] - head.measureText(label)) / 2f, top + headH - 5f, head); xx += widths[k] }
                    var yy = top + headH
                    for ((i, r) in chunk.withIndex()) {
                        if (i % 2 == 1) c.drawRect(M + numW, yy, M + gw, yy + rowH, zebra)
                        c.drawRect(M, yy, M + numW, yy + rowH, band); val rn = (r + 1).toString(); c.drawText(rn, M + numW - pad - head.measureText(rn), yy + rowH - 4.5f, head)
                        xx = M + numW
                        for (k in range) { val v = s.cell(r, k)
                            if (v.isNotEmpty()) { val p = if (r == 0 && firstBold) bold else tp; val avail = widths[k] - 2 * pad
                                val shown = TextUtils.ellipsize(v, p, avail, TextUtils.TruncateAt.END).toString(); val w = p.measureText(shown)
                                val tx = if (num.matches(v)) xx + widths[k] - pad - w else xx + pad
                                c.drawText(shown, tx, yy + rowH - 4.5f, p) }
                            xx += widths[k] }
                        yy += rowH; c.drawLine(M, yy, M + gw, yy, grid)
                    }
                    xx = M + numW; for (k in range) { c.drawLine(xx, top, xx, yy, grid); xx += widths[k] }; c.drawLine(xx, top, xx, yy, grid)
                    c.restore(); c.drawText(n.toString(), PW - M, PH - M / 2f, foot)
                    pdf.finishPage(page)
                }
            }
            if (n == 0) { val page = pdf.startPage(PdfDocument.PageInfo.Builder(PW, PH, 1).create()); pdf.finishPage(page) }
            out.outputStream().use { pdf.writeTo(it) }
        } finally { pdf.close() }
    }

}
