package com.ahmetefe.lumen.office

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.text.Layout
import android.text.SpannableStringBuilder
import android.text.StaticLayout
import android.text.TextPaint
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.text.style.SubscriptSpan
import android.text.style.SuperscriptSpan
import android.text.style.UnderlineSpan
import android.text.style.RelativeSizeSpan
import android.text.style.ForegroundColorSpan
import java.io.File
import kotlin.math.max
import kotlin.math.min

/**
 * Drawing Office documents with the platform's graphics: a slide on any canvas (the screen, a thumbnail, a PDF page - one
 * renderer for all), and the PDF export of documents, workbooks and presentations (simplified layouts, the original file is
 * not changed).
 */
object OfficeDraw {
    private fun parse(c: String, d: Int) = try { if (c.isEmpty()) d else Color.parseColor(c) } catch (_: Exception) { d }
    fun picture(z: OfficeZip, path: String, maxSide: Int): Bitmap? = try {
        val b = z.bytes(path, 40L shl 20) ?: return null; val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }; BitmapFactory.decodeByteArray(b, 0, b.size, o)
        var s = 1; while (max(o.outWidth, o.outHeight) / (s * 2) >= maxSide) s *= 2
        BitmapFactory.decodeByteArray(b, 0, b.size, BitmapFactory.Options().apply { inSampleSize = s })
    } catch (_: Throwable) { null }

    /** a slide into the rectangle 0,0,w,h of [c]; [pics] gives the pictures (decoded once by the caller) */
    fun slide(c: Canvas, p: OfficePptx, s: OfficePptx.Slide, w: Float, h: Float, pics: (String) -> Bitmap?) {
        val k = min(w / p.W.toFloat(), h / p.H.toFloat()); c.save(); c.clipRect(0f, 0f, p.W * k, p.H * k)
        c.drawColor(parse(s.bg, Color.WHITE))
        val fill = Paint(Paint.ANTI_ALIAS_FLAG)
        for (it in s.items) {
            val b = it.box; if (b.w.isNaN() || b.h.isNaN()) continue
            val r = RectF((b.x * k).toFloat(), (b.y * k).toFloat(), ((b.x + b.w) * k).toFloat(), ((b.y + b.h) * k).toFloat())
            c.save(); if (b.rot != 0.0) c.rotate(b.rot.toFloat(), r.centerX(), r.centerY())
            when (it) {
                is OfficePptx.Pic -> pics(it.path)?.let { bmp -> c.drawBitmap(bmp, null, r, Paint(Paint.FILTER_BITMAP_FLAG)) }
                is OfficePptx.TextBox -> {
                    if (it.fill.isNotEmpty()) { fill.color = parse(it.fill, Color.TRANSPARENT); c.drawRect(r, fill) }
                    val ssb = SpannableStringBuilder(); var align = Layout.Alignment.ALIGN_NORMAL
                    for ((pi, para) in it.paras.withIndex()) {
                        if (pi > 0) ssb.append('\n'); val start = ssb.length
                        if (para.lvl > 0) ssb.append("    ".repeat(para.lvl)); if (para.bul || (it.body && !para.noBul && para.text.isNotBlank())) ssb.append("• ")   // body placeholders take their bullets from the slide master
                        for (run in para.runs) { val a = ssb.length; ssb.append(run.t); val e = ssb.length; if (e == a) continue
                            val size = if (run.sz > 0) run.sz else it.def.toDouble(); ssb.setSpan(RelativeSizeSpan((size / it.def).toFloat()), a, e, 0)
                            if (run.b == true && run.i == true) ssb.setSpan(StyleSpan(Typeface.BOLD_ITALIC), a, e, 0) else if (run.b == true) ssb.setSpan(StyleSpan(Typeface.BOLD), a, e, 0) else if (run.i == true) ssb.setSpan(StyleSpan(Typeface.ITALIC), a, e, 0)
                            if (run.c.isNotEmpty()) ssb.setSpan(ForegroundColorSpan(parse(run.c, Color.BLACK)), a, e, 0) }
                        if (pi == 0) align = when (para.algn) { "ctr" -> Layout.Alignment.ALIGN_CENTER; "r" -> Layout.Alignment.ALIGN_OPPOSITE; else -> if (it.title && para.algn == null) Layout.Alignment.ALIGN_NORMAL else Layout.Alignment.ALIGN_NORMAL }
                        if (ssb.length == start) ssb.append(' ')
                    }
                    if (ssb.isNotBlank()) {
                        val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = if (s.bg.isNotEmpty() && luminance(parse(s.bg, Color.WHITE)) < 0.4) Color.WHITE else Color.rgb(29, 31, 36); textSize = it.def * 12700f * k; if (it.title) typeface = Typeface.DEFAULT_BOLD }
                        val lw = max(1, r.width().toInt()); var lay = StaticLayout(ssb, tp, lw, align, 1.05f, 0f, false)
                        while (lay.height > r.height() * 1.15f && tp.textSize > 4f) { tp.textSize *= 0.9f; lay = StaticLayout(ssb, tp, lw, align, 1.05f, 0f, false) }   // shrink to fit, as PowerPoint's autofit
                        c.translate(r.left, r.top + (if (it.title) max(0f, (r.height() - lay.height) / 2) else 0f)); lay.draw(c)
                    }
                }
            }
            c.restore()
        }
        c.restore()
    }
    private fun luminance(c: Int) = (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255

    // ---- PDF export ------------------------------------------------------------------------------------------------------
    /** every slide as a page of its own size */
    fun pptxPdf(z: OfficeZip, p: OfficePptx, out: File, cancelled: () -> Boolean) {
        val pdf = PdfDocument(); val cache = HashMap<String, Bitmap?>()
        try { val pw = (p.W / 12700.0).toInt(); val ph = (p.H / 12700.0).toInt()
            for ((i, s) in p.slides.withIndex()) { if (cancelled()) throw InterruptedException()
                val page = pdf.startPage(PdfDocument.PageInfo.Builder(pw, ph, i + 1).create()); slide(page.canvas, p, s, pw.toFloat(), ph.toFloat()) { path -> cache.getOrPut(path) { picture(z, path, 1600) } }; pdf.finishPage(page) }
            out.outputStream().use { pdf.writeTo(it) } } finally { pdf.close() }
    }
    /** a document on A4 pages: headings, styled paragraphs, list items, tables as rows, pictures */
    fun docxPdf(z: OfficeZip, d: OfficeDocx, out: File, cancelled: () -> Boolean) {
        val W = 595; val H = 842; val M = 54f; val pdf = PdfDocument(); var pageNo = 0; var page: PdfDocument.Page? = null; var y = M
        fun newPage() { page?.let { pdf.finishPage(it) }; page = pdf.startPage(PdfDocument.PageInfo.Builder(W, H, ++pageNo).create()); y = M }
        fun need(h: Float) { if (page == null || y + h > H - M) newPage() }
        fun text(ssb: CharSequence, size: Float, bold: Boolean, indent: Float = 0f, gapAfter: Float = 6f) {
            val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(29, 31, 36); textSize = size; typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.SERIF }
            val lay = StaticLayout(ssb, tp, (W - 2 * M - indent).toInt(), Layout.Alignment.ALIGN_NORMAL, 1.15f, 0f, false); var line = 0
            while (line < lay.lineCount) { need(lay.getLineBottom(line) - lay.getLineTop(line).toFloat()); val c = page!!.canvas
                var last = line; while (last + 1 < lay.lineCount && y + (lay.getLineBottom(last + 1) - lay.getLineTop(line)) <= H - M) last++
                c.save(); c.translate(M + indent, y - lay.getLineTop(line)); c.clipRect(0f, lay.getLineTop(line).toFloat(), W.toFloat(), lay.getLineBottom(last).toFloat()); lay.draw(c); c.restore()
                y += (lay.getLineBottom(last) - lay.getLineTop(line)).toFloat(); line = last + 1 }
            y += gapAfter
        }
        fun runs(rs: List<OfficeDocx.Run>): CharSequence { val ssb = SpannableStringBuilder()
            for (r in rs) { val a = ssb.length; ssb.append(r.t); val e = ssb.length; if (e == a) continue
                if (r.b && r.i) ssb.setSpan(StyleSpan(Typeface.BOLD_ITALIC), a, e, 0) else if (r.b) ssb.setSpan(StyleSpan(Typeface.BOLD), a, e, 0) else if (r.i) ssb.setSpan(StyleSpan(Typeface.ITALIC), a, e, 0)
                if (r.u || r.link != null) ssb.setSpan(UnderlineSpan(), a, e, 0); if (r.s) ssb.setSpan(StrikethroughSpan(), a, e, 0); if (r.sup) ssb.setSpan(SuperscriptSpan(), a, e, 0); if (r.sub) ssb.setSpan(SubscriptSpan(), a, e, 0) }
            return ssb }
        try {
            for (b in d.blocks) { if (cancelled()) throw InterruptedException()
                when (b) {
                    is OfficeDocx.Heading -> { y += 6f; text(runs(b.runs), floatArrayOf(22f, 18f, 15f, 13f, 12f, 11f)[b.level - 1], true, gapAfter = 8f) }
                    is OfficeDocx.Para -> text(runs(b.runs), 11f, false)
                    is OfficeDocx.Item -> text(SpannableStringBuilder(b.label + "  ").append(runs(b.runs)), 11f, false, 14f + 14f * b.level, 3f)
                    is OfficeDocx.Table -> { for (row in b.rows) text(row.joinToString("   |   ") { c -> c.joinToString(" ") { OfficeDocx.textOf(it) }.trim() }, 10f, false, gapAfter = 2f); y += 6f }
                    is OfficeDocx.Picture -> picture(z, b.path, 1400)?.let { bmp -> val maxW = W - 2 * M; var dw = if (b.w > 0) b.w / 12700f else bmp.width * 0.75f; var dh = if (b.h > 0) b.h / 12700f else bmp.height * 0.75f
                        if (dw > maxW) { dh *= maxW / dw; dw = maxW }; if (dh > H - 2 * M) { dw *= (H - 2 * M) / dh; dh = H - 2 * M }; need(dh); page!!.canvas.drawBitmap(bmp, null, RectF(M, y, M + dw, y + dh), Paint(Paint.FILTER_BITMAP_FLAG)); y += dh + 8f; bmp.recycle() }
                    OfficeDocx.PageBreak -> if (page != null && y > M) newPage()
                }
            }
            if (page == null) newPage(); page?.let { pdf.finishPage(it) }; page = null
            out.outputStream().use { pdf.writeTo(it) }
        } finally { pdf.close() }
    }
    /** a sheet as a simple grid on A4 landscape pages (columns that do not fit go on to further pages to the right) */
    fun xlsxPdf(x: OfficeXlsx, sheet: Int, out: File, cancelled: () -> Boolean) {
        val s = x.sheets[sheet]; val W = 842; val H = 595; val M = 36f; val rowH = 16f
        val tp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 9f; color = Color.rgb(29, 31, 36) }; val head = TextPaint(tp).apply { typeface = Typeface.DEFAULT_BOLD; color = Color.rgb(90, 96, 110) }
        val widths = (0 until s.cols).map { c -> (s.rows.take(400).maxOfOrNull { r -> tp.measureText(r?.getOrNull(c) ?: "") } ?: 0f).coerceIn(30f, 180f) + 10f }
        val colPages = ArrayList<IntRange>(); var c0 = 0; while (c0 < s.cols) { var wsum = 40f; var c1 = c0; while (c1 < s.cols && (wsum + widths[c1] <= W - 2 * M || c1 == c0)) { wsum += widths[c1]; c1++ }; colPages.add(c0 until c1); c0 = c1 }
        if (colPages.isEmpty()) colPages.add(0 until 0)
        val last = s.rows.indexOfLast { it != null }.coerceAtLeast(0); val perPage = ((H - 2 * M) / rowH).toInt() - 1
        val pdf = PdfDocument(); var n = 0; val line = Paint().apply { color = Color.rgb(220, 222, 228); strokeWidth = 0.5f }
        try {
            for (rStart in 0..last step perPage) for (cols in colPages) { if (cancelled()) throw InterruptedException()
                val page = pdf.startPage(PdfDocument.PageInfo.Builder(W, H, ++n).create()); val c = page.canvas; var yy = M + rowH
                var xx = M + 40f; for (k in cols) { c.drawText(OfficeXlsx.colName(k), xx + 4f, yy - 4f, head); xx += widths[k] }
                for (r in rStart until minOf(last + 1, rStart + perPage)) { yy += rowH; c.drawText((r + 1).toString(), M, yy - 4f, head); xx = M + 40f
                    for (k in cols) { val v = s.cell(r, k); if (v.isNotEmpty()) { c.save(); c.clipRect(xx, yy - rowH, xx + widths[k] - 2f, yy); c.drawText(v, xx + 4f, yy - 4f, tp); c.restore() }; xx += widths[k] }
                    c.drawLine(M, yy, xx, yy, line) }
                pdf.finishPage(page) }
            out.outputStream().use { pdf.writeTo(it) }
        } finally { pdf.close() }
    }
}
