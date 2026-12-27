package com.ahmetefe.lumen.book

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * The leaf in the hand: while a finger holds the page the paper is solved live, held at exactly the point that was touched.
 * A sheet with the weight and the bending stiffness of 80 g paper, bound at the spine, on an 11 x 11 grid (projective dynamics:
 * edges keep their length, bending is the thin-plate energy, the hand is an exact constraint). The model is explained in
 * web/js/leafsim.js, whose twin this is; tools/leaf/paper.py is the fine reference. Units: page widths from the spine, seconds.
 * Nothing is allocated while the page is held.
 */
class LeafSheet {
    val x = FloatArray(N * 3); val v = FloatArray(N * 3)
    private val q = FloatArray(N * 3); private val r = FloatArray(N * 3); private val y = FloatArray(N * 3); private val nrm = FloatArray(N * 3)
    private val gn = IntArray(4); private val gw = FloatArray(4); private val hand = FloatArray(F); private var handScale = 0.0
    private val goal = DoubleArray(3); private val fold = DoubleArray(3); private val pressAt = IntArray(N); private val pressBy = FloatArray(N); private var pressed = 0
    /** where the hand wants the held point */
    val want = DoubleArray(3)
    var iterations = 9
    /** the fastest movement of the paper, page widths per second */
    var speed = 0.0; private set
    private var acc = 0.0; private var u = 1.0; private var w = 0.5; private lateinit var plate: Plate

    /** takes the resting leaf [rest0] of a page of height [h], touched at the material point ([u0], [v0]), both 0..1 */
    fun grab(rest0: FloatArray, h: Double, u0: Double, v0: Double) {
        val p = plateFor(h); plate = p; rest0.copyInto(x); v.fill(0f); acc = 0.0; u = clamp(u0, 0.12, 1.0); w = clamp(v0, 0.0, 1.0); speed = 1.0; since = 0.0; reach = 1.0; moved = false; fold.fill(0.0)
        val a = u * NX; val b = w * NY; val i = min(floor(a).toInt(), NX - 1); val j = min(floor(b).toInt(), NY - 1); val f = a - i; val g = b - j
        gn[0] = id(i, j); gn[1] = id(i + 1, j); gn[2] = id(i, j + 1); gn[3] = id(i + 1, j + 1)
        gw[0] = ((1 - f) * (1 - g)).toFloat(); gw[1] = (f * (1 - g)).toFloat(); gw[2] = ((1 - f) * g).toFloat(); gw[3] = (f * g).toFloat()
        hand.fill(0f); for (k in 0 until 4) { val m = gn[k] - NJ; if (m >= 0) for (n in 0 until F) hand[n] += gw[k] * p.inv[n * F + m] }
        var s = 0.0; for (k in 0 until 4) if (gn[k] >= NJ) s += gw[k].toDouble() * hand[gn[k] - NJ]; handScale = 1 / s
        at(goal); goal.copyInto(want)
        pressed = 0
        for (n in NJ until N) { // where the finger presses: the nodes around it and how strongly the paper wants to curl there
            val ii = n / NJ; val jj = n % NJ; val di = ii.toDouble() / NX - u; val dj = jj * p.dy - w * h; val k = exp(-(di * di + dj * dj) / (2 * 0.13 * 0.13))
            if (k > 0.05 && ii < NX && jj > 0 && jj < NY) { pressAt[pressed] = n; pressBy[pressed++] = k.toFloat() }
        }
    }
    /** where the held point of the paper is */
    fun at(out: DoubleArray) { for (c in 0 until 3) { var s = 0.0; for (k in 0 until 4) s += gw[k].toDouble() * x[gn[k] * 3 + c]; out[c] = s } }

    /** how far the paper lets the held point go at height [py]: the square of the largest distance from the spine */
    private var lx = 0.0; private var ly = 0.0; private var lt = 0.0; private var lc = 0.0; private var lrx = 0.0; private var lry = 0.0; private var moved = false   // where the finger was last
    private var since = 0.0; private var reach = 1.0   // how long the page has been held; how far it may be pulled
    private fun span(py: Double): Double { val y0 = w * plate.h; var m = 9.0; for (j in 0 until NJ) { val s = j * plate.dy; m = min(m, (u * u + (s - y0) * (s - y0)) * reach * reach - (py - s) * (py - s)) }; return m }

    /** the hand moves to ([hx], [hy]); [lift] 0..1 is how taut it keeps the sheet, [curl] the curvature under the finger, ([rx], [ry]) the slant of the line of sight */
    fun move(hx: Double, hy: Double, taut: Double, curl: Double, rx: Double, ry: Double) {
        lx = hx; ly = hy; lt = taut; lc = curl; lrx = rx; lry = ry; moved = true; val e = min(since / TAKE, 1.0); val hold = e * e * (3 - 2 * e); val lift = taut * hold; reach = 1 - (1 - REACH) * hold   // the fingers first take hold, then lift: without this the sheet is kicked up and runs ahead of the hand
        val h = plate.h; val y0 = w * h; var top = 0.0; var px = hx; var py = hy
        fun put(at: Double): Double { // the finger is on the glass, the paper above the book: the point on the line of sight at this height
            px = hx + rx * at; py = clamp(hy + ry * at, -0.35 * h, 1.35 * h); var m = span(py); var t = 0
            while (m < 1e-4 && t < 24) { py += (y0 - py) * 0.2; m = span(py); t++ }                                  // further than the paper reaches: it stays taut
            val r = sqrt(max(m, 1e-4)); px = clamp(px, -r, r); top = sqrt(max(r * r - px * px, 0.0)); return max(rest(px, h), lift * top)
        }
        var lo = 0.0; var hi = 1.2; repeat(16) { val at = (lo + hi) / 2; if (put(at) > at) lo = at else hi = at }   // halving always settles; repeating z = put(z) could swing for ever and leave the paper beside the finger
        put(lo); val z = max(rest(px, h), min(lo, top))
        want[0] = px; want[1] = py; want[2] = z
        val dx = u - px; val dy = y0 - py; val l = hypot(dx, dy)
        if (l > 1e-3) { val k = curl * clamp(l / 0.45, 0.0, 1.0) / (l * l); fold[0] = k * dx * dx; fold[1] = k * dy * dy; fold[2] = k * dx * dy } else fold.fill(0.0)
    }

    private fun normals() {
        for (i in 0 until NI) for (j in 0 until NJ) {
            val a = id(min(i + 1, NX), j) * 3; val b = id(max(i - 1, 0), j) * 3; val c = id(i, min(j + 1, NY)) * 3; val d = id(i, max(j - 1, 0)) * 3; val o = id(i, j) * 3
            val ux = x[a] - x[b]; val uy = x[a + 1] - x[b + 1]; val uz = x[a + 2] - x[b + 2]; val vx = x[c] - x[d]; val vy = x[c + 1] - x[d + 1]; val vz = x[c + 2] - x[d + 2]
            val p = uy * vz - uz * vy; val q = uz * vx - ux * vz; val s = ux * vy - uy * vx; val l = 1f / max(sqrt(p * p + q * q + s * s), 1e-9f); nrm[o] = p * l; nrm[o + 1] = q * l; nrm[o + 2] = s * l
        }
    }

    private fun step() {
        since += DT; if (moved && since < TAKE + 2 * DT) move(lx, ly, lt, lc, lrx, lry)   // the grip closes even when the finger rests
        val p = plate; val h = p.h; val mdt = INERTIA / (DT * DT); val inv = p.inv; normals()
        for (c in 0 until 3) goal[c] += (want[c] - goal[c]) * 0.62                                                   // a hand has no infinite acceleration
        for (n in 0 until N) {
            val o = n * 3; var vn = v[o].toDouble() * nrm[o] + v[o + 1].toDouble() * nrm[o + 1] + v[o + 2].toDouble() * nrm[o + 2]; val gap = max(x[o + 2] - rest(x[o].toDouble(), h), 0.0)
            vn *= min((1.8 * abs(vn) * (1 + 0.10 / (gap + 0.03)).pow(1.5) + 2.2) * DT / INERTIA, 0.9)               // the air, thicker close to the page
            val m = p.area[n] * mdt
            for (c in 0 until 3) { v[o + c] = ((v[o + c] - vn * nrm[o + c]) * 0.985).toFloat(); if (c == 2) v[o + 2] = (v[o + 2] - G * DT / INERTIA).toFloat(); q[o + c] = if (n < NJ) x[o + c] else (x[o + c] + v[o + c] * DT).toFloat(); y[o + c] = (q[o + c] * m).toFloat() }
        }
        if (fold[0] + fold[1] > 1e-6) for (g in 0 until pressed) { // the natural curvature under the finger, as a force along the normal of the sheet
            val n = pressAt[g]; val c = D * p.area[n] * pressBy[g]; val a = c * fold[0] / (p.dx * p.dx); val b = c * fold[1] / (p.dy * p.dy); val t = c * fold[2] * 0.5 / (p.dx * p.dy); val o = n * 3
            for (e in 0 until 3) {
                val m = nrm[o + e].toDouble(); val am = (a * m).toFloat(); val bm = (b * m).toFloat(); val tm = (t * m).toFloat()
                y[(n - NJ) * 3 + e] += am; y[(n + NJ) * 3 + e] += am; y[(n - 1) * 3 + e] += bm; y[(n + 1) * 3 + e] += bm; y[o + e] = (y[o + e] - 2 * (a + b) * m).toFloat()
                y[(n + NJ + 1) * 3 + e] += tm; y[(n - NJ - 1) * 3 + e] += tm; y[(n + NJ - 1) * 3 + e] -= tm; y[(n - NJ + 1) * 3 + e] -= tm
            }
        }
        for (n in 0 until F) for (c in 0 until 3) { var s = 0.0; for (j in 0 until NJ) s += p.spine[n * NJ + j] * x[j * 3 + c]; val o = (n + NJ) * 3 + c; y[o] = (y[o] - s).toFloat() }
        val ea = p.ea; val eb = p.eb; val el = p.el
        repeat(iterations) {
            y.copyInto(r)
            for (e in el.indices) {
                val a = ea[e]; val b = eb[e]; val d0 = q[b] - q[a]; val d1 = q[b + 1] - q[a + 1]; val d2 = q[b + 2] - q[a + 2]; val k = KE.toFloat() * el[e] / sqrt(d0 * d0 + d1 * d1 + d2 * d2 + 1e-18f)
                r[b] += d0 * k; r[b + 1] += d1 * k; r[b + 2] += d2 * k; r[a] -= d0 * k; r[a + 1] -= d1 * k; r[a + 2] -= d2 * k
            }
            for (n in 0 until F) {
                var a = 0f; var b = 0f; var c = 0f; var m = n * F; var o = NJ * 3
                while (o < N * 3) { val k = inv[m++]; a += k * r[o]; b += k * r[o + 1]; c += k * r[o + 2]; o += 3 }
                val t = (n + NJ) * 3; q[t] = a; q[t + 1] = b; q[t + 2] = c
            }
            for (c in 0 until 3) { var s = 0.0; for (k in 0 until 4) s += gw[k].toDouble() * q[gn[k] * 3 + c]; val f = ((goal[c] - s) * handScale).toFloat(); for (n in 0 until F) q[(n + NJ) * 3 + c] += hand[n] * f }
            for (n in NJ until N) { val z = rest(q[n * 3].toDouble(), h).toFloat(); if (q[n * 3 + 2] < z) q[n * 3 + 2] = z }
        }
        v.fill(0f, 0, NJ * 3)                                 // the bound edge does not move, or it would leave the hand with the speed gravity has given it
        var top = 0.0
        for (n in NJ until N) {
            val o = n * 3; val touch = q[o + 2] <= rest(q[o].toDouble(), h) + 1e-5
            for (c in 0 until 3) { val s = (q[o + c].toDouble() - x[o + c]) / DT; v[o + c] = (if (touch) (if (c == 2) 0.0 else s * 0.6) else s).toFloat(); x[o + c] = q[o + c]; top = max(top, abs(s)) }
        }
        speed = top
    }

    /** advance by [dt] seconds in fixed steps; the number of steps made */
    fun update(dt: Double): Int { acc = min(acc + dt, 4 * DT); var n = 0; while (acc >= DT * 0.999) { step(); acc -= DT; n++ }; return n }

    /** everything that depends only on the page format [h], the height in page widths */
    private class Plate(val h: Double) {
        val dx = 1.0 / NX; val dy = h / NY; val area = DoubleArray(N); val inv: FloatArray; val spine = DoubleArray(F * NJ); val ea: IntArray; val eb: IntArray; val el: FloatArray
        init {
            for (i in 0 until NI) for (j in 0 until NJ) area[id(i, j)] = (if (i == 0 || i == NX) 0.5 else 1.0) * (if (j == 0 || j == NY) 0.5 else 1.0) * dx * dy
            val a = ArrayList<Int>(); val b = ArrayList<Int>(); val l = ArrayList<Double>(); fun edge(p: Int, q: Int, s: Double) { a.add(p); b.add(q); l.add(s) }
            val diagonal = hypot(dx, dy)
            for (i in 0 until NI) for (j in 0 until NJ) { if (i < NX) edge(id(i, j), id(i + 1, j), dx); if (j < NY) edge(id(i, j), id(i, j + 1), dy); if (i < NX && j < NY) { edge(id(i, j), id(i + 1, j + 1), diagonal); edge(id(i + 1, j), id(i, j + 1), diagonal) } }
            val k = DoubleArray(N * N)
            fun outer(n1: IntArray, w1: DoubleArray, n2: IntArray, w2: DoubleArray, c: Double) { for (p in n1.indices) for (q in n2.indices) k[n1[p] * N + n2[q]] += c * w1[p] * w2[q] }
            val xx = doubleArrayOf(1 / (dx * dx), -2 / (dx * dx), 1 / (dx * dx)); val yy = doubleArrayOf(1 / (dy * dy), -2 / (dy * dy), 1 / (dy * dy)); val t = 1 / (dx * dy); val xy = doubleArrayOf(t, -t, -t, t)
            for (i in 0 until NI) for (j in 0 until NJ) {
                val c = D * area[id(i, j)]; val inX = i in 1 until NX; val inY = j in 1 until NY
                val px = intArrayOf(id(max(i - 1, 0), j), id(i, j), id(min(i + 1, NX), j)); val py = intArrayOf(id(i, max(j - 1, 0)), id(i, j), id(i, min(j + 1, NY)))
                if (inX) outer(px, xx, px, xx, c); if (inY) outer(py, yy, py, yy, c); if (inX && inY) { outer(px, xx, py, yy, c * NU); outer(py, yy, px, xx, c * NU) }
                if (i < NX && j < NY) { val s = intArrayOf(id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)); outer(s, xy, s, xy, D * dx * dy * 2 * (1 - NU)) }
            }
            for (e in a.indices) { val p = a[e]; val q = b[e]; k[p * N + p] += KE; k[q * N + q] += KE; k[p * N + q] -= KE; k[q * N + p] -= KE }
            for (n in 0 until N) k[n * N + n] += area[n] * INERTIA / (DT * DT)
            val m = DoubleArray(F * F); for (p in 0 until F) { for (q in 0 until F) m[p * F + q] = k[(p + NJ) * N + q + NJ]; for (s in 0 until NJ) spine[p * NJ + s] = k[(p + NJ) * N + s] }
            invert(m, F); inv = FloatArray(F * F) { m[it].toFloat() }; ea = IntArray(a.size) { a[it] * 3 }; eb = IntArray(a.size) { b[it] * 3 }; el = FloatArray(a.size) { l[it].toFloat() }
        }
        private fun invert(a: DoubleArray, n: Int) { // symmetric positive definite, in place
            for (k in 0 until n) {
                val p = 1 / a[k * n + k]; a[k * n + k] = 1.0; for (j in 0 until n) a[k * n + j] *= p
                for (i in 0 until n) { if (i == k) continue; val f = a[i * n + k]; if (f == 0.0) continue; a[i * n + k] = 0.0; for (j in 0 until n) a[i * n + j] -= f * a[k * n + j] }
            }
        }
    }

    companion object {
        const val NX = 10; const val NY = 10; const val NI = NX + 1; const val NJ = NY + 1; const val N = NI * NJ
        private const val F = N - NJ; private const val G = 9.81 / 0.147; private const val D = G / (0.785 * 0.147 * 0.147 * 0.147 / 5e-4); private const val NU = 0.3
        private const val KE = 6.0e4; private const val DT = 1.0 / 120; private const val INERTIA = 1.5; private const val REACH = 0.96; private const val TAKE = 0.2; private const val BEND = 0.062
        private fun id(i: Int, j: Int) = i * NJ + j
        /** the height of a resting page at [x] */
        fun rest(x: Double, h: Double): Double { val a = abs(x); val d = a / h; val o = if (a < 1) (1 - a) / h else 0.0; return h * BEND * ((1 - exp(-d / 0.07)) - 0.9 * d * d - 0.42 * exp(-o / 0.04)) }
        private var cached: Plate? = null
        private fun plateFor(h: Double): Plate = cached?.takeIf { abs(it.h - h) < 1e-4 } ?: Plate(h).also { cached = it }
        /** prepares the matrix of a page format ahead of the first touch */
        fun prepare(h: Double) { plateFor(h) }
    }
}
