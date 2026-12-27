package com.ahmetefe.lumen.book

import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * How a real leaf turns: a sheet of 80 g paper, bound at the spine, simulated with its real weight and stiffness (tools/leaf).
 * res/raw/leaf_table.bin holds that surface over time as the control points of a cubic B-spline, for a leaf taken at its
 * corner and at the middle of its edge: x and z in page widths, the shift along the page in page heights. Twin of web/js/leaf.js.
 */
class LeafTable(bytes: ByteArray) {
    val nu: Int; val nv: Int; val moments: Int; val seconds: Double; private val tab: FloatArray
    /** numbers in one shape */
    val size: Int

    init {
        val b = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN); nu = b.short.toInt(); nv = b.short.toInt(); moments = b.short.toInt(); b.short
        seconds = b.float.toDouble(); val scale = b.float; size = nu * nv * 3; tab = FloatArray(2 * moments * size) { b.short * scale }
    }

    /** the control points at phase [p] (0 the page lies still .. 1 it has landed) for a leaf held at height [v] (0 top .. 1 bottom) */
    fun shape(out: FloatArray, p: Double, v: Double): FloatArray {
        val x = clamp(p, 0.0, 1.0) * (moments - 1); val k = min(floor(x).toInt(), moments - 2); val f = x - k; val f2 = f * f; val f3 = f2 * f
        val side = v - 0.5; val w = clamp(abs(side) / 0.38, 0.0, 1.0); val flip = side < 0
        val h = doubleArrayOf((-f3 + 2 * f2 - f) / 2, (3 * f3 - 5 * f2 + 2) / 2, (-3 * f3 + 4 * f2 + f) / 2, (f3 - f2) / 2); val ks = intArrayOf(max(0, k - 1), k, k + 1, min(moments - 1, k + 2))
        out.fill(0f)
        for (g in 0 until 2) {
            val wg = if (g == 1) 1 - w else w; if (wg <= 0) continue
            for (q in 0 until 4) {
                val c = (wg * h[q]).toFloat(); if (c == 0f) continue; val o = (g * moments + ks[q]) * size
                for (i in 0 until nu) for (j in 0 until nv) {
                    val a = (i * nv + j) * 3; val b = o + (i * nv + (if (flip) nv - 1 - j else j)) * 3
                    out[a] += c * tab[b]; out[a + 1] += (if (flip) -c else c) * tab[b + 1]; out[a + 2] += c * tab[b + 2]
                }
            }
        }
        return out
    }

    private val ku = DoubleArray(4); private val kv = DoubleArray(4)
    /** x, the shift along the page and z of the leaf [c] at the material point ([u], [v]) */
    fun pointAt(c: FloatArray, u: Double, v: Double, out: DoubleArray) {
        val i = LeafSpline.basis(u, nu, ku); val j = LeafSpline.basis(v, nv, kv); out.fill(0.0)
        for (a in 0 until 4) for (b in 0 until 4) { val w = ku[a] * kv[b]; val o = ((i + a) * nv + j + b) * 3; for (q in 0 until 3) out[q] += w * c[o + q] }
    }
}

/**
 * The leaf is shown as one cubic B-spline with [CU] x [CV] control points that passes through the nodes of the sheet in the hand
 * ([LeafSheet]); the table's coarser surface is resampled onto it. The matrices are the same for every page.
 */
class LeafSpline(private val nu: Int, private val nv: Int) {
    private val atU = rows(NI, nu); private val atV = rows(NJ, nv); private val fitU = fit(NI); private val fitV = fit(NJ); private val upU = mul(fitU, atU, CU, NI, nu); private val upV = mul(fitV, atV, CV, NJ, nv)
    private val tmp = FloatArray(CU * NJ * 3)
    /** the table's control points as control points of the shown spline */
    fun up(out: FloatArray, table: FloatArray) = both(out, table, upU, upV, CU, nu, CV, nv)
    /** the table's leaf as nodes of the sheet on a page of height [h]: y becomes a place, in page widths */
    fun nodes(out: FloatArray, table: FloatArray, h: Double) { both(out, table, atU, atV, NI, nu, NJ, nv); for (i in 0 until NI) for (j in 0 until NJ) { val o = (i * NJ + j) * 3 + 1; out[o] = ((out[o] + j / (NJ - 1.0)) * h).toFloat() } }
    /** nodes (y a [place], or a difference of places) as control points (y a shift in page heights) */
    fun control(out: FloatArray, nodes: FloatArray, h: Double, place: Boolean) { both(out, nodes, fitU, fitV, CU, NI, CV, NJ); for (i in 0 until CU) for (j in 0 until CV) { val o = (i * CV + j) * 3 + 1; out[o] = (out[o] / h - (if (place) (j - 1) / (NJ - 1.0) else 0.0)).toFloat() } }
    /** out = U . src . V^T for every coordinate */
    private fun both(out: FloatArray, src: FloatArray, mu: FloatArray, mv: FloatArray, n: Int, k: Int, m: Int, l: Int) {
        for (i in 0 until n) for (j in 0 until l) { var a = 0f; var b = 0f; var c = 0f; for (q in 0 until k) { val w = mu[i * k + q]; if (w != 0f) { val o = (q * l + j) * 3; a += w * src[o]; b += w * src[o + 1]; c += w * src[o + 2] } }; val o = (i * l + j) * 3; tmp[o] = a; tmp[o + 1] = b; tmp[o + 2] = c }
        for (i in 0 until n) for (j in 0 until m) { var a = 0f; var b = 0f; var c = 0f; for (q in 0 until l) { val w = mv[j * l + q]; if (w != 0f) { val o = (i * l + q) * 3; a += w * tmp[o]; b += w * tmp[o + 1]; c += w * tmp[o + 2] } }; val o = (i * m + j) * 3; out[o] = a; out[o + 1] = b; out[o + 2] = c }
    }
    companion object {
        private const val NI = LeafSheet.NI; private const val NJ = LeafSheet.NJ; const val CU = NI + 2; const val CV = NJ + 2
        /** the four weights at [t] of a spline with [n] control points; returns the first of them */
        fun basis(t: Double, n: Int, b: DoubleArray): Int {
            val m = n - 3; val x = clamp(t, 0.0, 1.0) * m; val i = min(floor(x).toInt(), m - 1); val f = x - i; val g = 1 - f
            b[0] = g * g * g / 6; b[1] = (3 * f * f * f - 6 * f * f + 4) / 6; b[2] = (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6; b[3] = f * f * f / 6; return i
        }
        private fun rows(n: Int, m: Int): FloatArray { val out = FloatArray(n * m); val b = DoubleArray(4); for (i in 0 until n) { val k = basis(i / (n - 1.0), m, b); for (q in 0 until 4) out[i * m + k + q] = b[q].toFloat() }; return out }
        private fun mul(a: FloatArray, b: FloatArray, n: Int, k: Int, m: Int): FloatArray { val o = FloatArray(n * m); for (i in 0 until n) for (j in 0 until m) { var t = 0.0; for (q in 0 until k) t += a[i * k + q].toDouble() * b[q * m + j]; o[i * m + j] = t.toFloat() }; return o }
        /** natural cubic spline through n nodes: (c0 + 4 c1 + c2) / 6 = node, no curvature at the ends */
        private fun fit(n: Int): FloatArray {
            val m = n + 2; val a = Array(m) { DoubleArray(2 * m) }; for (i in 0 until n) { a[i + 1][i] = 1.0 / 6; a[i + 1][i + 2] = 1.0 / 6; a[i + 1][i + 1] = 4.0 / 6 }
            a[0][0] = 1.0; a[0][1] = -2.0; a[0][2] = 1.0; a[m - 1][m - 1] = 1.0; a[m - 1][m - 2] = -2.0; a[m - 1][m - 3] = 1.0; for (i in 0 until m) a[i][m + i] = 1.0
            for (k in 0 until m) {
                var p = k; for (i in k until m) if (abs(a[i][k]) > abs(a[p][k])) p = i; val t = a[k]; a[k] = a[p]; a[p] = t; val d = a[k][k]; for (j in 0 until 2 * m) a[k][j] /= d
                for (i in 0 until m) { val f = a[i][k]; if (i != k && f != 0.0) for (j in 0 until 2 * m) a[i][j] -= f * a[k][j] }
            }
            return FloatArray(m * n) { a[it / n][m + it % n + 1].toFloat() }
        }
    }
}

/** What the leaf shader needs for one frame. [shape] is how the leaf differs from the two pages it lies as; [was] and [becomes]
 *  are the weights of those pages; [edge] is the outline it shows to the light at nine heights (x from the spine, height), in page
 *  heights; [grip] is where it is held (uv) and how firmly. */
class LeafParams(val phase: Double, val shape: FloatArray, val was: Double, val becomes: Double, val edge: FloatArray, val grip: DoubleArray, val dir: Double, val aspect: Double, val inAir: Double)

enum class CurlState { IDLE, DRAGGING, SNAPPING, COMPLETING }
enum class CurlEvent { COMPLETED, SNAPPED }

/**
 * Where in the turn the leaf is: follows the finger, decides on release whether the leaf goes over or falls back, and plays the
 * rest of the simulated motion. While a finger holds the page the paper is solved live ([LeafSheet]), held at the very point that was
 * touched; let go, it flows back into the simulated turn. Time is passed in, so the motion does not depend on the frame rate.
 */
class LeafController(private val table: LeafTable) {
    var state = CurlState.IDLE; private set
    var progress = 0.0; private set
    var forward = true; private set
    /** the phase of the turn, 0 at rest .. 1 landed */
    var phase = 0.0; private set
    var duration = table.seconds; private set
    val active get() = state != CurlState.IDLE
    val busy get() = state != CurlState.IDLE

    private var aspect = 1.0; private var edgeRight = true; private var hold = 0.82; private var target = 0.0; private var pace = 0.0; private var velocity = 0.0
    private var t = 0.0; private var rate = 1.0; private var from = 0.0; private var v0 = 0.0; private var began = 0.0; private var start = -1.0; private var last: DoubleArray? = null
    private val c = FloatArray(table.size); private val c0 = FloatArray(table.size); private val c1 = FloatArray(table.size); private var shapesFor = -1.0
    private val xs = DoubleArray(table.moments); private val e = DoubleArray(3); private val edge = FloatArray(EDGE * 2)
    // the paper in the hand
    private val spline = LeafSpline(table.nu, table.nv); private val sheet = LeafSheet(); private var gripU = 1.0; private var gripV = 0.82; private var h = 1.0; private var press = 0.0; private var frame = 1.0 / 60
    private val out = FloatArray(LeafSpline.CU * LeafSpline.CV * 3); private val u0 = FloatArray(out.size); private val u1 = FloatArray(out.size); private val rc = FloatArray(out.size)
    private val nodes = FloatArray(LeafSheet.N * 3); private val rest = FloatArray(nodes.size); private val restV = FloatArray(nodes.size); private val oy = DoubleArray(LeafSheet.NJ); private val ox = DoubleArray(LeafSheet.NJ); private val oz = DoubleArray(LeafSheet.NJ)
    /** the page is in the hand and its paper is being solved */
    var live = false; private set
    private var free = false; private var slow = 0
    /** false: this device cannot afford the live paper, a held page follows the simulated turn */
    var solver = true
    /** how long the paper takes per frame, in ms (moving average) */
    var cost = 0.0; private set
    var quality = "high"
    /** the clock that watches the cost; the tests take it away */
    var clock: () -> Long = System::nanoTime
    /** true while the paper under a finger that does not move has come to rest: there is nothing new to draw */
    val still get() = state == CurlState.DRAGGING && live && sheet.speed < 0.02 && abs(target - phase) < 1e-3 && press > 0.99
    /** seconds until the leaf has landed */
    val left get() = if (state == CurlState.COMPLETING) max(duration - t, 0.0) else 0.0
    private val zScale get() = min(1.0, 0.58 / (0.95 * aspect))
    /** where the held point of the paper is: page widths from the spine and from the top, height */
    fun held(): DoubleArray = DoubleArray(3).also { sheet.at(it) }

    /** what depends on the height the leaf is held at: its first and last shape, and where its edge is at each moment */
    private fun holdAt(vIn: Double) {
        val v = clamp(vIn, 0.04, 0.96); if (abs(v - shapesFor) < 0.004) return
        shapesFor = v; table.shape(c0, 0.0, v); table.shape(c1, 1.0, v); spline.up(u0, c0); spline.up(u1, c1); var prev = 9.0
        for (k in xs.indices) { table.pointAt(table.shape(c, k.toDouble() / (table.moments - 1), v), gripU, v, e); prev = min(e[0], prev - 1e-4); xs[k] = prev }
    }
    /** the moment of the turn at which the held point of the paper is at x (page widths from the spine, beyond it negative) */
    private fun phaseAt(x: Double): Double {
        if (x >= xs[0]) return 0.0; var a = 0; var b = xs.size - 1; if (x <= xs[b]) return 1.0
        while (b - a > 1) { val m = (a + b) / 2; if (xs[m] > x) a = m else b = m }
        return (a + (xs[a] - x) / (xs[a] - xs[b])) / (xs.size - 1)
    }

    /** a finger takes the page at height [y] (page heights) and, if known, at [x] (as in [dragTo]) */
    fun beginDrag(edgeRight: Boolean, y: Double, aspect: Double, forward: Boolean, x: Double? = null) {
        this.aspect = aspect; this.edgeRight = edgeRight; this.forward = forward; state = CurlState.DRAGGING; progress = 0.0; phase = 0.0; target = 0.0; pace = 0.0; velocity = 0.0; start = -1.0; last = null
        shapesFor = -1.0; hold = clamp(y, 0.04, 0.96); duration = table.seconds; live = false; free = false; press = 0.0
        gripU = if (x == null) 1.0 else clamp((if (edgeRight) x else aspect - x) / max(aspect, 1e-6), 0.12, 1.0); gripV = clamp(y, 0.0, 1.0); holdAt(hold)
        if (x == null || !solver) return
        sheet.iterations = ITERATIONS[quality] ?: 9; h = 1 / max(aspect, 0.2); spline.nodes(nodes, c0, h); sheet.grab(nodes, h, gripU, gripV); live = true
    }
    fun dragTo(point: DoubleArray, now: Double) {
        if (state != CurlState.DRAGGING) return
        val x = (if (edgeRight) point[0] else aspect - point[0]) / max(aspect, 1e-6); if (start < 0) start = if (live) gripU else clamp(x, 0.25, 1.0)
        val travel = start - x; val f = min(x, start)
        last?.let { l -> val dt = now - l[0]; if (dt > 1e-4) velocity = lerp(velocity, (travel - l[1]) / dt, 0.5) }
        last = doubleArrayOf(now, travel); progress = clamp(travel, 0.0, 1.0)
        // the finger holds the paper where it went down. point[2], point[3]: how far the line of sight moves per page height above the book
        if (live) { sheet.move(x, point[1] * h, LIFT, CURL, (if (edgeRight) 1 else -1) * (if (point.size > 2) point[2] else 0.0) * zScale, (if (point.size > 3) point[3] else 0.0) * zScale); target = min(phaseAt(sheet.want[0]), 0.97) }
        else target = min(phaseAt(f + (1 - start) * (f + 1) / (start + 1)), 0.97)
    }
    /** true when the leaf will go over, false when it falls back */
    /** the finger leaves; [back]: the touch was taken away (a call, a system gesture), so the page only goes back */
    fun finishDrag(back: Boolean = false): Boolean {
        if (state != CurlState.DRAGGING) return false
        val over = !back && ((progress >= COMPLETE && velocity > -FLICK) || (velocity >= FLICK && progress > 0.05))
        if (live) { // the paper leaves the hand with the speed it has and flows into the turn (or back)
            val k = 1 / max(frame, 1e-3); spline.nodes(nodes, table.shape(c, phase, hold), h); for (i in rest.indices) rest[i] = sheet.x[i] - nodes[i]
            spline.nodes(nodes, table.shape(c, clamp(phase + pace * frame, 0.0, 1.0), hold), h); for (i in rest.indices) restV[i] = clamp(sheet.v[i] - (nodes[i].toDouble() - (sheet.x[i] - rest[i])) * k, -9.0, 9.0).toFloat()
            live = false; free = true
        }
        if (over) complete(clamp(pace * table.seconds, 0.0, 2.2))
        else { state = CurlState.SNAPPING; t = 0.0; from = phase; duration = 0.22 + 0.24 * sqrt(clamp(phase, 0.0, 1.0)); v0 = clamp(pace / max(phase, 0.05), -12.0, 6.0) }
        return over
    }
    private fun complete(r: Double) { state = CurlState.COMPLETING; rate = r; t = 0.0; began = phase; duration = max(0.12, (1 - phase) * table.seconds + 0.12) }
    fun autoTurn(edgeRight: Boolean, aspect: Double, forward: Boolean, y: Double = 0.82) { beginDrag(edgeRight, y, aspect, forward); complete(1.0) }
    fun cancel() { live = false; free = false; press = 0.0; state = CurlState.IDLE; progress = 0.0; phase = 0.0; target = 0.0; pace = 0.0 }

    /** advance by dt seconds */
    fun update(dtIn: Double): CurlEvent? {
        val dt = clamp(dtIn, 0.0, 0.1); val was = phase
        when (state) {
            CurlState.DRAGGING -> {
                phase += (target - phase) * (1 - exp(-dt / 0.022)); press += (1 - press) * (1 - exp(-dt / 0.06)); if (dt > 0) frame = dt
                if (live) { // the solver gives way by itself on a phone that cannot afford it: fewer passes, then the plain simulated turn. Only lasting slowness counts
                    val t0 = clock(); if (sheet.update(dt) > 0) {
                        val ms = (clock() - t0) / 1e6; cost += (min(ms, 12.0) - cost) * 0.1; slow = if (ms > 5) slow + 1 else 0
                        if (slow >= 12) { slow = 0; if (sheet.iterations > 5) sheet.iterations-- else if (cost > 7) solver = false }
                    }
                }
                if (dt > 0) pace += ((phase - was) / dt - pace) * (1 - exp(-dt / 0.05))
            }
            CurlState.COMPLETING -> {
                t += dt; rate += (1 - rate) * (1 - exp(-dt / 0.09)); phase = min(1.0, phase + rate * clamp((1 - phase) / SOFT, 0.1, 1.0) * dt / table.seconds); progress = max(progress, phase)
                if (phase >= 1) { cancel(); return CurlEvent.COMPLETED }
            }
            CurlState.SNAPPING -> {
                t += dt; val om = 6.6 / duration; val s = clamp((1 + (v0 + om) * t) * exp(-om * t), 0.0, 1.2); phase = min(0.97, from * s)
                if (t >= duration || s < 0.002) { cancel(); return CurlEvent.SNAPPED }
            }
            CurlState.IDLE -> {}
        }
        if (free && state != CurlState.DRAGGING) { // critically damped
            press *= exp(-dt / 0.05); val k = exp(-EASE * dt); for (i in rest.indices) { val r = rest[i].toDouble(); val b = restV[i] + EASE * r; rest[i] = ((r + b * dt) * k).toFloat(); restV[i] = ((restV[i] - EASE * b * dt) * k).toFloat() }
        }
        return null
    }
    /** how much of the leaf already belongs to the block it lands on */
    val settled get() = if (state == CurlState.COMPLETING) smooth(0.66, 1.0, phase) else 0.0
    /** 0..1: how far the view has moved over to the other page while the leaf completes its turn; null when it does not */
    val pan: Double? get() = if (state == CurlState.COMPLETING) smooth(0.0, 1.0, clamp((phase - began) / max(0.92 - began, 0.05), 0.0, 1.0)) else null

    /** the leaf right now, or null when none is turning */
    fun params(): LeafParams? {
        if (state == CurlState.IDLE) return null
        if (live) spline.control(out, sheet.x, h, true) else { spline.up(out, table.shape(c, phase, hold)); if (free) { spline.control(rc, rest, h, false); for (i in out.indices) out[i] += rc[i] } }
        outline(); val w0 = 1 - smooth(0.0, 0.22, phase); val w1 = smooth(0.62, 1.0, phase); val dir = if (edgeRight) 1.0 else -1.0
        for (i in out.indices) out[i] = (out[i] - (w0 * u0[i] + w1 * u1[i])).toFloat()   // what is left is the way the leaf differs from the two resting pages
        return LeafParams(phase, out, w0, w1, edge, doubleArrayOf(if (edgeRight) gripU else 1 - gripU, gripV, if (live || free) press else 0.0), dir, aspect, smooth(0.0, 0.10, phase) * (1 - smooth(0.86, 1.0, phase)))
    }

    /** the outline the leaf shows to the light: for each height on the page how far it reaches from the spine, and how high it is there */
    private fun outline() {
        val cu = LeafSpline.CU; val cv = LeafSpline.CV; val rows = cv - 2; val g = if (edgeRight) 1 else -1
        for (j in 1..rows) { var bx = -9f; var at = 0; for (i in cu / 2 until cu - 1) { val o = (i * cv + j) * 3; if (out[o] > bx) { bx = out[o]; at = o } }; ox[j - 1] = bx.toDouble(); oy[j - 1] = (j - 1) / (rows - 1.0) + out[at + 1]; oz[j - 1] = out[at + 2].toDouble() }
        for (k in 0 until EDGE) {
            val v = k / (EDGE - 1.0); var j = 0; while (j < rows - 2 && oy[j + 1] < v) j++; val f = clamp((v - oy[j]) / max(oy[j + 1] - oy[j], 1e-3), 0.0, 1.0)
            edge[k * 2] = (lerp(ox[j], ox[j + 1], f) * aspect * g).toFloat(); edge[k * 2 + 1] = (max(0.0, lerp(oz[j], oz[j + 1], f)) * aspect).toFloat()
        }
    }

    private companion object { const val EDGE = 9; const val LIFT = 0.62; const val CURL = 7.5; const val EASE = 15.0; val ITERATIONS = mapOf("ultra" to 12, "high" to 10, "normal" to 9, "low" to 7); const val FLICK = 1.8; const val COMPLETE = 0.30; const val SOFT = 0.10 }
}
