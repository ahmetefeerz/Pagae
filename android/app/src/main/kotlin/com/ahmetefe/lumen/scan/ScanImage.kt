package com.ahmetefe.lumen.scan

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.media.ExifInterface
import android.net.Uri
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** one scanned page: its photo (a file, at most [ScanImage.MAX_SRC] px), the outline, turn, clean-up mode, paper shape, signature */
class ScanPage(val src: File, val sw: Int, val sh: Int, var q: Array<DoubleArray>, var auto: Boolean) {
    var rot = 0; var filter = "auto"; var paper = "auto"
    /** the paper shape turned on its side (a landscape A4 instead of a portrait one) */
    var land = false
    /** how sharp the photo is ([ScanCore.sharpness]); a photo below [ScanCore.BLURRY] is marked and the person is told */
    var sharp = 1.0
    val blurry get() = sharp < ScanCore.BLURRY
    /** a signature placed on the page: centre (fractions of the finished page) and width (fraction) */
    var sig: DoubleArray? = null
    /** the paper's width / height, turned over when the page lies on its side; 0 = as found */
    val ratio get() = (ScanCore.PAPERS.firstOrNull { it.first == paper }?.second ?: 0.0).let { if (it > 0 && land) 1.0 / it else it }
    fun copyQ() = Array(4) { q[it].copyOf() }
    /** curved edges: how far each edge's middle is pulled from the straight line (see [ScanCore.bent]); zeros = straight */
    var bend: Array<DoubleArray> = straight()
    fun copyBend() = Array(4) { bend[it].copyOf() }

    /** everything the person can change on a page, as a value: for undo and redo */
    class State(val q: Array<DoubleArray>, val bend: Array<DoubleArray>, val auto: Boolean, val rot: Int, val filter: String, val paper: String, val land: Boolean, val sig: DoubleArray?) {
        override fun equals(other: Any?): Boolean = other is State && auto == other.auto && rot == other.rot && filter == other.filter && paper == other.paper && land == other.land &&
            q.indices.all { q[it].contentEquals(other.q[it]) && bend[it].contentEquals(other.bend[it]) } && (sig == null && other.sig == null || sig != null && other.sig != null && sig.contentEquals(other.sig))
        override fun hashCode() = filter.hashCode() * 31 + rot
    }
    fun state() = State(copyQ(), copyBend(), auto, rot, filter, paper, land, sig?.copyOf())
    fun restore(s: State) { q = Array(4) { s.q[it].copyOf() }; bend = Array(4) { s.bend[it].copyOf() }; auto = s.auto; rot = s.rot; filter = s.filter; paper = s.paper; land = s.land; sig = s.sig?.copyOf() }
    /** a second page from the same photo (the photo file is copied, so deleting one page never takes the other's picture) with the same settings */
    fun duplicate(dir: File): ScanPage {
        val f = File(dir, "p" + System.nanoTime() + ".jpg"); src.copyTo(f, true)
        return ScanPage(f, sw, sh, copyQ(), auto).also { it.restore(state()); it.sharp = sharp }
    }
    companion object { fun straight() = Array(4) { DoubleArray(2) } }
}

/** the Android side of the scanner's pictures: loading photos (turned the way they were taken), finding the page, rendering */
object ScanImage {
    const val MAX_SRC = 2400
    const val MAX_OUT = 2000

    fun toImg(b: Bitmap): Img { val px = IntArray(b.width * b.height); b.getPixels(px, 0, b.width, 0, 0, b.width, b.height); return Img(px, b.width, b.height) }
    fun toBitmap(i: Img): Bitmap = Bitmap.createBitmap(i.px, i.w, i.h, Bitmap.Config.ARGB_8888)

    /** decodes a photo no larger than [maxSide] on its long side, turned upright from its camera orientation; null when unreadable */
    fun decode(ctx: Context, uri: Uri, maxSide: Int): Bitmap? = try {
        val cr = ctx.contentResolver
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }; cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, o) }
        if (o.outWidth <= 0 || o.outHeight <= 0) null else {
            var sample = 1; while (max(o.outWidth, o.outHeight) / (sample * 2) >= maxSide) sample *= 2
            val raw = cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample; inPreferredConfig = Bitmap.Config.ARGB_8888 }) }
            val turn = try { cr.openInputStream(uri)?.use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) } } catch (_: Throwable) { null } ?: ExifInterface.ORIENTATION_NORMAL
            raw?.let { upright(fit(it, maxSide), turn) }
        }
    } catch (_: Throwable) { null }

    private fun fit(b: Bitmap, maxSide: Int): Bitmap {
        val k = min(1f, maxSide.toFloat() / max(b.width, b.height)); if (k >= 1f) return b
        return Bitmap.createScaledBitmap(b, max(1, (b.width * k).roundToInt()), max(1, (b.height * k).roundToInt()), true).also { if (it !== b) b.recycle() }
    }
    fun upright(b: Bitmap, exif: Int): Bitmap {
        val m = Matrix()
        when (exif) {
            ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f); ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f); ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.postScale(-1f, 1f); ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> { m.postRotate(90f); m.postScale(-1f, 1f) }; ExifInterface.ORIENTATION_TRANSVERSE -> { m.postRotate(270f); m.postScale(-1f, 1f) }
            else -> return b
        }
        return Bitmap.createBitmap(b, 0, 0, b.width, b.height, m, true).also { if (it !== b) b.recycle() }
    }

    /** the page outline in a photo, or null: the photo shrunk to [ScanCore.DETECT_SIDE] px and softened, then [ScanCore.corners] */
    fun detect(b: Bitmap): Array<DoubleArray>? {
        val k = ScanCore.DETECT_SIDE.toFloat() / max(b.width, b.height); val w = max(8, (b.width * k).roundToInt()); val h = max(8, (b.height * k).roundToInt())
        val s = Bitmap.createScaledBitmap(b, w, h, true); val img = toImg(s); if (s !== b) s.recycle()
        val d = ScanCore.toRgba(img); ScanCore.box(d, w, h, 2)                  // about the web scanner's blur(1.5px)
        return ScanCore.corners(ScanCore.fromRgba(d, w, h))
    }
    /** the outline in a camera frame given as luminance (the Y plane), for the live outline: no colour needed */
    fun detectLuma(y: ByteArray, rowStride: Int, w: Int, h: Int, rotation: Int): Array<DoubleArray>? {
        val k = ScanCore.DETECT_SIDE.toDouble() / max(w, h); val sw = max(8, (w * k).roundToInt()); val sh = max(8, (h * k).roundToInt()); val d = IntArray(sw * sh * 4)
        for (j in 0 until sh) { val y0 = j * h / sh; val y1 = max(y0 + 1, (j + 1) * h / sh)
            for (i in 0 until sw) { val x0 = i * w / sw; val x1 = max(x0 + 1, (i + 1) * w / sw); var s = 0; var n = 0
                var yy = y0; while (yy < y1) { var xx = x0; while (xx < x1) { s += y[yy * rowStride + xx].toInt() and 255; n++; xx += 2 }; yy += 2 }
                val v = s / max(1, n); val o = (j * sw + i) * 4; d[o] = v; d[o + 1] = v; d[o + 2] = v; d[o + 3] = 255 } }
        ScanCore.box(d, sw, sh, 2)
        val q = ScanCore.corners(ScanCore.fromRgba(d, sw, sh)) ?: return null
        // the frame comes in the sensor's orientation: turn the outline the way the preview shows it
        val turned = q.map { p -> when (((rotation % 360) + 360) % 360) { 90 -> doubleArrayOf(1 - p[1], p[0]); 180 -> doubleArrayOf(1 - p[0], 1 - p[1]); 270 -> doubleArrayOf(p[1], 1 - p[0]); else -> p } }
        return order(turned)
    }
    /** puts four points in the order top-left, top-right, bottom-right, bottom-left */
    fun order(p: List<DoubleArray>): Array<DoubleArray> {
        val tl = p.minBy { it[0] + it[1] }; val br = p.maxBy { it[0] + it[1] }; val tr = p.maxBy { it[0] - it[1] }; val bl = p.minBy { it[0] - it[1] }
        return arrayOf(tl, tr, br, bl)
    }

    /** [ScanCore.enhance] with the lighting stretched back by the platform (much faster than in Kotlin; the formula is the same) */
    fun enhance(src: Img, mode: String): Img {
        if (mode == "orig") return src
        if (mode == "photo") { val px = src.px.copyOf(); ScanCore.photo(px); return Img(px, src.w, src.h) }   // a photo keeps its own light
        val (small, bw, bh) = ScanCore.lightingSmall(src); val sp = IntArray(bw * bh) { (255 shl 24) or (small[it * 4] shl 16) or (small[it * 4 + 1] shl 8) or small[it * 4 + 2] }
        val sb = Bitmap.createBitmap(sp, bw, bh, Bitmap.Config.ARGB_8888); val big = Bitmap.createScaledBitmap(sb, src.w, src.h, true); sb.recycle()
        val bg = IntArray(src.w * src.h); big.getPixels(bg, 0, src.w, 0, 0, src.w, src.h); big.recycle()
        val px = src.px.copyOf(); ScanCore.pixelsArgb(px, bg, mode); return Img(px, src.w, src.h)
    }

    /** a finished page: straightened, turned, cleaned, with its signature; [cancelled] stops the work between rows */
    fun render(p: ScanPage, maxSide: Int, signature: Bitmap?, cancelled: () -> Boolean = { false }): Bitmap {
        val src = BitmapFactory.decodeFile(p.src.path) ?: throw IllegalStateException("photo missing")
        val img = toImg(src); src.recycle()
        val out = enhance(ScanCore.rotate(ScanCore.warp(img, p.q, maxSide, p.ratio, cancelled, p.bend), p.rot), p.filter)
        val bmp = toBitmap(out); val s = p.sig
        if (s != null && signature != null) {
            val c = Canvas(bmp); val sw = (s[2] * bmp.width).toFloat(); val sh = sw * signature.height / signature.width
            val cx = (s[0] * bmp.width).toFloat(); val cy = (s[1] * bmp.height).toFloat()
            c.drawBitmap(signature, null, RectF(cx - sw / 2, cy - sh / 2, cx + sw / 2, cy + sh / 2), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        }
        return bmp
    }

    /** stores a photo for the scan session (JPEG, upright, at most [MAX_SRC]) and finds its outline */
    fun keep(b: Bitmap, dir: File): ScanPage {
        val f = File(dir, "p" + System.nanoTime() + ".jpg"); f.outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 92, it) }
        val q = detect(b); val p = ScanPage(f, b.width, b.height, q ?: ScanCore.FULL, q != null)
        p.filter = suggestFilter(b, p.q); p.sharp = sharpnessOf(b); return p
    }
    /** how sharp a photo is, judged on a copy no larger than [ScanCore.SHARP_SIDE] x 2 (cheap on the phone) */
    fun sharpnessOf(b: Bitmap): Double {
        val k = min(1f, 2f * ScanCore.SHARP_SIDE / max(b.width, b.height)); val s = if (k < 1f) Bitmap.createScaledBitmap(b, max(8, (b.width * k).roundToInt()), max(8, (b.height * k).roundToInt()), true) else b
        val v = ScanCore.sharpness(toImg(s)); if (s !== b) s.recycle(); return v
    }
    /**
     * Another photo in place of a page's photo: the new page keeps the old page's look, paper, turn and signature but finds its own
     * outline in the new photo. The caller puts it where the old page was and deletes the old page's photo file.
     */
    fun replace(p: ScanPage, b: Bitmap, dir: File): ScanPage {
        val n = keep(b, dir); n.rot = p.rot; n.paper = p.paper; n.land = p.land; n.sig = p.sig?.copyOf(); n.filter = p.filter; return n
    }
    /**
     * The clean-up a page should start with: "auto" (document) for light paper; a dark or picture-filled page (a cover, a photo)
     * would be washed out by it, so it starts as "orig". Judged on a small straightened copy: how light it is on average.
     */
    fun suggestFilter(b: Bitmap, q: Array<DoubleArray>): String {
        val k = 240f / max(b.width, b.height); val s = Bitmap.createScaledBitmap(b, max(8, (b.width * k).roundToInt()), max(8, (b.height * k).roundToInt()), true)
        val small = ScanCore.warp(toImg(s), q, 200, 0.0); if (s !== b) s.recycle()
        var sum = 0L; for (c in small.px) sum += (((c shr 16) and 255) * 77 + ((c shr 8) and 255) * 150 + (c and 255) * 29) shr 8
        return if (sum / small.px.size < 135) "orig" else "auto"
    }
}
