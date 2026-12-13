package com.ahmetefe.lumen.annot

import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import com.ahmetefe.lumen.book.Annot

/** paints the reader's marks onto a page w x h at the canvas origin, the way the web reader shows them (the 3D book's page textures and the native viewer share it) */
object AnnotPaint {
    fun paint(c: Canvas, list: List<Annot>, w: Float, h: Float, dark: Boolean) {
        val blend = PorterDuffXfermode(if (dark) PorterDuff.Mode.SCREEN else PorterDuff.Mode.MULTIPLY)
        for (a in list) when (a) {
            is Annot.Boxes -> { val p = Paint(Paint.ANTI_ALIAS_FLAG); p.color = a.color
                for (r in a.rects) { val l = r[0] * w; val t = r[1] * h; val rw = r[2] * w; val rh = r[3] * h; val line = maxOf(2f, h * 0.0016f)
                    when (a.kind) { "ul" -> c.drawRect(l, t + rh - line, l + rw, t + rh, p); "st" -> c.drawRect(l, t + rh * 0.55f - line / 2, l + rw, t + rh * 0.55f + line / 2, p)
                        else -> { p.xfermode = blend; p.color = wash(a.color, if (dark) 0.42f else 0.62f, dark); c.drawRoundRect(l, t, l + rw, t + rh, 2f, 2f, p); p.xfermode = null; p.color = a.color } } } }
            is Annot.Stroke -> { val path = try { androidx.core.graphics.PathParser.createPathFromPathData(a.d) } catch (_: Throwable) { null } ?: continue
                val k = w / 1000f; val m = Matrix(); m.setScale(k, k); path.transform(m)
                val p = Paint(Paint.ANTI_ALIAS_FLAG); p.style = Paint.Style.STROKE; p.color = a.color; p.alpha = (a.opacity * 255).toInt(); p.strokeWidth = a.width * k
                p.strokeCap = if (a.round) Paint.Cap.ROUND else Paint.Cap.BUTT; p.strokeJoin = Paint.Join.ROUND
                if (a.dash != null) p.pathEffect = DashPathEffect(floatArrayOf(a.dash[0] * k, a.dash[1] * k), 0f); if (a.marker) { p.xfermode = blend; p.color = wash(a.color, a.opacity, dark) }
                c.drawPath(path, p) }
            is Annot.Pin -> { val p = Paint(Paint.ANTI_ALIAS_FLAG); val r = h * 0.011f; p.color = 0x55000000; c.drawCircle(a.x * w + r * 0.15f, a.y * h + r * 0.25f, r * 1.1f, p); p.color = a.color; c.drawCircle(a.x * w, a.y * h, r, p)
                p.style = Paint.Style.STROKE; p.strokeWidth = r * 0.22f; p.color = 0xCC1B1B1F.toInt(); c.drawCircle(a.x * w, a.y * h, r, p) }
        }
    }
    /** a see-through tint as one opaque colour for multiply (light paper) or screen (dark paper) blending: [k] 0 leaves the page alone, 1 is the full colour */
    fun wash(color: Int, k: Float, dark: Boolean): Int {
        val r = (color shr 16) and 255; val g = (color shr 8) and 255; val b = color and 255
        val o = if (dark) intArrayOf((r * k).toInt(), (g * k).toInt(), (b * k).toInt()) else intArrayOf((255 - (255 - r) * k).toInt(), (255 - (255 - g) * k).toInt(), (255 - (255 - b) * k).toInt())
        return 0xFF000000.toInt() or (o[0].coerceIn(0, 255) shl 16) or (o[1].coerceIn(0, 255) shl 8) or o[2].coerceIn(0, 255)
    }
}
