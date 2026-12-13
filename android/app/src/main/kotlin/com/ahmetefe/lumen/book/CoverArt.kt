package com.ahmetefe.lumen.book

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import java.text.BreakIterator
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The binding of the closed book, drawn once per book on the phone: leather in one of five colours (picked from the book's
 * id, so a book always wears the same one), a gold-foil frame, the Pagae mark, and the title fitted into its box whatever its
 * length or script; on the back, the maker's note. Each side is two pictures: the colours, and a mask for the shader
 * (red = gold foil, green = height of the leather grain). The same design as the web reader's cover.
 */
class CoverArt(val front: Side, val back: Side, val color: DoubleArray, val w: Int, val h: Int) {
    class Side(val albedo: Bitmap, val mask: Bitmap)
    fun recycle() { for (s in listOf(front, back)) { s.albedo.recycle(); s.mask.recycle() } }

    class Fit(val size: Float, val lines: List<String>, val lineH: Float)

    companion object {
        private val LEATHERS = arrayOf(0x16203f to 0x0d1430, 0x3a1218 to 0x240a0f, 0x12322b to 0x0a211c, 0x2a2230 to 0x18131d, 0x1d2a36 to 0x101a23)
        fun hash(s: String): Int { var h = 2166136261L.toInt(); for (ch in s) { h = h xor ch.code; h *= 16777619 }; return h }
        fun palette(key: String) = LEATHERS[(hash(key).toUInt() % LEATHERS.size.toUInt()).toInt()]

        private val CJK = Regex("[⺀-鿿가-힯豈-﫿＀-￯]"); private val RTL = Regex("[֐-ࣿיִ-﷿ﹰ-ﻼ]")
        fun graphemes(w: String): List<String> { val it = BreakIterator.getCharacterInstance(); it.setText(w); val out = ArrayList<String>(); var a = it.first(); var b = it.next(); while (b != BreakIterator.DONE) { out.add(w.substring(a, b)); a = b; b = it.next() }; return out }
        private class Tok(val t: String, val sp: Boolean)
        private fun tokens(text: String): List<Tok> { val out = ArrayList<Tok>(); for (w in text.trim().split(Regex("\\s+"))) { if (w.isEmpty()) continue
            if (CJK.containsMatchIn(w)) graphemes(w).forEachIndexed { i, ch -> out.add(Tok(ch, i == 0 && out.isNotEmpty())) } else out.add(Tok(w, out.isNotEmpty())) }; return out }
        private fun layout(measure: (String) -> Float, toks: List<Tok>, maxW: Float, allowBreak: Boolean): List<String>? {
            val lines = ArrayList<String>(); var line = ""
            for (k in toks) {
                val cand = if (line.isNotEmpty()) line + (if (k.sp) " " else "") + k.t else k.t
                if (measure(cand) <= maxW) { line = cand; continue }
                if (line.isNotEmpty()) lines.add(line); line = ""
                if (measure(k.t) <= maxW) { line = k.t; continue }
                if (!allowBreak) return null                                   // a single word is wider than the box at this size
                var part = ""; for (ch in graphemes(k.t)) { if (part.isNotEmpty() && measure("$part$ch-") > maxW) { lines.add(part + if (part.last().isLetter() && !RTL.containsMatchIn(part)) "-" else ""); part = ch } else part += ch }; line = part
            }
            if (line.isNotEmpty()) lines.add(line); return lines
        }
        /**
         * Fits [text] into a box [w] x [h]. Order of preference: wrap at spaces at the largest size; smaller type, still breaking
         * only at spaces; the smallest size with long words broken; an ellipsis. Type is only ever scaled, never squeezed. Scripts
         * written without spaces may break between any two characters. Lines are then evened out. [measure] gives a line's width at a size.
         */
        fun fitText(text: String, maxSize: Int, minSize: Int, lh: Float, w: Float, h: Float, measure: (String, Float) -> Float): Fit {
            val toks = tokens(text); val step = max(1, (maxSize * 0.045f).roundToInt()); var best: Fit? = null
            fun tryAt(size: Int, allowBreak: Boolean): Fit? { val r = layout({ measure(it, size.toFloat()) }, toks, w, allowBreak) ?: return null; return if (r.size * size * lh <= h) Fit(size.toFloat(), r, size * lh) else null }
            var size = maxSize; while (size >= minSize && best == null) { best = tryAt(size, false); size -= step }
            size = (minSize * 1.25f).roundToInt(); while (size >= minSize && best == null) { best = tryAt(size, true); size -= step }
            if (best == null) {
                val m = { s: String -> measure(s, minSize.toFloat()) }; val r = layout(m, toks, w, true) ?: emptyList(); val n = max(1, floor(h / (minSize * lh)).toInt()); val lines = ArrayList(r.take(n))
                if (r.size > n) { var last = lines[n - 1]; while (last.length > 1 && m("$last…") > w) last = graphemes(last).dropLast(1).joinToString(""); lines[n - 1] = "$last…" }
                best = Fit(minSize.toFloat(), lines, minSize * lh)
            }
            var b = best!!
            if (b.lines.size > 1 && !b.lines.last().endsWith("…")) {                 // the narrowest box that still gives the same number of lines
                var lo = w * 0.45f; var hi = w; val n = b.lines.size; var lines = b.lines
                repeat(9) { val mid = (lo + hi) / 2; val r = layout({ measure(it, b.size) }, toks, mid, false); if (r != null && r.size <= n) { hi = mid; lines = r } else lo = mid }
                b = Fit(b.size, lines, b.lineH)
            }
            return b
        }

        /** draws both sides; [aspect] is the cover's width / height. Call from a worker thread. */
        fun make(ctx: Context, title: String, id: String, aspect: Double, made: String, care: String, version: String): CoverArt {
            val h = 1280; val w = max(480, (h * aspect).roundToInt()); val pal = palette(id.ifEmpty { title }); val n = w * h
            val logo = try { ctx.assets.open("img/logo-mono.png").use { BitmapFactory.decodeStream(it) } } catch (_: Exception) { null }
            // leather grain: soft noise at two scales
            val grainB = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); run {
                val g = Canvas(grainB); g.drawColor(Color.rgb(128, 128, 128)); val p = Paint(Paint.FILTER_BITMAP_FLAG)
                for ((s, a) in listOf(5 to 0.5f, 2 to 0.35f)) { val nw = (w + s - 1) / s; val nh = (h + s - 1) / s; val px = IntArray(nw * nh); var seed = hash(title + s)
                    for (i in px.indices) { seed = seed * 1664525 + 1013904223; val v = seed ushr 24; px[i] = Color.rgb(v, v, v) }
                    val nb = Bitmap.createBitmap(px, nw, nh, Bitmap.Config.ARGB_8888); p.alpha = (a * 255).toInt(); g.drawBitmap(nb, null, RectF(0f, 0f, w.toFloat(), h.toFloat()), p); nb.recycle() } }
            val grain = IntArray(n); grainB.getPixels(grain, 0, w, 0, 0, w, h); grainB.recycle()
            val serifBold = Typeface.create(Typeface.SERIF, Typeface.BOLD); val serifItalic = Typeface.create(Typeface.SERIF, Typeface.ITALIC); val serif = Typeface.SERIF

            fun side(back: Boolean): Side {
                val alb = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); val a = Canvas(alb); val foil = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); val f = Canvas(foil)
                val fw = w.toFloat(); val fh = h.toFloat(); val paint = Paint(Paint.ANTI_ALIAS_FLAG)
                paint.shader = LinearGradient(0f, 0f, fw, fh, 0xFF000000.toInt() or pal.first, 0xFF000000.toInt() or pal.second, Shader.TileMode.CLAMP); a.drawRect(0f, 0f, fw, fh, paint)
                val sp = if (back) fw - fw * 0.075f else fw * 0.075f                                       // hinge groove next to the spine
                paint.shader = LinearGradient(sp - fw * 0.02f, 0f, sp + fw * 0.02f, 0f, intArrayOf(0, 0x6B000000, 0), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP); a.drawRect(sp - fw * 0.02f, 0f, sp + fw * 0.02f, fh, paint); paint.shader = null
                f.drawColor(Color.BLACK); val white = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply { color = Color.WHITE; textAlign = Paint.Align.CENTER }
                val x0 = if (back) fw * 0.07f else fw * 0.13f; val x1 = if (back) fw * 0.87f else fw * 0.93f; val cx = (x0 + x1) / 2; val m = fh * 0.055f
                white.style = Paint.Style.STROKE; white.strokeWidth = fh * 0.0042f; f.drawRect(x0, m, x1, fh - m, white); white.strokeWidth = fh * 0.0016f; f.drawRect(x0 + fh * 0.012f, m + fh * 0.012f, x1 - fh * 0.012f, fh - m - fh * 0.012f, white)
                white.style = Paint.Style.FILL
                for ((px, py) in listOf(x0 to m, x1 to m, x0 to fh - m, x1 to fh - m)) f.drawCircle(px + (if (px == x0) 1 else -1) * fh * 0.03f, py + (if (py == m) 1 else -1) * fh * 0.03f, fh * 0.006f, white)
                // on wide (landscape) books the width alone made the logo tall enough to cover the PAGAE line: it is also kept within a height
                fun logoAt(width0: Float, cy: Float, maxH: Float = fh * 0.2f) { if (logo != null) { val width = min(width0, maxH * logo.width / logo.height); val lh = width * logo.height / logo.width; f.drawBitmap(logo, null, RectF(cx - width / 2, cy - lh / 2, cx + width / 2, cy + lh / 2), Paint(Paint.FILTER_BITMAP_FLAG)) } }
                fun rule(half: Float, y: Float) = f.drawRect(cx - half, y, cx + half, y + fh * 0.0022f, white)
                fun wrap(text: String, maxW: Float, maxLines: Int): List<String> { val out = ArrayList<String>(); var line = ""
                    for (wd in text.split(Regex("\\s+"))) { val t = if (line.isNotEmpty()) "$line $wd" else wd; if (white.measureText(t) > maxW && line.isNotEmpty()) { out.add(line); line = wd } else line = t }
                    if (line.isNotEmpty()) out.add(line); return if (out.size > maxLines) out.take(maxLines - 1) + (out[maxLines - 1].dropLast(2) + "…") else out }
                if (!back) {
                    logoAt((x1 - x0) * 0.46f, fh * 0.19f, fh * 0.2f)
                    white.typeface = serifBold; white.textSize = (fh * 0.03f).roundToInt().toFloat(); white.letterSpacing = 0.014f / 0.03f; f.drawText("PAGAE", cx + fh * 0.007f, fh * 0.32f, white); white.letterSpacing = 0f
                    rule(fw * 0.12f, fh * 0.36f)
                    val fit = fitText(title.replace(Regex("_+"), " "), (fh * 0.06f).roundToInt(), (fh * 0.024f).roundToInt(), 1.24f, (x1 - x0) * 0.82f, fh * 0.40f) { s, size -> white.textSize = size; white.measureText(s) }
                    white.textSize = fit.size; val fm = white.fontMetrics; val block = (fit.lines.size - 1) * fit.lineH + (fm.descent - fm.ascent); var y = fh * 0.585f - block / 2 - fm.ascent; for (ln in fit.lines) { f.drawText(ln, cx, y, white); y += fit.lineH }
                    rule(fw * 0.05f, fh * 0.86f); white.typeface = serifItalic; white.textSize = (fh * 0.022f).roundToInt().toFloat(); f.drawText("Read · Understand · Create", cx, fh * 0.9f, white)
                } else {
                    logoAt((x1 - x0) * 0.26f, fh * 0.36f, fh * 0.14f); rule(fw * 0.08f, fh * 0.46f)
                    white.typeface = serifBold; white.textSize = (fh * 0.034f).roundToInt().toFloat(); var y = fh * 0.54f; for (ln in wrap(made, (x1 - x0) * 0.8f, 2)) { f.drawText(ln, cx, y, white); y += fh * 0.044f }
                    white.typeface = serifItalic; white.textSize = (fh * 0.024f).roundToInt().toFloat(); y += fh * 0.012f; for (ln in wrap(care, (x1 - x0) * 0.78f, 3)) { f.drawText(ln, cx, y, white); y += fh * 0.034f }
                    white.typeface = serif; white.textSize = (fh * 0.02f).roundToInt().toFloat(); f.drawText("Pagae · $version", cx, fh * 0.88f, white)
                }
                // gold in the colours too (screened over the leather), and the foil pressed slightly into the grain (mask: red foil, green height)
                val fo = IntArray(n); foil.getPixels(fo, 0, w, 0, 0, w, h); val al = IntArray(n); alb.getPixels(al, 0, w, 0, 0, w, h)
                for (i in 0 until n) {
                    val v = (fo[i] shr 16) and 255; val c = al[i]
                    if (v > 0) { val tr = v * 0xC9 / 255; val tg = v * 0x96 / 255; val tb = v * 0x3C / 255
                        val r = 255 - (255 - ((c shr 16) and 255)) * (255 - tr) / 255; val g = 255 - (255 - ((c shr 8) and 255)) * (255 - tg) / 255; val b = 255 - (255 - (c and 255)) * (255 - tb) / 255
                        al[i] = 0xFF000000.toInt() or (r shl 16) or (g shl 8) or b }
                    fo[i] = 0xFF000000.toInt() or (v shl 16) or (max(0, ((grain[i] shr 16) and 255) - v / 4) shl 8)
                }
                alb.setPixels(al, 0, w, 0, 0, w, h); foil.setPixels(fo, 0, w, 0, 0, w, h); return Side(alb, foil)
            }
            val art = CoverArt(side(false), side(true), doubleArrayOf(((pal.first shr 16) and 255) / 255.0, ((pal.first shr 8) and 255) / 255.0, (pal.first and 255) / 255.0), w, h)
            logo?.recycle(); return art
        }
    }
}
