package com.ahmetefe.lumen.scan

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** a picture as packed ARGB pixels, row by row */
class Img(val px: IntArray, val w: Int, val h: Int) {
    constructor(w: Int, h: Int) : this(IntArray(w * h), w, h)
}

/**
 * The scanner's picture work in plain Kotlin (tested on the JVM against the web scanner, web/js/scan.js, value by value):
 * finding the page in a photo, straightening it, turning it, and cleaning it (shadows out, paper white). Corners are
 * fractions of the photo, in the order top-left, top-right, bottom-right, bottom-left.
 */
object ScanCore {
    /** the whole photo with a small margin: what a page gets when no page was found */
    val FULL get() = arrayOf(doubleArrayOf(0.03, 0.03), doubleArrayOf(0.97, 0.03), doubleArrayOf(0.97, 0.97), doubleArrayOf(0.03, 0.97))
    /** the long side detect() looks at; the photo is shrunk (and softened) to this first */
    const val DETECT_SIDE = 260

    /** how a canvas stores a channel value: clamped to 0-255 and rounded half to even */
    fun u8(x: Double): Int {
        if (x.isNaN() || x <= 0.0) return 0; if (x >= 255.0) return 255
        val f = floor(x); val d = x - f
        return when { d < 0.5 -> f.toInt(); d > 0.5 -> f.toInt() + 1; else -> if (f.toInt() % 2 == 0) f.toInt() else f.toInt() + 1 }
    }
    private fun r(c: Int) = (c shr 16) and 255; private fun g(c: Int) = (c shr 8) and 255; private fun b(c: Int) = c and 255
    private fun argb(r: Int, g: Int, b: Int) = (255 shl 24) or (r shl 16) or (g shl 8) or b

    /**
     * The page's corners in a small, softened photo (long side [DETECT_SIDE]): the brighter part (Otsu threshold; flipped
     * when the border is mostly bright, i.e. a dark page on a light table), its largest connected blob, and that blob's
     * extreme points - exactly as the web scanner; when that finds nothing, [byColour] tries (a dark cover on a dark desk, found by its edge).
     * Null when nothing page-like is there (too small, the whole photo, or a sliver).
     */
    fun corners(small: Img): Array<DoubleArray>? {
        val w = small.w; val h = small.h; val n = w * h; val gray = IntArray(n); val hist = IntArray(256)
        for (i in 0 until n) { val c = small.px[i]; val v = (r(c) * 77 + g(c) * 150 + b(c) * 29) shr 8; gray[i] = v; hist[v]++ }
        val th = otsu(hist, n)
        val mask = ByteArray(n); for (i in 0 until n) mask[i] = if (gray[i] > th) 1 else 0
        flipIfBorder(mask, w, h)
        return blob(mask, w, h) ?: byColour(small)
    }

    /** Otsu's threshold over a 256-bin histogram */
    private fun otsu(hist: IntArray, n: Int): Int {
        var sum = 0.0; for (i in 0 until 256) sum += i * hist[i].toDouble()
        var wb = 0.0; var sb = 0.0; var best = 0.0; var th = 128
        for (t in 0 until 256) { wb += hist[t]; if (wb == 0.0) continue; val wf = n - wb; if (wf == 0.0) break; sb += t * hist[t].toDouble()
            val mb = sb / wb; val mf = (sum - sb) / wf; val v = wb * wf * (mb - mf) * (mb - mf); if (v > best) { best = v; th = t } }
        return th
    }
    /** a mask is meant to mark the page: when its border is mostly marked, it marked the table instead */
    private fun flipIfBorder(mask: ByteArray, w: Int, h: Int) {
        var bord = 0; var bn = 0
        for (x in 0 until w) { bord += mask[x] + mask[(h - 1) * w + x]; bn += 2 }
        for (y in 0 until h) { bord += mask[y * w] + mask[y * w + w - 1]; bn += 2 }
        if (bord.toDouble() / bn > 0.6) for (i in mask.indices) mask[i] = (mask[i].toInt() xor 1).toByte()
    }

    /**
     * Not in the web scanner (an addition): a page that is not brighter than the table - a dark cover on a dark desk - still
     * has an edge. The table is grown from the photo's border over small steps of colour (a gradient or a soft shadow is
     * crossed, a page's edge is not); whatever the table cannot reach is the page.
     */
    fun byColour(photo: Img, minEdge: Int = 6): Array<DoubleArray>? {
        val w = photo.w; val h = photo.h; val n = w * h
        val d = toRgba(photo).also { box(it, w, h, 1) }                       // grain and noise are not edges
        // how strongly the colour changes at each pixel (across two pixels, both ways, the strongest channel)
        val grad = IntArray(n); val hist = IntArray(256)
        for (y in 0 until h) for (x in 0 until w) {
            val l = (y * w + max(0, x - 1)) * 4; val r = (y * w + min(w - 1, x + 1)) * 4; val u = (max(0, y - 1) * w + x) * 4; val dn = (min(h - 1, y + 1) * w + x) * 4
            var m = 0; for (k in 0 until 3) m = max(m, abs(d[r + k] - d[l + k]) + abs(d[dn + k] - d[u + k]))
            val v = min(255, m); grad[y * w + x] = v; hist[v]++
        }
        val th = max(minEdge, otsu(hist, n))
        // the table: everything reachable from the border without crossing an edge
        val seen = ByteArray(n); val q = IntArray(n); var head = 0; var tail = 0
        fun seed(i: Int) { if (seen[i].toInt() == 0 && grad[i] <= th) { seen[i] = 1; q[tail++] = i } }
        for (x in 0 until w) { seed(x); seed((h - 1) * w + x) }; for (y in 0 until h) { seed(y * w); seed(y * w + w - 1) }
        while (head < tail) {
            val i = q[head++]; val x = i % w; val y = i / w
            if (x > 0) seed(i - 1); if (x < w - 1) seed(i + 1); if (y > 0) seed(i - w); if (y < h - 1) seed(i + w)
        }
        if (tail < n * 0.03) return null                                        // the border itself is all edges: no table to go by
        val mask = ByteArray(n); for (i in 0 until n) mask[i] = (1 - seen[i]).toByte()
        return blob(mask, w, h, solid = 0.85)                                   // a page is solid; text lines on a page filling the photo are not
    }

    /** the largest marked blob's extreme points as the page outline, or null when it is no page (too small, everything, a sliver) */
    private fun blob(mask: ByteArray, w: Int, h: Int, solid: Double = 0.0): Array<DoubleArray>? {
        val n = w * h
        val lab = IntArray(n); val stack = IntArray(n); var bestA = 0; var bestPts: IntArray? = null; var id = 0
        for (s0 in 0 until n) {
            if (mask[s0].toInt() == 0 || lab[s0] != 0) continue
            id++; var sp = 0; var area = 0; stack[sp++] = s0; lab[s0] = id
            var mnS = 1e9; var mxS = -1e9; var mnD = 1e9; var mxD = -1e9; val p = IntArray(4)
            while (sp > 0) {
                val i = stack[--sp]; val x = i % w; val y = i / w; area++; val s = (x + y).toDouble(); val dd = (x - y).toDouble()
                if (s < mnS) { mnS = s; p[0] = i }; if (s > mxS) { mxS = s; p[2] = i }; if (dd > mxD) { mxD = dd; p[1] = i }; if (dd < mnD) { mnD = dd; p[3] = i }
                if (x > 0 && mask[i - 1].toInt() != 0 && lab[i - 1] == 0) { lab[i - 1] = id; stack[sp++] = i - 1 }
                if (x < w - 1 && mask[i + 1].toInt() != 0 && lab[i + 1] == 0) { lab[i + 1] = id; stack[sp++] = i + 1 }
                if (y > 0 && mask[i - w].toInt() != 0 && lab[i - w] == 0) { lab[i - w] = id; stack[sp++] = i - w }
                if (y < h - 1 && mask[i + w].toInt() != 0 && lab[i + w] == 0) { lab[i + w] = id; stack[sp++] = i + w }
            }
            if (area > bestA) { bestA = area; bestPts = p.copyOf() }
        }
        val bp = bestPts ?: return null
        if (bestA < n * 0.12 || bestA > n * 0.97) return null
        val pts = Array(4) { val i = bp[it]; doubleArrayOf((i % w).toDouble() / (w - 1), (i / w).toDouble() / (h - 1)) }
        val area = abs((pts[0][0] * pts[1][1] - pts[1][0] * pts[0][1]) + (pts[1][0] * pts[2][1] - pts[2][0] * pts[1][1]) + (pts[2][0] * pts[3][1] - pts[3][0] * pts[2][1]) + (pts[3][0] * pts[0][1] - pts[0][0] * pts[3][1])) / 2
        if (area < 0.1) return null
        if (solid > 0 && bestA.toDouble() / n < area * solid) return null           // the blob fills too little of its own outline
        return pts
    }

    /**
     * Curved edges (1.7): a page that is bent or wavy in the photo has edges that are not straight. [bend] gives, for each edge
     * i (from q[i] to q[i+1]: top, right, bottom, left), how far its middle is pulled away from the straight line, in fractions of
     * the photo. The edge is then the curve chord(s) + 4 s (1 - s) * bend, which passes through the moved middle (a quadratic
     * Bézier with its control point at the chord's middle + 2 * bend). All zero (or null) means straight edges, as before.
     */
    fun bent(bend: Array<DoubleArray>?): Boolean = bend != null && bend.any { abs(it[0]) > 1e-6 || abs(it[1]) > 1e-6 }
    /** the length of edge [i] in pixels, following its curve */
    private fun edgeLen(q: Array<DoubleArray>, bend: Array<DoubleArray>, i: Int, sw: Int, sh: Int): Double {
        val a = q[i]; val b = q[(i + 1) % 4]; val d = bend[i]; var len = 0.0; var px = a[0] * sw; var py = a[1] * sh; val n = 24
        for (k in 1..n) { val t = k.toDouble() / n; val f = 4 * t * (1 - t); val x = (a[0] + (b[0] - a[0]) * t + d[0] * f) * sw; val y = (a[1] + (b[1] - a[1]) * t + d[1] * f) * sh; len += hypot(x - px, y - py); px = x; py = y }
        return len
    }

    /** the size the straightened page comes out at: the quad's average side lengths (or the paper's ratio), capped at [maxSide] */
    fun outSize(q: Array<DoubleArray>, sw: Int, sh: Int, maxSide: Int, ratio: Double, bend: Array<DoubleArray>? = null): IntArray {
        val p = Array(4) { doubleArrayOf(q[it][0] * sw, q[it][1] * sh) }
        fun d(a: DoubleArray, b: DoubleArray) = hypot(a[0] - b[0], a[1] - b[1])
        var W = (d(p[0], p[1]) + d(p[3], p[2])) / 2; var H = (d(p[0], p[3]) + d(p[1], p[2])) / 2
        if (bend != null && bent(bend)) { W = (edgeLen(q, bend, 0, sw, sh) + edgeLen(q, bend, 2, sw, sh)) / 2; H = (edgeLen(q, bend, 1, sw, sh) + edgeLen(q, bend, 3, sw, sh)) / 2 }
        if (ratio > 0) { val ar = W * H; W = sqrt(ar * ratio); H = W / ratio }
        val k = min(1.0, maxSide / max(W, H))
        return intArrayOf(max(8, jsRound(W * k)), max(8, jsRound(H * k)))
    }
    /** Math.round: halves go up */
    private fun jsRound(x: Double) = floor(x + 0.5).toInt()

    /** the perspective map from the output's (u, v) in 0..1 to the photo's pixels, for the quad [q] */
    class Homography(q: Array<DoubleArray>, sw: Int, sh: Int) {
        val a: Double; val b: Double; val c: Double; val d: Double; val e: Double; val f: Double; val g: Double; val h: Double
        init {
            val x0 = q[0][0] * sw; val y0 = q[0][1] * sh; val x1 = q[1][0] * sw; val y1 = q[1][1] * sh
            val x2 = q[2][0] * sw; val y2 = q[2][1] * sh; val x3 = q[3][0] * sw; val y3 = q[3][1] * sh
            val dx1 = x1 - x2; val dx2 = x3 - x2; val dx3 = x0 - x1 + x2 - x3; val dy1 = y1 - y2; val dy2 = y3 - y2; val dy3 = y0 - y1 + y2 - y3
            val den = dx1 * dy2 - dx2 * dy1; var gg = 0.0; var hh = 0.0
            if (abs(den) > 1e-9) { gg = (dx3 * dy2 - dx2 * dy3) / den; hh = (dx1 * dy3 - dx3 * dy1) / den }
            a = x1 - x0 + gg * x1; b = x3 - x0 + hh * x3; c = x0; d = y1 - y0 + gg * y1; e = y3 - y0 + hh * y3; f = y0; g = gg; h = hh
        }
    }

    /** cuts the quad [q] out of [src] and straightens it into an upright rectangle (bilinear sampling, as the web scanner);
     *  with [bend] (curved edges) the perspective map is corrected so each edge follows its curve, and the inside follows smoothly */
    fun warp(src: Img, q: Array<DoubleArray>, maxSide: Int, ratio: Double, cancelled: () -> Boolean = { false }, bend: Array<DoubleArray>? = null): Img {
        val (W, H) = outSize(q, src.w, src.h, maxSide, ratio, bend).let { it[0] to it[1] }
        val m = Homography(q, src.w, src.h); val sw = src.w; val sh = src.h; val sd = src.px; val out = Img(W, H); val o = out.px
        val curved = bend != null && bent(bend)
        // For curved edges: where the perspective map puts a point of each straight edge, as a fraction s along that edge, so the
        // pull 4 s (1 - s) * bend lands exactly on the curve the user drew. The inside blends the four edges' pulls (a Coons patch
        // of the corrections, zero at the corners): straight edges give exactly the old perspective result.
        var pT = DoubleArray(0); var pB = DoubleArray(0); var pL = DoubleArray(0); var pR = DoubleArray(0); val dx = DoubleArray(4); val dy = DoubleArray(4)
        if (curved) {
            val bd = bend!!; for (i in 0 until 4) { dx[i] = bd[i][0] * sw; dy[i] = bd[i][1] * sh }
            fun at(u: Double, v: Double): DoubleArray { val z = m.g * u + m.h * v + 1; return doubleArrayOf((m.a * u + m.b * v + m.c) / z, (m.d * u + m.e * v + m.f) / z) }
            fun frac(pt: DoubleArray, a: DoubleArray, b: DoubleArray): Double { val ax = a[0] * sw; val ay = a[1] * sh; val bx = b[0] * sw - ax; val by = b[1] * sh - ay; val l2 = bx * bx + by * by
                val s0 = if (l2 < 1e-9) 0.0 else ((pt[0] - ax) * bx + (pt[1] - ay) * by) / l2; val sc = max(0.0, min(1.0, s0)); return 4 * sc * (1 - sc) }
            pT = DoubleArray(W) { x -> frac(at(x.toDouble() / (W - 1), 0.0), q[0], q[1]) }; pB = DoubleArray(W) { x -> frac(at(x.toDouble() / (W - 1), 1.0), q[3], q[2]) }
            pL = DoubleArray(H) { y -> frac(at(0.0, y.toDouble() / (H - 1)), q[0], q[3]) }; pR = DoubleArray(H) { y -> frac(at(1.0, y.toDouble() / (H - 1)), q[1], q[2]) }
        }
        for (y in 0 until H) {
            if (y and 63 == 0 && cancelled()) throw InterruptedException()
            val v = y.toDouble() / (H - 1)
            for (x in 0 until W) {
                val u = x.toDouble() / (W - 1); val z = m.g * u + m.h * v + 1; var sx = (m.a * u + m.b * v + m.c) / z; var sy = (m.d * u + m.e * v + m.f) / z
                if (curved) {
                    val wt = (1 - v) * pT[x]; val wb = v * pB[x]; val wl = (1 - u) * pL[y]; val wr = u * pR[y]
                    sx += wt * dx[0] + wr * dx[1] + wb * dx[2] + wl * dx[3]; sy += wt * dy[0] + wr * dy[1] + wb * dy[2] + wl * dy[3]
                }
                val ix = max(0.0, min(sw - 1.001, sx)); val iy = max(0.0, min(sh - 1.001, sy)); val x_ = ix.toInt(); val y_ = iy.toInt(); val fx = ix - x_; val fy = iy - y_
                val i00 = y_ * sw + x_; val c00 = sd[i00]; val c10 = sd[i00 + 1]; val c01 = sd[i00 + sw]; val c11 = sd[i00 + sw + 1]
                // the same order of multiplications as the web scanner, so the rounding is the same
                val ax = 1 - fx; val ay = 1 - fy
                val rr = u8(r(c00) * ax * ay + r(c10) * fx * ay + r(c01) * ax * fy + r(c11) * fx * fy)
                val gg = u8(g(c00) * ax * ay + g(c10) * fx * ay + g(c01) * ax * fy + g(c11) * fx * fy)
                val bb = u8(b(c00) * ax * ay + b(c10) * fx * ay + b(c01) * ax * fy + b(c11) * fx * fy)
                o[y * W + x] = argb(rr, gg, bb)
            }
        }
        return out
    }

    /** a quarter-turn rotation (0, 90, 180, 270 degrees clockwise) */
    fun rotate(src: Img, deg: Int): Img {
        val d = ((deg % 360) + 360) % 360; if (d == 0) return src
        val w = src.w; val h = src.h; val s = src.px
        return when (d) {
            90 -> Img(h, w).also { o -> for (y in 0 until h) for (x in 0 until w) o.px[x * h + (h - 1 - y)] = s[y * w + x] }
            180 -> Img(w, h).also { o -> for (i in 0 until w * h) o.px[w * h - 1 - i] = s[i] }
            270 -> Img(h, w).also { o -> for (y in 0 until h) for (x in 0 until w) o.px[(w - 1 - x) * h + y] = s[y * w + x] }
            else -> src
        }
    }

    /** the web scanner's two-pass box blur on RGBA bytes (each pass stores floats, the result is stored as a canvas stores bytes) */
    fun box(d: IntArray, w: Int, h: Int, r: Int) {
        val t = FloatArray(w * h * 4)
        for (y in 0 until h) for (x in 0 until w) for (k in 0 until 4) { var s = 0.0; var n = 0; for (i in -r..r) { val xx = max(0, min(w - 1, x + i)); s += d[(y * w + xx) * 4 + k]; n++ }; t[(y * w + x) * 4 + k] = (s / n).toFloat() }
        for (y in 0 until h) for (x in 0 until w) for (k in 0 until 4) { var s = 0.0; var n = 0; for (i in -r..r) { val yy = max(0, min(h - 1, y + i)); s += t[(yy * w + x) * 4 + k].toDouble(); n++ }; d[(y * w + x) * 4 + k] = u8(s / n) }
    }

    /**
     * The clean-up of one picture given its lighting [bg] (a heavily blurred copy, same size): each channel is divided by the
     * lighting, so shadows and uneven light go and paper turns white. Modes: "auto" (document: mostly grey, strong contrast),
     * "color", "bw" (black and white with a soft edge). RGBA bytes in place, exactly as web/js/scan.js does it.
     */
    fun pixels(d: IntArray, bg: IntArray, mode: String) {
        var i = 0
        while (i < d.size) {
            if (mode == "bw") {
                val gv = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) shr 8; val bv = max(40, (bg[i] * 77 + bg[i + 1] * 150 + bg[i + 2] * 29) shr 8); val r = gv.toDouble() / bv
                val v = if (r > 0.88) 255 else if (r < 0.62) 0 else jsRound((r - 0.62) / 0.26 * 255); d[i] = v; d[i + 1] = v; d[i + 2] = v
            } else {
                for (k in 0 until 3) { val bv = max(40, bg[i + k]); var r = d[i + k].toDouble() / bv; r = min(1.0, r * 1.04); r = if (r > 0.92) 1.0 else r.pow(if (mode == "auto") 1.5 else 1.25); d[i + k] = jsRound(r * 255) }
                if (mode == "auto") { val gv = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) shr 8; d[i] = u8(d[i] * 0.35 + gv * 0.65); d[i + 1] = u8(d[i + 1] * 0.35 + gv * 0.65); d[i + 2] = u8(d[i + 2] * 0.35 + gv * 0.65) }
            }
            i += 4
        }
    }

    /**
     * [pixels] on packed ARGB pictures (the picture and its lighting, same size) without unpacking: the same formula, faster -
     * this is what the phone runs; a test keeps the two identical.
     */
    fun pixelsArgb(px: IntArray, bg: IntArray, mode: String) {
        val bw = mode == "bw"; val auto = mode == "auto"; val gamma = if (auto) 1.5 else 1.25
        if (mode == "photo") { photo(px); return }
        for (i in px.indices) {
            val c = px[i]; val l = bg[i]; var r0 = r(c); var g0 = g(c); var b0 = b(c)
            if (bw) {
                val gv = (r0 * 77 + g0 * 150 + b0 * 29) shr 8; val bv = max(40, (r(l) * 77 + g(l) * 150 + b(l) * 29) shr 8); val q = gv.toDouble() / bv
                val v = if (q > 0.88) 255 else if (q < 0.62) 0 else jsRound((q - 0.62) / 0.26 * 255); px[i] = argb(v, v, v)
            } else {
                fun ch(v: Int, lv: Int): Int { var q = v.toDouble() / max(40, lv); q = min(1.0, q * 1.04); q = if (q > 0.92) 1.0 else q.pow(gamma); return jsRound(q * 255) }
                r0 = ch(r0, r(l)); g0 = ch(g0, g(l)); b0 = ch(b0, b(l))
                if (auto) { val gv = (r0 * 77 + g0 * 150 + b0 * 29) shr 8; r0 = u8(r0 * 0.35 + gv * 0.65); g0 = u8(g0 * 0.35 + gv * 0.65); b0 = u8(b0 * 0.35 + gv * 0.65) }
                px[i] = argb(r0, g0, b0)
            }
        }
        // grey and high-contrast are the colour clean-up followed by a tone curve on the grey value
        if (mode == "grey") toneGrey(px, GREY_CLARITY) else if (mode == "hc") toneGrey(px, HC_CLARITY)
    }
    /** how much of the tone curve a "grey" page gets (a soft black-and-white) and a "hc" page (text as dark and paper as light as it goes) */
    const val GREY_CLARITY = 0.55; const val HC_CLARITY = 1.0
    /**
     * Turns a picture into greys and pulls the tones apart with a curve: t = ((v - 70) / 175) ^ 1.7 for v between 70 (black) and
     * 245 (white). [clarity] 0 leaves the plain grey, 1 is the full curve; in between they are mixed. ARGB pixels in place.
     */
    fun toneGrey(px: IntArray, clarity: Double) {
        val k = clarity.coerceIn(0.0, 1.0)
        val lut = IntArray(256) { v -> val t = ((v - 70) / 175.0).coerceIn(0.0, 1.0); u8(v * (1 - k) + 255.0 * t.pow(1.7) * k) }
        for (i in px.indices) { val c = px[i]; val v = lut[(r(c) * 77 + g(c) * 150 + b(c) * 29) shr 8]; px[i] = argb(v, v, v) }
    }
    /**
     * The "photo" look: for pictures that are not paper. No lighting correction (a photo's light is part of it): the tones are
     * stretched so the darkest 1 % goes to black and the lightest 1 % to white (by brightness, one stretch for all three channels so
     * colours keep their balance), and colour is made 12 % stronger. A flat picture (almost one tone) is left as it is.
     */
    fun photo(px: IntArray) {
        if (px.isEmpty()) return
        val hist = IntArray(256); for (c in px) hist[(r(c) * 77 + g(c) * 150 + b(c) * 29) shr 8]++
        val n = px.size; var lo = 0; var acc = 0; while (lo < 255 && acc + hist[lo] <= n * 0.01) { acc += hist[lo]; lo++ }
        var hi = 255; acc = 0; while (hi > 0 && acc + hist[hi] <= n * 0.01) { acc += hist[hi]; hi-- }
        if (hi - lo < 16) return
        val span = (hi - lo).toDouble()
        for (i in px.indices) {
            val c = px[i]; var rr = (r(c) - lo) / span; var gg = (g(c) - lo) / span; var bb = (b(c) - lo) / span
            val l = 0.299 * rr + 0.587 * gg + 0.114 * bb
            rr = (l + (rr - l) * 1.12).coerceIn(0.0, 1.0); gg = (l + (gg - l) * 1.12).coerceIn(0.0, 1.0); bb = (l + (bb - l) * 1.12).coerceIn(0.0, 1.0)
            px[i] = argb(u8(rr * 255), u8(gg * 255), u8(bb * 255))
        }
    }
    /** the small, blurred lighting picture (about 1/14 of the size, averaged, blurred twice) as RGBA bytes, and its size */
    fun lightingSmall(src: Img): Triple<IntArray, Int, Int> {
        val w = src.w; val h = src.h; val bw = max(8, jsRound(w / 14.0)); val bh = max(8, jsRound(h / 14.0)); val small = IntArray(bw * bh * 4)
        val sr = LongArray(bw * bh); val sg = LongArray(bw * bh); val sb = LongArray(bw * bh); val cnt = IntArray(bw * bh)
        for (y in 0 until h) { val by = min(bh - 1, y * bh / h); val row = by * bw
            for (x in 0 until w) { val k = row + min(bw - 1, x * bw / w); val c = src.px[y * w + x]; sr[k] += r(c).toLong(); sg[k] += g(c).toLong(); sb[k] += b(c).toLong(); cnt[k]++ } }
        for (k in 0 until bw * bh) { val n = max(1, cnt[k]); small[k * 4] = (sr[k] / n).toInt(); small[k * 4 + 1] = (sg[k] / n).toInt(); small[k * 4 + 2] = (sb[k] / n).toInt(); small[k * 4 + 3] = 255 }
        box(small, bw, bh, 2); box(small, bw, bh, 2)
        return Triple(small, bw, bh)
    }

    /** the lighting of a picture: shrunk to about 1/14 (averaging), blurred twice, stretched back (bilinear) */
    fun lighting(src: Img): IntArray {
        val w = src.w; val h = src.h; val (small, bw, bh) = lightingSmall(src)
        val big = IntArray(w * h * 4)
        for (y in 0 until h) { val fy = max(0.0, min(bh - 1.0, (y + 0.5) * bh / h - 0.5)); val y0 = fy.toInt(); val y1 = min(bh - 1, y0 + 1); val ty = fy - y0
            for (x in 0 until w) { val fx = max(0.0, min(bw - 1.0, (x + 0.5) * bw / w - 0.5)); val x0 = fx.toInt(); val x1 = min(bw - 1, x0 + 1); val tx = fx - x0
                for (k in 0 until 3) { val a = small[(y0 * bw + x0) * 4 + k] * (1 - tx) + small[(y0 * bw + x1) * 4 + k] * tx; val c = small[(y1 * bw + x0) * 4 + k] * (1 - tx) + small[(y1 * bw + x1) * 4 + k] * tx; big[(y * w + x) * 4 + k] = (a * (1 - ty) + c * ty).roundToInt() }
                big[(y * w + x) * 4 + 3] = 255 } }
        return big
    }

    /** cleans a straightened page: "orig" leaves it as it is */
    fun enhance(src: Img, mode: String): Img {
        if (mode == "orig") return src
        if (mode == "photo") { val px = src.px.copyOf(); photo(px); return Img(px, src.w, src.h) }
        if (mode == "grey" || mode == "hc") { val bg = lighting(src); val bgPx = IntArray(src.w * src.h) { argb(bg[it * 4], bg[it * 4 + 1], bg[it * 4 + 2]) }; val px = src.px.copyOf(); pixelsArgb(px, bgPx, mode); return Img(px, src.w, src.h) }
        val bg = lighting(src); val d = toRgba(src); pixels(d, bg, mode); return fromRgba(d, src.w, src.h)
    }
    fun toRgba(src: Img): IntArray { val d = IntArray(src.w * src.h * 4); for (i in src.px.indices) { val c = src.px[i]; d[i * 4] = r(c); d[i * 4 + 1] = g(c); d[i * 4 + 2] = b(c); d[i * 4 + 3] = 255 }; return d }
    fun fromRgba(d: IntArray, w: Int, h: Int): Img { val o = Img(w, h); for (i in 0 until w * h) o.px[i] = argb(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return o }

    /** paper shapes a page can be forced into (width / height; 0 = as found) */
    val PAPERS = listOf("auto" to 0.0, "a4" to 210.0 / 297, "letter" to 8.5 / 11, "a5" to 148.0 / 210, "id" to 85.6 / 54, "receipt" to 0.4, "sq" to 1.0, "wide" to 16.0 / 9)
    /** a centred rectangle of the given ratio in a photo (for a page forced into a paper shape without a detected outline) */
    fun centeredRect(sw: Int, sh: Int, r: Double): Array<DoubleArray> {
        val rw = min(0.92 * sw, 0.92 * sh * r); val rh = rw / r; val x0 = (1 - rw / sw) / 2; val y0 = (1 - rh / sh) / 2
        return arrayOf(doubleArrayOf(x0, y0), doubleArrayOf(1 - x0, y0), doubleArrayOf(1 - x0, 1 - y0), doubleArrayOf(x0, 1 - y0))
    }
    /** the quad made square to its own centre (the "symmetric" button) */
    fun symmetric(q: Array<DoubleArray>): Array<DoubleArray> {
        val cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4; val cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4
        val hw = (abs(q[1][0] - q[0][0]) + abs(q[2][0] - q[3][0])) / 4; val hh = (abs(q[3][1] - q[0][1]) + abs(q[2][1] - q[1][1])) / 4
        fun c(v: Double) = max(0.0, min(1.0, v))
        return arrayOf(doubleArrayOf(c(cx - hw), c(cy - hh)), doubleArrayOf(c(cx + hw), c(cy - hh)), doubleArrayOf(c(cx + hw), c(cy + hh)), doubleArrayOf(c(cx - hw), c(cy + hh)))
    }
    /** a quad that does not cross itself and is not tiny: what a hand-edited outline must stay */
    /** an outline with curved edges is usable when its corners are, the middles stay in the photo and the outline does not
     *  cross itself (checked on the 8-point polygon through corners and middles) */
    fun sane(q: Array<DoubleArray>, bend: Array<DoubleArray>?): Boolean {
        if (!sane(q)) return false; if (bend == null || !bent(bend)) return true
        val p = ArrayList<DoubleArray>(8); for (i in 0 until 4) { val a = q[i]; val b = q[(i + 1) % 4]; p.add(a); p.add(doubleArrayOf((a[0] + b[0]) / 2 + bend[i][0], (a[1] + b[1]) / 2 + bend[i][1])) }
        if (p.any { it[0] < -0.001 || it[0] > 1.001 || it[1] < -0.001 || it[1] > 1.001 }) return false
        // no two non-neighbouring sides of the 8-point outline may cross
        fun cross(a: DoubleArray, b: DoubleArray, c: DoubleArray) = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        fun hits(a: DoubleArray, b: DoubleArray, c: DoubleArray, d: DoubleArray) = cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
        for (i in 0 until 8) for (j in i + 2 until 8) { if (i == 0 && j == 7) continue; if (hits(p[i], p[(i + 1) % 8], p[j], p[(j + 1) % 8])) return false }
        var area = 0.0; for (i in 0 until 8) { val a = p[i]; val b = p[(i + 1) % 8]; area += a[0] * b[1] - b[0] * a[1] }
        return abs(area) / 2 > 0.01
    }
    fun sane(q: Array<DoubleArray>): Boolean {
        var sign = 0
        for (i in 0 until 4) { val a = q[i]; val b = q[(i + 1) % 4]; val c = q[(i + 2) % 4]; val cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
            val s = if (cr > 0) 1 else if (cr < 0) -1 else 0; if (s == 0) return false; if (sign == 0) sign = s else if (s != sign) return false }
        var area = 0.0; for (i in 0 until 4) { val a = q[i]; val b = q[(i + 1) % 4]; area += a[0] * b[1] - b[0] * a[1] }
        return abs(area) / 2 > 0.01
    }
    /** how much two outlines differ (largest corner distance): steady outlines in the camera can be captured on their own */
    fun moved(a: Array<DoubleArray>, b: Array<DoubleArray>): Double { var m = 0.0; for (i in 0 until 4) m = max(m, hypot(a[i][0] - b[i][0], a[i][1] - b[i][1])); return m }

    // ---- outline tools (1.7) -----------------------------------------------------------------------------------------------
    /**
     * The outline made into an upright rectangle: the same centre, the sides as long as the outline's own sides on average (top and
     * bottom, left and right), kept inside the photo. Corners are fractions of the photo, as everywhere here.
     */
    fun rectify(q: Array<DoubleArray>): Array<DoubleArray> {
        val cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4; val cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4
        var w = (hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2
        var h = (hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) + hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) / 2
        val k = min(1.0, min(1.0 / max(w, 1e-9), 1.0 / max(h, 1e-9))); w *= k; h *= k
        val x0 = (cx - w / 2).coerceIn(0.0, 1.0 - w); val y0 = (cy - h / 2).coerceIn(0.0, 1.0 - h)
        return arrayOf(doubleArrayOf(x0, y0), doubleArrayOf(x0 + w, y0), doubleArrayOf(x0 + w, y0 + h), doubleArrayOf(x0, y0 + h))
    }
    /**
     * Corner [i] pulled onto what the detector found, when it is close enough ([tol], a fraction of the photo): onto a found corner
     * first, else onto the nearest point of a found edge. Returns a new outline; [found] null or nothing close leaves it as it was.
     */
    fun snap(q: Array<DoubleArray>, i: Int, found: Array<DoubleArray>?, tol: Double = 0.035): Array<DoubleArray> {
        val out = Array(4) { q[it].copyOf() }; if (found == null) return out
        val p = q[i]; var best = tol; var to: DoubleArray? = null
        for (f in found) { val d = hypot(f[0] - p[0], f[1] - p[1]); if (d < best) { best = d; to = f } }
        if (to == null) for (e in 0 until 4) { val a = found[e]; val b = found[(e + 1) % 4]; val dx = b[0] - a[0]; val dy = b[1] - a[1]; val l2 = dx * dx + dy * dy; if (l2 < 1e-12) continue
            val t = (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2).coerceIn(0.0, 1.0); val fx = a[0] + dx * t; val fy = a[1] + dy * t; val d = hypot(fx - p[0], fy - p[1])
            if (d < best) { best = d; to = doubleArrayOf(fx, fy) } }
        if (to != null) out[i] = to.copyOf(); return out
    }
    /**
     * Corner [i] moved to [c] and its partner across the page (top-left with top-right, bottom-right with bottom-left) moved the
     * mirror way about the outline's own vertical middle: dragging one side of a page that is straight on keeps it square.
     */
    fun mirrored(q: Array<DoubleArray>, i: Int, c: DoubleArray): Array<DoubleArray> {
        val out = Array(4) { q[it].copyOf() }; val mid = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4
        val x = c[0].coerceIn(0.0, 1.0); val y = c[1].coerceIn(0.0, 1.0)
        out[i] = doubleArrayOf(x, y); out[i xor 1] = doubleArrayOf((2 * mid - x).coerceIn(0.0, 1.0), y); return out
    }

    /** a picture whose [sharpness] is below this was shaken or out of focus: the page is marked and the person is told */
    const val BLURRY = 0.08
    /**
     * How sharp a picture is, 0 (flat) upwards. The picture is brought to one size (long side [SHARP_SIDE], averaged) so photos of
     * any resolution compare, the Laplacian of its brightness (0-1) is taken, and the mean of its variance over the most detailed
     * quarter of 16 x 16 blocks is returned - a page with a little text on it is judged by its text, not by its empty paper.
     */
    fun sharpness(src: Img): Double {
        val k = max(1, max(src.w, src.h) / SHARP_SIDE); val w = src.w / k; val h = src.h / k; if (w < 18 || h < 18) return 0.0
        val l = DoubleArray(w * h)
        for (y in 0 until h) for (x in 0 until w) { var s = 0.0; for (j in 0 until k) for (i in 0 until k) { val c = src.px[(y * k + j) * src.w + x * k + i]; s += (r(c) * 77 + g(c) * 150 + b(c) * 29) shr 8 }; l[y * w + x] = s / (k * k) / 255.0 }
        val bs = 16; val vars = ArrayList<Double>()
        var by = 1; while (by + bs <= h - 1) { var bx = 1; while (bx + bs <= w - 1) {
            var sum = 0.0; var sq = 0.0
            for (y in by until by + bs) for (x in bx until bx + bs) { val v = 4 * l[y * w + x] - l[y * w + x - 1] - l[y * w + x + 1] - l[(y - 1) * w + x] - l[(y + 1) * w + x]; sum += v; sq += v * v }
            val n = (bs * bs).toDouble(); vars.add(sq / n - (sum / n) * (sum / n)); bx += bs }; by += bs }
        if (vars.isEmpty()) return 0.0
        vars.sortDescending(); val top = max(1, vars.size / 4); var m = 0.0; for (i in 0 until top) m += vars[i]; return m / top
    }
    const val SHARP_SIDE = 480

    /** the PDF page size (points) for a picture: the short side fits A4's short side, the long side A4's long side */
    fun pageSize(w: Int, h: Int): FloatArray { val pw = w * min(595.28 / min(w, h), 841.89 / max(w, h)); val ph = h * (pw / w); return floatArrayOf(pw.toFloat(), ph.toFloat()) }
}
