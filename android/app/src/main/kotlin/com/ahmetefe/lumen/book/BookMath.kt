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
    /** desk point (z = 0) -> screen pixel */
    fun project(x: Double, y: Double): DoubleArray { val p = plane; val cx = p[0] * x + p[1] * y + p[2]; val cy = p[3] * x + p[4] * y + p[5]; val w = p[6] * x + p[7] * y + p[8]; return doubleArrayOf((cx / w + 1) * 0.5 * vw, (1 - cy / w) * 0.5 * vh) }
    /** screen pixel -> desk point (z = 0) */
    fun unproject(px: Double, py: Double): DoubleArray { val nx = 2 * px / vw - 1; val ny = 1 - 2 * py / vh; val i = inv; val x = i[0] * nx + i[1] * ny + i[2]; val y = i[3] * nx + i[4] * ny + i[5]; val w = i[6] * nx + i[7] * ny + i[8]; return doubleArrayOf(x / w, y / w) }
    private fun inv3(m: DoubleArray): DoubleArray {
        val a = m[0]; val b = m[1]; val c = m[2]; val d = m[3]; val e = m[4]; val f = m[5]; val g = m[6]; val h = m[7]; val i = m[8]
        val aa = e * i - f * h; val bb = -(d * i - f * g); val cc = d * h - e * g; val id = 1 / (a * aa + b * bb + c * cc)
        return doubleArrayOf(aa * id, -(b * i - c * h) * id, (b * f - c * e) * id, bb * id, (a * i - c * g) * id, -(a * f - c * d) * id, cc * id, -(a * h - b * g) * id, (a * e - b * d) * id)
    }
}

/** What a graphics level means for the page curl (the same numbers as the web engine's PROFILES). */
data class CurlProfile(val name: String, val meshU: Int, val meshV: Int, val minRadius: Double, val maxRadius: Double, val ambient: Double, val diffuse: Double, val specular: Double, val fresnel: Double,
    val shadow: Double, val snap: Double, val complete: Double, val smoothing: Double, val dynamicRadius: Boolean, val velocityRadius: Boolean, val criticallyDamped: Boolean,
    val tip: Double, val liftScale: Double, val grain: Double, val selfShadow: Boolean, val shader: String) {
    companion object {
        val LOW = CurlProfile("low", 48, 32, 0.10, 0.40, 0.70, 0.30, 0.05, 0.0, 0.35, 0.30, 0.34, 0.0, false, false, false, 1.0, 0.36, 0.0, false, "low")
        val NORMAL = CurlProfile("normal", 80, 64, 0.075, 0.40, 0.60, 0.40, 0.10, 0.08, 0.50, 0.35, 0.40, 0.010, true, false, false, 1.0, 0.58, 0.007, false, "normal")
        val HIGH = CurlProfile("high", 128, 112, 0.045, 0.45, 0.50, 0.50, 0.16, 0.12, 0.62, 0.40, 0.46, 0.007, true, true, true, 0.70, 0.75, 0.012, true, "high")
        val ULTRA = HIGH.copy(name = "ultra", meshU = 192, meshV = 160, shadow = 0.68, specular = 0.18, grain = 0.014, smoothing = 0.006)
        fun of(name: String) = when (name) { "low" -> LOW; "normal" -> NORMAL; "ultra" -> ULTRA; else -> HIGH }
    }
}

/** vertices are 8 floats each: x y z, normal x y z, row (0 top edge of the sheet .. 1 bottom), per-sheet hash */
class StackMesh(val vertices: FloatArray, val indices: IntArray)

/** The visible edges of the page block: how thick each side is and what its sloped, slightly uneven edge looks like. */
object Stack {
    private const val SPREAD = 1.42; private const val DEPTH = 0.90; private const val MIN_FRACTION = 0.045; private const val ROLL = 0.42; private const val ROLL_W = 0.04; private const val CORNER_R = 0.022
    private fun hash1(i: Int, seed: Double): Double { val x = sin(i * 12.9898 + seed * 78.233) * 43758.5453; return x - floor(x) }

    /** thickness of the left and right block in pixels for a reading position 0..1 */
    fun thickness(progress: Double, pageCount: Int, pageH: Double): DoubleArray {
        val p = clamp(progress, 0.0, 1.0); val bulk = 0.62 + 0.38 * min(1.0, sqrt(max(pageCount, 1) / 200.0)); val full = 0.105 * pageH * bulk
        fun side(r: Double) = full * (MIN_FRACTION + (1 - MIN_FRACTION) * r.pow(0.85))
        return doubleArrayOf(side(p), side(1 - p))
    }
    fun sheetCount(t: Double) = min(max(jsRound(t / 2.6), 4), 120)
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
        val verts = FloatArray(n * 2 * stride * 8); val idx = IntArray(n * segments * 6); var vi = 0; var ii = 0
        for (i in 0 until n) {
            val t0 = i.toDouble() / n; val t1 = (i + 1).toDouble() / n; val base = vi / 8; val h = hash1(i, seed)
            for (row in 0 until 2) {
                val t = if (row == 1) t1 + 0.45 / n else t0
                for (k in 0..segments) {
                    val dx = (spread * slope(t, n) + wobble(vs[k], t, h, seed, amp)) * taper[k] - inset[k]
                    verts[vi++] = (xEdge + outward * dx).toFloat(); verts[vi++] = ys[k].toFloat(); verts[vi++] = (zTop[k] - depth * t).toFloat()
                    verts[vi++] = nx.toFloat(); verts[vi++] = 0f; verts[vi++] = nz.toFloat(); verts[vi++] = row.toFloat(); verts[vi++] = h.toFloat()
                }
            }
            for (k in 0 until segments) { val a = base + k; val b = base + k + 1; val c = base + stride + k; val d = base + stride + k + 1; idx[ii++] = a; idx[ii++] = b; idx[ii++] = c; idx[ii++] = b; idx[ii++] = d; idx[ii++] = c }
        }
        return StackMesh(verts, idx)
    }

    fun buildFront(xLeft: Double, xRight: Double, yBottom: Double, spineX: Double, tl: Double, tr: Double, pageH: Double, bend: Double, aspect: Double, seed: Double, segments: Int = 96, clip: DoubleArray? = null): StackMesh? {
        val tmax = max(tl, tr); if (tmax < 0.8) return null
        val n = sheetCount(tmax); val span = max(xRight - xLeft, 1e-6); val half = max(span * 0.18, 1.0); val stride = segments + 1
        val xs = DoubleArray(stride); val thick = DoubleArray(stride); val inset = DoubleArray(stride); val taper = DoubleArray(stride); val zEdge = DoubleArray(stride); val us = DoubleArray(stride)
        for (k in 0..segments) {
            val x = if (clip != null) clip[0] + (clip[1] - clip[0]) * k / segments else xLeft + (xRight - xLeft) * k / segments; xs[k] = x
            var mix = clamp((x - (spineX - half)) / (2 * half), 0.0, 1.0); mix = mix * mix * (3 - 2 * mix)
            thick[k] = tl * (1 - mix) + tr * mix
            val u = (x - xLeft) / span; us[k] = u
            val dist = min(u, 1 - u) * span; inset[k] = cornerInset(dist, CORNER_R * pageH)
            val ramp = clamp(dist / (0.06 * pageH), 0.0, 1.0); taper[k] = ramp * ramp * (3 - 2 * ramp)
            val d = abs(x - spineX) / pageH; val outer = min(u, 1 - u) * span / pageH
            zEdge[k] = (bend * ((1 - exp(-d / 0.07)) - 0.9 * d * d) - 0.5 * bend * 0.08 - bend * ROLL * (1 + exp(-outer / ROLL_W))) * pageH
        }
        val tmaxv = thick.max(); val verts = FloatArray(n * 2 * stride * 8); val idx = IntArray(n * segments * 6); var vi = 0; var ii = 0
        for (i in 0 until n) {
            val t0 = i.toDouble() / n; val t1 = (i + 1).toDouble() / n; val base = vi / 8; val h = hash1(i, seed + 17)
            for (row in 0 until 2) {
                val t = if (row == 1) t1 + 0.45 / n else t0
                for (k in 0..segments) {
                    val wob = wobble(us[k], t, h, seed + 17, 0.20 * (0.24 * tmaxv / n))
                    val dy = (0.24 * thick[k] * slope(t, n) + wob * 0.4) * taper[k] - inset[k]
                    verts[vi++] = xs[k].toFloat(); verts[vi++] = (yBottom + dy).toFloat(); verts[vi++] = (zEdge[k] - DEPTH * thick[k] * t).toFloat()
                    verts[vi++] = 0f; verts[vi++] = (SPREAD * thick[k]).toFloat(); verts[vi++] = (DEPTH * thick[k]).toFloat(); verts[vi++] = row.toFloat(); verts[vi++] = h.toFloat()
                }
            }
            for (k in 0 until segments) { val a = base + k; val b = base + k + 1; val c = base + stride + k; val d = base + stride + k + 1; idx[ii++] = a; idx[ii++] = b; idx[ii++] = c; idx[ii++] = b; idx[ii++] = d; idx[ii++] = c }
        }
        return StackMesh(verts, idx)
    }
}

/** What the curl shader needs for one frame; lengths are in page heights, the origin is the page's top-left corner. */
data class CurlParams(val midX: Double, val midY: Double, val dirX: Double, val dirY: Double, val radius: Double, val xMax: Double, val aspect: Double,
    val progress: Double, val alpha: Double, val lift: Double, val cavity: Double, val bow: Double, val twist: Double, val conic: Double)

enum class CurlState { IDLE, DRAGGING, SNAPPING, COMPLETING }
enum class CurlEvent { COMPLETED, SNAPPED }

/**
 * The physics of one page turn: follows the finger, decides on release whether the page goes over or falls back, and plays
 * that out with easing and momentum. Time is passed in, so the motion does not depend on the frame rate.
 */
class CurlController(profile: CurlProfile = CurlProfile.HIGH) {
    var profile = profile
    var state = CurlState.IDLE; private set
    var progress = 0.0; private set
    var forward = true; private set
    private var origin: DoubleArray? = null; private var target: DoubleArray? = null; private var direction: DoubleArray? = null; private var radius = 0.0
    private var aspect = 1.0; private var inward = -1.0; private var fadeOnLand = false; private var visual = doubleArrayOf(0.0, 0.0); private var radiusFiltered: Double? = null
    private var last: DoubleArray? = null; private var velocity = 0.0; private var speed = 0.0; private var t = 0.0; private var duration = 1.0
    private var from = doubleArrayOf(0.0, 0.0); private var to = doubleArrayOf(0.0, 0.0); private var snapV0 = 0.0; private var landing = 0.0

    val active get() = state != CurlState.IDLE
    val busy get() = state != CurlState.IDLE

    private fun travel(anchor: DoubleArray, p: DoubleArray) = (p[0] - anchor[0]) * inward / max(aspect, 1e-6)

    fun beginDrag(edgeRight: Boolean, yIn: Double, aspect: Double, forward: Boolean, fadeOnLand: Boolean = false, now: Double) {
        this.aspect = aspect; inward = if (edgeRight) -1.0 else 1.0; this.fadeOnLand = fadeOnLand
        val anchor = doubleArrayOf(if (edgeRight) aspect else 0.0, clamp(yIn, 0.02, 0.98))
        state = CurlState.DRAGGING; origin = anchor; target = anchor; this.forward = forward; visual = anchor
        velocity = 0.0; speed = 0.0; last = doubleArrayOf(now, 0.0); radiusFiltered = null; refresh(visual, 0.0)
    }
    fun dragTo(point: DoubleArray, now: Double) {
        val anchor = origin; if (state != CurlState.DRAGGING || anchor == null) return
        val x = anchor[0] + max((point[0] - anchor[0]) * inward, 0.0) * inward; val tg = doubleArrayOf(x, point[1]); target = tg
        val tr = travel(anchor, tg)
        last?.let { l -> val dt = now - l[0]; if (dt > 1e-4) { val inst = (tr - l[1]) / dt; velocity = lerp(velocity, inst, 0.5); speed = lerp(speed, abs(inst), 0.5) } }
        last = doubleArrayOf(now, tr)
        if (profile.smoothing <= 0) { visual = tg; refresh(visual, 0.0) }
    }
    /** true when the page will go over, false when it falls back */
    fun finishDrag(): Boolean {
        if (state != CurlState.DRAGGING) return false
        val flickIn = velocity >= FLICK_SPEED && progress > 0.05; val flickBack = velocity <= -FLICK_SPEED
        val complete = (progress >= COMPLETE_PROGRESS && !flickBack) || flickIn
        if (complete) startCompletion() else startSnap(); return complete
    }
    fun autoTurn(edgeRight: Boolean, aspect: Double, forward: Boolean, fadeOnLand: Boolean = false, y: Double = 0.82, now: Double) { beginDrag(edgeRight, y, aspect, forward, fadeOnLand, now); startCompletion() }
    fun cancel() { state = CurlState.IDLE; progress = 0.0; origin = null; target = null; direction = null; radius = 0.0; radiusFiltered = null }

    private fun startCompletion() {
        val anchor = origin ?: return; val spineX = if (inward < 0) 0.0 else aspect
        state = CurlState.COMPLETING; from = visual; to = doubleArrayOf(2 * spineX - anchor[0], anchor[1])
        duration = max(profile.complete * (1 - progress * 0.5), 0.12); t = 0.0
    }
    private fun startSnap() {
        val anchor = origin ?: return; state = CurlState.SNAPPING; from = visual; to = anchor; duration = profile.snap; t = 0.0
        val dist = max(aspect * max(progress, 1e-3), 1e-3); snapV0 = -(velocity * aspect) / dist
    }
    /** advance by dt seconds */
    fun update(dtIn: Double): CurlEvent? {
        val dt = max(0.0, min(dtIn, 0.1)); var ev: CurlEvent? = null
        when (state) {
            CurlState.DRAGGING -> {
                val tau = profile.smoothing; val tg = target ?: visual
                visual = if (tau > 0) { val k = 1 - exp(-dt / tau); doubleArrayOf(visual[0] + (tg[0] - visual[0]) * k, visual[1] + (tg[1] - visual[1]) * k) } else tg
                refresh(visual, 0.0)
            }
            CurlState.COMPLETING -> {
                t += dt; val u = min(t / duration, 1.0); val eased = 1 - (1 - u).pow(if (profile.criticallyDamped) 4 else 3)
                visual = doubleArrayOf(lerp(from[0], to[0], eased), lerp(from[1], to[1], eased)); refresh(visual, u)
                if (u >= 1) { cancel(); ev = CurlEvent.COMPLETED }
            }
            CurlState.SNAPPING -> {
                t += dt; val u = min(t / duration, 1.0); val s = snapRemaining(t)
                visual = doubleArrayOf(to[0] + (from[0] - to[0]) * s, to[1] + (from[1] - to[1]) * s); refresh(visual, 0.0)
                if (u >= 1 || s < 0.002) { cancel(); ev = CurlEvent.SNAPPED }
            }
            CurlState.IDLE -> {}
        }
        return ev
    }
    private fun snapRemaining(tt: Double): Double {
        val u = min(tt / duration, 1.0)
        if (profile.criticallyDamped) { val om = 6.6 / duration; val v0 = clamp(snapV0, -3 * om, om); return clamp((1 + (v0 + om) * tt) * exp(-om * tt), 0.0, 1.0) }
        return (1 - u).pow(if (profile.name == "normal") 4 else 3)
    }
    private fun targetRadius(prog: Double, dir: DoubleArray): Double {
        val p = profile; if (!p.dynamicRadius) return lerp(p.maxRadius, p.minRadius, 0.5)
        var r = lerp(p.maxRadius, p.minRadius, smooth(0.0, 1.0, prog))
        if (p.velocityRadius) { r *= 1 - 0.12 * abs(dir[1]); r *= 1 + 0.10 * min(speed / 3, 1.0) }
        return clamp(r, p.minRadius, p.maxRadius)
    }
    private fun refresh(point: DoubleArray, land: Double) {
        val anchor = origin ?: return
        progress = clamp(travel(anchor, point), 0.0, 1.0)
        val dx = anchor[0] - point[0]; val dy = anchor[1] - point[1]; val len = hypot(dx, dy)
        direction = if (len > 1e-6) doubleArrayOf(dx / len, dy / len) else null
        val dir = direction ?: doubleArrayOf(-inward, 0.0)
        var r = targetRadius(progress, dir)
        if (profile.velocityRadius) { val f = radiusFiltered; val nf = if (f == null) r else f + (r - f) * min(RADIUS_RATE * 0.016, 1.0); radiusFiltered = nf; r = nf }
        if (land > 0) r *= 1 - smooth(0.45, 1.0, land)
        radius = r; if (state != CurlState.DRAGGING) target = point; landing = land
    }
    /** the shape of the page right now, or null when no page is turning */
    fun params(): CurlParams? {
        val anchor = origin; if (state == CurlState.IDLE || anchor == null) return null
        val alpha = if (state == CurlState.COMPLETING && fadeOnLand) 1 - smooth(0.7, 1.0, landing) else 1.0
        val r = max(radius, if (state == CurlState.COMPLETING) 0.004 else 0.01); val land = if (state == CurlState.COMPLETING) landing else 0.0
        // how far the free sheet floats above the block
        val p = clamp(progress, 0.0, 1.0); val rise = 1 - exp(-5 * p); val settle = 1 - smooth(0.55, 1.0, land)
        val lift = max(profile.liftScale, 0.0) * max(r, 0.0) * rise * settle; val cavity = lift + 0.5 * r * p * settle
        return makeParams(anchor, visual, aspect, r, progress, alpha, lift, cavity)
    }

    companion object {
        private const val COMPLETE_PROGRESS = 0.30; private const val FLICK_SPEED = 1.8; private const val RADIUS_RATE = 20.0
        private const val BOW_GAIN = 0.30; private const val TWIST_GAIN = 0.80; private const val CONIC_GAIN = 0.45
        fun makeParams(anchor: DoubleArray, drag: DoubleArray, aspect: Double, radius: Double, progress: Double, alpha: Double, lift: Double, cavity: Double): CurlParams? {
            val dx = anchor[0] - drag[0]; val dy = anchor[1] - drag[1]; val len = hypot(dx, dy); if (len < 1e-6) return null
            val ux = dx / len; val uy = dy / len; val mx = (anchor[0] + drag[0]) / 2; val my = (anchor[1] + drag[1]) / 2
            var xMax = -1e9; for (c in arrayOf(doubleArrayOf(0.0, 0.0), doubleArrayOf(aspect, 0.0), doubleArrayOf(0.0, 1.0), doubleArrayOf(aspect, 1.0))) xMax = max(xMax, (c[0] - mx) * ux + (c[1] - my) * uy)
            val side = clamp((anchor[1] - 0.5) * 2, -1.0, 1.0); val w = sin(PI * clamp(progress, 0.0, 1.0))
            return CurlParams(mx, my, ux, uy, max(radius, 1e-3), max(xMax, 0.0), aspect, clamp(progress, 0.0, 1.0), alpha, max(lift, 0.0), max(cavity, 0.0), BOW_GAIN * side * w, TWIST_GAIN * side * w, CONIC_GAIN * side * w)
        }
    }
}
