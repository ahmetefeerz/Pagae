package com.ahmetefe.lumen.insight

import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface

/** Draws a concept map on the 1080 × 1350 card exactly as the web's draw(): gradient background, title, links, ideas, footer */
object ConceptPaint {
    class Style(val bg: IntArray, val fg: Int, val edge: Int, val node: IntArray, val paper: Boolean)
    private fun c(h: String) = android.graphics.Color.parseColor(h)
    val STYLES = listOf(
        Style(intArrayOf(c("#0f1226"), c("#2b1f55")), c("#ffffff"), 0x4DAAB4FF, intArrayOf(c("#7482f5"), c("#b48cff")), false),
        Style(intArrayOf(c("#f4ecd8"), c("#e6d9b8")), c("#2b2418"), 0x475A461E, intArrayOf(c("#a8742c"), c("#6b4a1a")), true),
        Style(intArrayOf(c("#0b3b4a"), c("#7b2f7a")), c("#ffffff"), 0x4DFFC8F0, intArrayOf(c("#4de0c4"), c("#ff9ad8")), false))

    fun draw(cv: Canvas, nodes: List<ConceptCore.Shown>, edges: List<ConceptCore.Edge>, s: Int, title: String, heading: String, sel: String?, ui: Boolean) {
        val S = STYLES[s.coerceIn(0, 2)]; val W = ConceptCore.W.toFloat(); val H = ConceptCore.H.toFloat()
        val p = Paint(Paint.ANTI_ALIAS_FLAG); p.shader = LinearGradient(0f, 0f, W, H, S.bg[0], S.bg[1], Shader.TileMode.CLAMP); cv.drawRect(0f, 0f, W, H, p); p.shader = null
        val sans = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        p.color = S.fg; p.alpha = 178; p.typeface = sans; p.textSize = 34f; cv.drawText(heading, 80f, 120f, p); p.alpha = 255
        p.typeface = Typeface.create(Typeface.SERIF, Typeface.ITALIC); p.textSize = 54f
        var t = title.replace(Regex("\\.pdf$", RegexOption.IGNORE_CASE), ""); while (p.measureText(t) > W - 160 && t.length > 8) t = t.dropLast(2) + "…"; cv.drawText(t, 80f, 195f, p)
        val ep = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = S.edge }
        for (e in edges) { val a = nodes[e.a]; val b = nodes[e.b]; ep.strokeWidth = (2 + e.w * 8).toFloat(); ep.pathEffect = if (e.manual) DashPathEffect(floatArrayOf(22f, 14f), 0f) else null
            cv.drawLine(a.x.toFloat(), a.y.toFloat(), b.x.toFloat(), b.y.toFloat(), ep) }
        val np = Paint(Paint.ANTI_ALIAS_FLAG); val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = sans; textAlign = Paint.Align.CENTER }
        for (n in nodes) { val x = n.x.toFloat(); val y = n.y.toFloat(); val r = n.r.toFloat()
            np.style = Paint.Style.FILL; np.shader = LinearGradient(x - r, y - r, x + r, y + r, if (n.manual) S.node[1] else S.node[0], if (n.manual) S.node[0] else S.node[1], Shader.TileMode.CLAMP); cv.drawCircle(x, y, r, np); np.shader = null
            if (ui && sel == n.id) { np.style = Paint.Style.STROKE; np.strokeWidth = 8f; np.color = S.fg; cv.drawCircle(x, y, r + 10, np) }
            val fs = Math.round(26 + n.r / 3).toFloat(); tp.textSize = fs; val ty = y + r + fs + 4
            tp.style = Paint.Style.STROKE; tp.strokeWidth = 6f; tp.strokeJoin = Paint.Join.ROUND; tp.color = if (S.paper) 0xE6F4ECD8.toInt() else 0x8C0A0A19.toInt(); cv.drawText(n.label, x, ty, tp)
            tp.style = Paint.Style.FILL; tp.color = S.fg; cv.drawText(n.label, x, ty, tp) }
        p.typeface = sans; p.textSize = 34f; p.color = S.fg; p.alpha = 191; cv.drawText("PAGAE", 80f, H - 60, p)
    }
    /** the idea under a point of the card (within its circle and a finger's width around it) */
    fun pick(nodes: List<ConceptCore.Shown>, px: Double, py: Double): ConceptCore.Shown? { var best: ConceptCore.Shown? = null; var bd = 1e9
        for (n in nodes) { val d = Math.hypot(n.x - px, n.y - py); if (d < n.r + 50 && d < bd) { best = n; bd = d } }; return best }
}
