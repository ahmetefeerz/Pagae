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

    /** x and z of the free edge at height [v] */
    fun edge(c: FloatArray, v: Double, out: DoubleArray) {
        val m = nv - 3; val t = clamp(v, 0.0, 1.0) * m; val j = min(floor(t).toInt(), m - 1); val f = t - j; val g = 1 - f; var x = 0.0; var z = 0.0
        for (r in 0 until 4) {
            val b = when (r) { 0 -> g * g * g; 1 -> 3 * f * f * f - 6 * f * f + 4; 2 -> -3 * f * f * f + 3 * f * f + 3 * f + 1; else -> f * f * f } / 6
            for (q in 0 until 3) { val w = b * (if (q == 1) 4.0 else 1.0) / 6; val a = ((nu - 3 + q) * nv + j + r) * 3; x += w * c[a]; z += w * c[a + 2] }
        }
        out[0] = x; out[1] = z
    }
}

/** What the leaf shader needs for one frame. [shape] is how the leaf differs from the two pages it lies as; [was] and [becomes]
 *  are the weights of those pages; [edge] is the free edge at five heights (x from the spine, height), in page heights. */
class LeafParams(val phase: Double, val shape: FloatArray, val was: Double, val becomes: Double, val edge: FloatArray, val dir: Double, val aspect: Double, val inAir: Double)

enum class CurlState { IDLE, DRAGGING, SNAPPING, COMPLETING }
enum class CurlEvent { COMPLETED, SNAPPED }

/**
 * Where in the turn the leaf is: follows the finger, decides on release whether the leaf goes over or falls back, and plays the
 * rest of the simulated motion. Time is passed in, so the motion does not depend on the frame rate.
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

    private var aspect = 1.0; private var edgeRight = true; private var hold = 0.82; private var holdTarget = 0.82; private var target = 0.0; private var pace = 0.0; private var velocity = 0.0
    private var t = 0.0; private var rate = 1.0; private var from = 0.0; private var v0 = 0.0; private var began = 0.0; private var start = -1.0; private var last: DoubleArray? = null
    private val c = FloatArray(table.size); private val c0 = FloatArray(table.size); private val c1 = FloatArray(table.size); private var shapesFor = -1.0
    private val xs = DoubleArray(table.moments); private val e = DoubleArray(2); private val edge = FloatArray(EDGE * 2)

    /** what depends on the height the leaf is held at: its first and last shape, and where its edge is at each moment */
    private fun holdAt(vIn: Double) {
        val v = clamp(vIn, 0.04, 0.96); if (abs(v - shapesFor) < 0.004) return
        shapesFor = v; table.shape(c0, 0.0, v); table.shape(c1, 1.0, v); var prev = 9.0
        for (k in xs.indices) { table.edge(table.shape(c, k.toDouble() / (table.moments - 1), v), v, e); prev = min(e[0], prev - 1e-4); xs[k] = prev }
    }
    /** the moment of the turn at which the edge is at x (1 the outer edge of the page .. -1 the outer edge of the other page) */
    private fun phaseAt(x: Double): Double {
        if (x >= xs[0]) return 0.0; var a = 0; var b = xs.size - 1; if (x <= xs[b]) return 1.0
        while (b - a > 1) { val m = (a + b) / 2; if (xs[m] > x) a = m else b = m }
        return (a + (xs[a] - x) / (xs[a] - xs[b])) / (xs.size - 1)
    }

    fun beginDrag(edgeRight: Boolean, y: Double, aspect: Double, forward: Boolean) {
        this.aspect = aspect; this.edgeRight = edgeRight; this.forward = forward; state = CurlState.DRAGGING; progress = 0.0; phase = 0.0; target = 0.0; pace = 0.0; velocity = 0.0; start = -1.0; last = null
        shapesFor = -1.0; hold = clamp(y, 0.04, 0.96); holdTarget = hold; holdAt(hold); duration = table.seconds
    }
    fun dragTo(point: DoubleArray, now: Double) {
        if (state != CurlState.DRAGGING) return
        val x = (if (edgeRight) point[0] else aspect - point[0]) / max(aspect, 1e-6); if (start < 0) start = clamp(x, 0.25, 1.0)
        val travel = start - x; val f = min(x, start)
        last?.let { l -> val dt = now - l[0]; if (dt > 1e-4) velocity = lerp(velocity, (travel - l[1]) / dt, 0.5) }
        last = doubleArrayOf(now, travel); progress = clamp(travel, 0.0, 1.0)
        // the finger holds the paper where it went down: there the leaf starts at rest, and at the far edge it has landed
        target = min(phaseAt(f + (1 - start) * (f + 1) / (start + 1)), 0.97); holdTarget = clamp(point[1], 0.04, 0.96)
    }
    /** true when the leaf will go over, false when it falls back */
    fun finishDrag(): Boolean {
        if (state != CurlState.DRAGGING) return false
        val over = (progress >= COMPLETE && velocity > -FLICK) || (velocity >= FLICK && progress > 0.05)
        if (over) complete(clamp(pace * table.seconds, 0.0, 2.2))
        else { state = CurlState.SNAPPING; t = 0.0; from = phase; duration = 0.22 + 0.24 * sqrt(clamp(phase, 0.0, 1.0)); v0 = clamp(pace / max(phase, 0.05), -12.0, 6.0) }
        return over
    }
    private fun complete(r: Double) { state = CurlState.COMPLETING; rate = r; t = 0.0; began = phase; duration = max(0.12, (1 - phase) * table.seconds + 0.12) }
    fun autoTurn(edgeRight: Boolean, aspect: Double, forward: Boolean, y: Double = 0.82) { beginDrag(edgeRight, y, aspect, forward); complete(1.0) }
    fun cancel() { state = CurlState.IDLE; progress = 0.0; phase = 0.0; target = 0.0; pace = 0.0 }

    /** advance by dt seconds */
    fun update(dtIn: Double): CurlEvent? {
        val dt = clamp(dtIn, 0.0, 0.1); val was = phase
        when (state) {
            CurlState.DRAGGING -> {
                phase += (target - phase) * (1 - exp(-dt / 0.022)); hold += (holdTarget - hold) * (1 - exp(-dt / 0.10)); holdAt(hold)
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
        return null
    }
    /** how much of the leaf already belongs to the block it lands on */
    val settled get() = if (state == CurlState.COMPLETING) smooth(0.66, 1.0, phase) else 0.0
    /** 0..1: how far the view has moved over to the other page while the leaf completes its turn; null when it does not */
    val pan: Double? get() = if (state == CurlState.COMPLETING) smooth(0.0, 1.0, clamp((phase - began) / max(0.92 - began, 0.05), 0.0, 1.0)) else null

    /** the leaf right now, or null when none is turning */
    fun params(): LeafParams? {
        if (state == CurlState.IDLE) return null
        table.shape(c, phase, hold); val w0 = 1 - smooth(0.0, 0.22, phase); val w1 = smooth(0.62, 1.0, phase); val dir = if (edgeRight) 1.0 else -1.0
        for (i in c.indices) c[i] -= (w0 * c0[i] + w1 * c1[i]).toFloat()
        for (j in 0 until EDGE) { table.edge(c, j / (EDGE - 1.0), e); edge[j * 2] = ((e[0] + w0 - w1) * aspect * dir).toFloat(); edge[j * 2 + 1] = (max(0.0, e[1]) * aspect).toFloat() }
        return LeafParams(phase, c, w0, w1, edge, dir, aspect, smooth(0.0, 0.10, phase) * (1 - smooth(0.86, 1.0, phase)))
    }

    private companion object { const val EDGE = 5; const val FLICK = 1.8; const val COMPLETE = 0.30; const val SOFT = 0.10 }
}
