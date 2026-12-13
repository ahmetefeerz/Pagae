package com.ahmetefe.lumen.ui

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.sp

/** Kapak başlığı: gerçek alanı ölçer, sığana kadar yazıyı küçültür; üç nokta yalnızca en küçük boyutta bile sığmazsa. */
@Composable
fun FitTitle(text: String, modifier: Modifier = Modifier, color: Color = Color.White, max: Float = 17f, min: Float = 10.5f, weight: FontWeight = FontWeight.SemiBold) {
    BoxWithConstraints(modifier, contentAlignment = androidx.compose.ui.Alignment.CenterStart) {
        val measurer = rememberTextMeasurer(cacheSize = 8)
        val density = LocalDensity.current
        val w = constraints.maxWidth; val h = constraints.maxHeight
        val size = remember(text, w, h, density) {
            if (w <= 0 || h <= 0 || h == Constraints.Infinity) max else {
                var s = max; var fit = min
                while (s >= min) {
                    val r = measurer.measure(text, style(s, weight), constraints = Constraints(maxWidth = w), softWrap = true)
                    val longest = (0 until r.lineCount).maxOfOrNull { r.getLineRight(it) - r.getLineLeft(it) } ?: 0f
                    if (r.size.height <= h && longest <= w + 0.5f && !brokeWord(text, r)) { fit = s; break }
                    s -= 0.5f
                }
                fit
            }
        }
        val lines = with(density) { (h / (size * 1.2f).sp.toPx()).toInt().coerceAtLeast(1) }
        Text(text, color = color, style = style(size, weight), maxLines = lines, overflow = TextOverflow.Ellipsis)
    }
}

private fun style(s: Float, w: FontWeight) = TextStyle(fontSize = s.sp, lineHeight = (s * 1.2f).sp, fontWeight = w,
    lineBreak = LineBreak.Heading, hyphens = Hyphens.Auto)

/** Bir kelime satır sonunda bölündüyse (boşluksuz satır kırılması) daha küçük boyutu dene; tek kelimelik/CJK metinlerde kabul. */
private fun brokeWord(text: String, r: androidx.compose.ui.text.TextLayoutResult): Boolean {
    if (!text.contains(' ')) return false
    for (i in 0 until r.lineCount - 1) {
        val end = r.getLineEnd(i, visibleEnd = true)
        if (end in 1 until text.length && !text[end - 1].isWhitespace() && !text[end].isWhitespace() && text[end - 1] != '-') return true
    }
    return false
}
