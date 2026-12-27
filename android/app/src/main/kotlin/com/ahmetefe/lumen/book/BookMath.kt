package com.ahmetefe.lumen.book

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/*
 * The book's geometry and motion, in plain Kotlin (no Android, no OpenGL): camera, page-curl physics, page-block shapes.
 * A line-for-line port of web/js/core.js, checked against it by BookMathTest with numbers produced by the JavaScript
 * itself (tools/export_book_golden.js). Everything is in screen pixels unless a comment says "page heights".
 */

fun clamp(v: Double, a: Double, b: Double) = min(max(v, a), b)
fun lerp(a: Double, b: Double, t: Double) = a + (b - a) * t
fun smooth(a: Double, b: Double, x: Double): Double { if (a == b) return if (x < a) 0.0 else 1.0; val t = min(max((x - a) / (b - a), 0.0), 1.0); return t * t * (3 - 2 * t) }

/** 4x4 matrices, row-major doubles (as in the web engine); [gl] gives the column-major floats OpenGL wants */
object Mat4 {
    fun identity() = doubleArrayOf(1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0)
    fun mul(a: DoubleArray, b: DoubleArray): DoubleArray { val o = DoubleArray(16); for (i in 0 until 4) for (j in 0 until 4) { var s = 0.0; for (k in 0 until 4) s += a[i * 4 + k] * b[k * 4 + j]; o[i * 4 + j] = s }; return o }
    fun translation(x: Double, y: Double, z: Double = 0.0) = doubleArrayOf(1.0, 0.0, 0.0, x, 0.0, 1.0, 0.0, y, 0.0, 0.0, 1.0, z, 0.0, 0.0, 0.0, 1.0)
    fun scale(sx: Double, sy: Double, sz: Double = 1.0) = doubleArrayOf(sx, 0.0, 0.0, 0.0, 0.0, sy, 0.0, 0.0, 0.0, 0.0, sz, 0.0, 0.0, 0.0, 0.0, 1.0)
    fun ortho(l: Double, r: Double, b: Double, t: Double, n: Double = -1.0, f: Double = 1.0) =
        doubleArrayOf(2 / (r - l), 0.0, 0.0, -(r + l) / (r - l), 0.0, 2 / (t - b), 0.0, -(t + b) / (t - b), 0.0, 0.0, -2 / (f - n), -(f + n) / (f - n), 0.0, 0.0, 0.0, 1.0)
    fun gl(m: DoubleArray): FloatArray { val o = FloatArray(16); for (i in 0 until 4) for (j in 0 until 4) o[j * 4 + i] = m[i * 4 + j].toFloat(); return o }
}

/** The fixed reading camera: looks down on the desk at [pitch] degrees and keeps the reference rectangle filling the screen. */
class BookCamera {
    var pitch = 11.0; var distance = 2.1; var zoom = 1.0; var tx = 0.0; var ty = 0.0
    var m = Mat4.identity(); private set
    private var plane = DoubleArray(9); private var inv = DoubleArray(9); private var vw = 1.0; private var vh = 1.0; private var key = ""

    fun update(vwIn: Double, vhIn: Double, ref: DoubleArray): DoubleArray {
        val k = "$vwIn|$vhIn|${ref.joinToString(",")}|$zoom|$tx|$ty"; if (k == key) return m
        key = k; vw = max(vwIn, 1.0); vh = max(vhIn, 1.0)
        val cx = vwIn * 0.5; val cy = vhIn * 0.5; val p = pitch * PI / 180; val cp = cos(p); val sp = sin(p); val dist = max(distance, 0.2) * vhIn
        fun raw(x: Double, y: Double, z: Double): DoubleArray { val xr = x - cx; val yr = (y - cy) * cp - z * sp; val zr = (y - cy) * sp + z * cp; val w = dist - zr; return doubleArrayOf(xr * dist / w, yr * dist / w) }
        val rx = ref[0]; val ry = ref[1]; val rw = ref[2]; val rh = ref[3]
        val pts = arrayOf(raw(rx, ry, 0.0), raw(rx + rw, ry, 0.0), raw(rx, ry + rh, 0.0), raw(rx + rw, ry + rh, 0.0))
        val minX = pts.minOf { it[0] }; val maxX = pts.maxOf { it[0] }; val minY = pts.minOf { it[1] }; val maxY = pts.maxOf { it[1] }
        val kx = rw / max(maxX - minX, 1e-6); val ky = rh / max(maxY - minY, 1e-6)
        val ox = (rx + rw * 0.5) - ((minX + maxX) * 0.5) * kx; val oy = (ry + rh * 0.5) - ((minY + maxY) * 0.5) * ky
        val wrow = doubleArrayOf(0.0, -sp, -cp, dist + cy * sp); val xrow = doubleArrayOf(1.0, 0.0, 0.0, -cx); val yrow = doubleArrayOf(0.0, cp, -sp, -cy * cp)
        val out = DoubleArray(16)
        for (i in 0 until 4) { val px = kx * dist * xrow[i] + ox * wrow[i]; val py = ky * dist * yrow[i] + oy * wrow[i]; out[i] = (2 / vwIn) * px - wrow[i]; out[4 + i] = wrow[i] - (2 / vhIn) * py; out[8 + i] = 0.0; out[12 + i] = wrow[i] }
        if (zoom != 1.0 || tx != 0.0 || ty != 0.0) for (i in 0 until 4) { val x = out[i]; val y = out[4 + i]; val w = out[12 + i]; out[i] = zoom * x + tx * w; out[4 + i] = zoom * y + ty * w }
        m = out; plane = doubleArrayOf(out[0], out[1], out[3], out[4], out[5], out[7], out[12], out[13], out[15]); inv = inv3(plane); return out
    }
    /** desk point, [z] above the desk -> screen pixel */
    fun project(x: Double, y: Double, z: Double = 0.0): DoubleArray { val p = plane; val cx = p[0] * x + p[1] * y + m[2] * z + p[2]; val cy = p[3] * x + p[4] * y + m[6] * z + p[5]; val w = p[6] * x + p[7] * y + m[14] * z + p[8]; return doubleArrayOf((cx / w + 1) * 0.5 * vw, (1 - cy / w) * 0.5 * vh) }
    /** screen pixel -> desk point (z = 0) */
    fun unproject(px: Double, py: Double) = unproject(px, py, inv)
    /** screen pixel -> the point at height [z] above the desk that is seen there */
    fun unproject(px: Double, py: Double, z: Double) = unproject(px, py, inv3(doubleArrayOf(m[0], m[1], m[2] * z + m[3], m[4], m[5], m[6] * z + m[7], m[12], m[13], m[14] * z + m[15])))
    private fun unproject(px: Double, py: Double, i: DoubleArray): DoubleArray { val nx = 2 * px / vw - 1; val ny = 1 - 2 * py / vh; val x = i[0] * nx + i[1] * ny + i[2]; val y = i[3] * nx + i[4] * ny + i[5]; val w = i[6] * nx + i[7] * ny + i[8]; return doubleArrayOf(x / w, y / w) }
    private fun inv3(m: DoubleArray): DoubleArray {
        val a = m[0]; val b = m[1]; val c = m[2]; val d = m[3]; val e = m[4]; val f = m[5]; val g = m[6]; val h = m[7]; val i = m[8]
        val aa = e * i - f * h; val bb = -(d * i - f * g); val cc = d * h - e * g; val id = 1 / (a * aa + b * bb + c * cc)
        return doubleArrayOf(aa * id, -(b * i - c * h) * id, (b * f - c * e) * id, bb * id, (a * i - c * g) * id, -(a * f - c * d) * id, cc * id, -(a * h - b * g) * id, (a * e - b * d) * id)
    }
}

/** What a graphics level means for the page curl (the same numbers as the web engine's PROFILES). */
data class CurlProfile(val name: String, val ambient: Double, val diffuse: Double, val specular: Double, val shadow: Double, val grain: Double, val softShadow: Boolean) {
    companion object {
        val LOW = CurlProfile("low", 0.70, 0.30, 0.05, 0.35, 0.0, false)
        val NORMAL = CurlProfile("normal", 0.60, 0.40, 0.10, 0.50, 0.007, true)
        val HIGH = CurlProfile("high", 0.50, 0.50, 0.16, 0.62, 0.012, true)
        val ULTRA = HIGH.copy(name = "ultra", shadow = 0.68, specular = 0.18, grain = 0.014)
        fun of(name: String) = when (name) { "low" -> LOW; "normal" -> NORMAL; "ultra" -> ULTRA; else -> HIGH }
    }
}

/** vertices are 8 floats each: x y z, normal x y z, row (0 top edge of the sheet .. 1 bottom), per-sheet hash;
 *  [grow] 4 floats each: the part of the point that follows the thickness, and the share of the right block in it */
class StackMesh(val vertices: FloatArray, val indices: IntArray, val grow: FloatArray)

/** The visible edges of the page block: how thick each side is and what its sloped, slightly uneven edge looks like. */
object Stack {
    private const val UNDER = 0.006; private const val SPREAD = 1.42; private const val DEPTH = 0.90; private const val MIN_FRACTION = 0.045; private const val ROLL = 0.42; private const val ROLL_W = 0.04; private const val CORNER_R = 0.022
    private fun hash1(i: Int, seed: Double): Double { val x = sin(i * 12.9898 + seed * 78.233) * 43758.5453; return x - floor(x) }

    /** thickness of the left and right block in pixels for a reading position 0..1 */
    fun thickness(progress: Double, pageCount: Int, pageH: Double): DoubleArray {
        val p = clamp(progress, 0.0, 1.0); val bulk = 0.62 + 0.38 * min(1.0, sqrt(max(pageCount, 1) / 200.0)); val full = 0.105 * pageH * bulk
        fun side(r: Double) = full * (MIN_FRACTION + (1 - MIN_FRACTION) * r.pow(0.85))
        return doubleArrayOf(side(p), side(1 - p))
    }
    fun sheetCount(t: Double) = min(max(jsRound(t / 2.6), 4), 120)
    /** height of a lying page at (u, v) in the units of [h]: the same surface as rest_h in the page shader; [spine] is the u of its bound edge */
    fun restHeight(u: Double, v: Double, w: Double, h: Double, bend: Double, spine: Double): Double {
        val d = kotlin.math.abs(u - spine) * w / h; val o = kotlin.math.abs(u - 1 + spine) * w / h; val s = 2 * v - 1
        return bend * h * ((1 - exp(-d / 0.07)) - 0.9 * d * d - 0.04 * s * s - ROLL * (exp(-o / ROLL_W) + exp(-v / ROLL_W) + exp(-(1 - v) / ROLL_W)))
    }
    fun edgeHeight(pageH: Double, bend: Double, v: Double, aspect: Double): Double {
        val sag = 2 * v - 1
        var h = bend * ((1 - exp(-aspect / 0.07)) - 0.9 * aspect * aspect) - 0.5 * bend * 0.08 * sag * sag
        h -= bend * ROLL * (1 + exp(-v / ROLL_W) + exp(-(1 - v) / ROLL_W)); return h * pageH
    }
    fun cornerInset(dist: Double, radius: Double): Double { val d = clamp(dist, 0.0, radius); return radius - sqrt(max(radius * radius - (radius - d).pow(2), 0.0)) }
    fun wobble(coord: Double, t: Double, hs: Double, seed: Double, amp: Double): Double {
        val slow = sin(coord * 2 * PI * 1.15 + seed * 0.7) + 0.5 * sin(coord * 2 * PI * 2.6 + seed * 1.9)
        return amp * ((0.30 + 0.70 * t) * slow + 0.5 * (hs - 0.5))
    }
    /** how far a sheet at depth t sticks out: a rounded slope, with the sheets in small bundles */
    fun slope(t: Double, n: Int): Double { val te = clamp(t, 0.0, 1.2).pow(0.82); val g = max(3, jsRound(n / 10.0)); return 0.72 * te + 0.28 * (floor(te * g + 0.5) / g) }
    private fun jsRound(v: Double) = floor(v + 0.5).toInt()

    fun buildSide(xEdge: Double, top: Double, height: Double, thickness: Double, outward: Double, pageH: Double, bend: Double, aspect: Double, seed: Double, segments: Int = 48): StackMesh? {
        if (thickness < 0.8) return null
        val n = sheetCount(thickness); val stride = segments + 1
        val vs = DoubleArray(stride); val ys = DoubleArray(stride); val inset = DoubleArray(stride); val taper = DoubleArray(stride); val zTop = DoubleArray(stride)
        for (k in 0..segments) {
            val v = k.toDouble() / segments; vs[k] = v; ys[k] = top + v * height
            val dist = min(v, 1 - v) * height; inset[k] = cornerInset(dist, CORNER_R * height)
            val ramp = clamp(dist / (0.06 * height), 0.0, 1.0); taper[k] = ramp * ramp * (3 - 2 * ramp); zTop[k] = edgeHeight(pageH, bend, v, aspect)
        }
        val depth = DEPTH * thickness; val spread = SPREAD * thickness
        var nx = outward * spread; var nz = depth; val nl = hypot(nx, nz); nx /= nl; nz /= nl
        val amp = 0.20 * (spread / n)
        val verts = FloatArray(n * 2 * stride * 8); val grow = FloatArray(n * 2 * stride * 4); var gi = 0; val idx = IntArray(n * segments * 6); var vi = 0; var ii = 0
        for (i in 0 until n) {
            val t0 = i.toDouble() / n; val t1 = (i + 1).toDouble() / n; val base = vi / 8; val h = hash1(i, seed)
            for (row in 0 until 2) {
                val t = if (row == 1) t1 + 0.45 / n else t0
                for (k in 0..segments) {
                    val dx = (spread * slope(t, n) + wobble(vs[k], t, h, seed, amp)) * taper[k] - inset[k]
                    val under = if (i > 0 || row > 0) 0.0 else UNDER * height   // the topmost sheet begins under the page, so the cloth never shows between them (3.1)
                    verts[vi++] = (xEdge + outward * (dx - under)).toFloat(); verts[vi++] = ys[k].toFloat(); verts[vi++] = (zTop[k] - depth * t).toFloat()
                    verts[vi++] = nx.toFloat(); verts[vi++] = 0f; verts[vi++] = nz.toFloat(); verts[vi++] = row.toFloat(); verts[vi++] = h.toFloat()
                    grow[gi++] = (outward * (dx + inset[k])).toFloat(); grow[gi++] = 0f; grow[gi++] = (-depth * t).toFloat(); grow[gi++] = if (outward > 0) 1f else 0f
                }
            }
            for (k in 0 until segments) { val a = base + k; val b = base + k + 1; val c = base + stride + k; val d = base + stride + k + 1; idx[ii++] = a; idx[ii++] = b; idx[ii++] = c; idx[ii++] = b; idx[ii++] = d; idx[ii++] = c }
        }
        return StackMesh(verts, idx, grow)
    }

    fun buildFront(xLeft: Double, xRight: Double, yBottom: Double, spineX: Double, tl: Double, tr: Double, pageH: Double, bend: Double, aspect: Double, seed: Double, segments: Int = 96, clip: DoubleArray? = null): StackMesh? {
        val tmax = max(tl, tr); if (tmax < 0.8) return null
        val n = sheetCount(tmax); val span = max(xRight - xLeft, 1e-6); val half = max(span * 0.18, 1.0); val stride = segments + 1
        val xs = DoubleArray(stride); val share = DoubleArray(stride); val thick = DoubleArray(stride); val inset = DoubleArray(stride); val taper = DoubleArray(stride); val zEdge = DoubleArray(stride); val us = DoubleArray(stride)
        for (k in 0..segments) {
            val x = if (clip != null) clip[0] + (clip[1] - clip[0]) * k / segments else xLeft + (xRight - xLeft) * k / segments; xs[k] = x
            var mix = clamp((x - (spineX - half)) / (2 * half), 0.0, 1.0); mix = mix * mix * (3 - 2 * mix)
            thick[k] = tl * (1 - mix) + tr * mix; share[k] = tr * mix / max(thick[k], 1e-6)
            val u = (x - xLeft) / span; us[k] = u
            val dist = min(u, 1 - u) * span; inset[k] = cornerInset(dist, CORNER_R * pageH)
            val ramp = clamp(dist / (0.06 * pageH), 0.0, 1.0); taper[k] = ramp * ramp * (3 - 2 * ramp)
            val d = abs(x - spineX) / pageH; val outer = min(u, 1 - u) * span / pageH
            zEdge[k] = (bend * ((1 - exp(-d / 0.07)) - 0.9 * d * d) - 0.5 * bend * 0.08 - bend * ROLL * (1 + exp(-outer / ROLL_W))) * pageH
        }
        val tmaxv = thick.max(); val verts = FloatArray(n * 2 * stride * 8); val grow = FloatArray(n * 2 * stride * 4); var gi = 0; val idx = IntArray(n * segments * 6); var vi = 0; var ii = 0
        for (i in 0 until n) {
            val t0 = i.toDouble() / n; val t1 = (i + 1).toDouble() / n; val base = vi / 8; val h = hash1(i, seed + 17)
            for (row in 0 until 2) {
                val t = if (row == 1) t1 + 0.45 / n else t0
                for (k in 0..segments) {
                    val wob = wobble(us[k], t, h, seed + 17, 0.20 * (0.24 * tmaxv / n))
                    val dy = (0.24 * thick[k] * slope(t, n) + wob * 0.4) * taper[k] - inset[k]
                    verts[vi++] = xs[k].toFloat(); verts[vi++] = (yBottom + dy).toFloat(); verts[vi++] = (zEdge[k] - DEPTH * thick[k] * t).toFloat()
                    verts[vi++] = 0f; verts[vi++] = (SPREAD * thick[k]).toFloat(); verts[vi++] = (DEPTH * thick[k]).toFloat(); verts[vi++] = row.toFloat(); verts[vi++] = h.toFloat()
                    grow[gi++] = 0f; grow[gi++] = (dy + inset[k]).toFloat(); grow[gi++] = (-DEPTH * thick[k] * t).toFloat(); grow[gi++] = share[k].toFloat()
                }
            }
            for (k in 0 until segments) { val a = base + k; val b = base + k + 1; val c = base + stride + k; val d = base + stride + k + 1; idx[ii++] = a; idx[ii++] = b; idx[ii++] = c; idx[ii++] = b; idx[ii++] = d; idx[ii++] = c }
        }
        return StackMesh(verts, idx, grow)
    }
}
