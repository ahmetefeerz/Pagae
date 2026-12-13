package com.ahmetefe.lumen.lightbook

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * "The light of knowledge": what the little book does at time t, as plain numbers (no GL here, so it is tested on the JVM).
 * The book lies open-able on its back cover, pages up; the camera looks at it from the front and above. The top half of the
 * book (front cover and half of the pages) turns over a hinge along the spine, a few loose sheets peel off after it, and light
 * rises from the gutter between the two halves.
 */
class LightBookScene(val mode: Mode, val first: Boolean, val lite: Boolean) {
    enum class Mode { INTRO, REWARD }

    // ---- the book (scene units: a page is 1.0 wide and 1.4 deep) ----------------------------------------------------------
    val w = 1.0f; val h = 1.4f; val block = 0.16f; val coverT = 0.028f; val overhang = 0.03f
    val sheets = 3

    // ---- timing (seconds) ------------------------------------------------------------------------------------------------
    /** intro: arrival 0-0.4, opening 0.4-1.2, light 1.2-2.1, transition 2.1-3.0 */
    private val arriveEnd = if (mode == Mode.INTRO) 0.40f else 0.30f
    private val openEnd = if (mode == Mode.INTRO) 1.20f else 0.85f
    private val lightEnd = if (mode == Mode.INTRO) (if (first) 2.25f else 2.10f) else (if (first) 1.75f else 1.45f)
    /** never longer than 3 s (the first run holds the light a little longer and hands over a little faster) */
    val end = if (mode == Mode.INTRO) lightEnd + (if (first) 0.75f else 0.90f) else lightEnd + 0.55f
    /** when the reward text appears (the page has opened and the light is up) */
    val textAt = if (mode == Mode.REWARD) openEnd + 0.15f else Float.MAX_VALUE
    val coverSound = arriveEnd + 0.02f
    val pageSound = arriveEnd + 0.22f
    val chimeSound = openEnd + 0.02f
    /** the moment the intro starts to hand over to the app (the app must be ready by then, or the light waits) */
    val handover = lightEnd + 0.20f

    private fun clamp01(x: Float) = min(1f, max(0f, x))
    private fun seg(t: Float, a: Float, b: Float) = clamp01((t - a) / (b - a))
    private fun smooth(x: Float) = x * x * (3f - 2f * x)
    private fun easeOutCubic(x: Float) = 1f - (1f - x).pow(3)
    private fun easeInOutCubic(x: Float) = if (x < 0.5f) 4f * x * x * x else 1f - (-2f * x + 2f).pow(3) / 2f
    /** a hinge with weight: quick to leave, slows as it lays down (a critically damped settle, no bounce) */
    private fun hinge(x: Float): Float { if (x <= 0f) return 0f; if (x >= 1f) return 1f; val e = 1f - (1f + 6f * x) * exp(-6f * x); val e1 = 1f - 7f * exp(-6f); return e / e1 }

    class Frame {
        var appear = 0f; var scale = 1f; var yaw = 0f; var lift = 0f
        /** the top half's angle (0 closed, PI open) and where the closed book sits (it moves to the centre as it opens) */
        var open = 0f; var shift = 0f; var openAmt = 0f
        val sheetBase = FloatArray(3); val sheetBend = FloatArray(3)
        /** light: strength 0..1, how high the beam has risen 0..1, the haze drift */
        var light = 0f; var rise = 0f; var drift = 0f
        /** hand-over: the glow that widens, the overlay's own opacity, the book fading into the light */
        var widen = 0f; var alpha = 1f; var bookFade = 0f; var bookGone = 0f
        var textIn = 0f; var time = 0f
        /** the stars behind the book (opening only): 0 while it is shut, rising with the opening and the light, gone into the last bloom */
        var stars = 0f
    }

    /** everything at time [t]. While the app is not ready the caller stops [t] at [handover] and passes the real time as
     *  [breathe]: the light then breathes gently instead of handing over to an empty screen. */
    fun at(t: Float, f: Frame, breathe: Float = -1f): Frame {
        val t0 = if (breathe >= 0f) breathe else t
        f.time = t0; f.scale = 1f   // the frame is reused: every value is set again (scale was left over from the frame before)
        val a = easeOutCubic(seg(t, 0f, arriveEnd))
        f.appear = smooth(seg(t, 0f, arriveEnd));   // light comes up softly from the dark; size and turn settle a little faster f.scale = (if (mode == Mode.INTRO) 0.9f else 0.78f) + (1f - (if (mode == Mode.INTRO) 0.9f else 0.78f)) * a
        f.yaw = -0.14f * (1f - a)
        f.lift = 0.012f * sin(t0 * 1.7f) + 0.03f * (1f - a)                                 // floating, settling as it arrives
        val o = seg(t, arriveEnd, openEnd + 0.05f)
        f.open = (PI.toFloat() * 0.985f) * hinge(o)
        f.openAmt = smooth(clamp01(f.open / PI.toFloat()))
        f.shift = -w / 2f * (1f - f.openAmt)
        // loose sheets: each lets go a little later than the one above it, bends while it flies, lies flat when it lands
        for (i in 0 until sheets) {
            val start = arriveEnd + 0.06f + 0.07f * i; val stop = openEnd + 0.12f + 0.06f * i
            val s = hinge(seg(t, start, stop)); val ang = PI.toFloat() * (0.975f - 0.006f * i) * s
            f.sheetBase[i] = ang
            f.sheetBend[i] = -0.9f * sin(PI.toFloat() * s) * (0.75f + 0.08f * i)          // the free edge trails behind the hinge
        }
        // 1.8: the light starts while the book is still opening and grows along a half sine, so the motion never stalls
        // between "open" and "light" (the old curve slowed to a quarter at 1.25-1.37 s, then rushed 3x: the pause people saw)
        val l = seg(t, openEnd - 0.40f, lightEnd)
        f.light = 0.5f - 0.5f * cos(PI.toFloat() * l); f.rise = smooth(seg(t, openEnd - 0.32f, lightEnd + 0.1f)); f.drift = t0
        f.scale *= 1f + 0.035f * smooth(seg(t, openEnd - 0.30f, lightEnd + 0.3f))   // a slow push-in carries the eye through the hand-over
        if (mode == Mode.INTRO) {
            val hv = seg(t, lightEnd, end)
            f.widen = easeInOutCubic(hv)
            if (hv > 0f) f.light = max(f.light, 1f + 0.35f * sin(PI.toFloat() * min(1f, hv * 1.4f)))   // the light's last bloom
            f.bookFade = smooth(seg(t, lightEnd + 0.2f, end - 0.15f))
            f.alpha = 1f - smooth(seg(t, end - 0.45f, end))
            f.bookGone = smooth(seg(t, end - 0.55f, end - 0.2f))   // the book goes into its light a moment before the light lets go
        } else {
            val out = seg(t, lightEnd, end)
            f.textIn = easeOutCubic(seg(t, textAt, textAt + 0.35f)) * (1f - smooth(seg(t, end - 0.25f, end)))
            f.bookFade = smooth(out); f.scale *= 1f - 0.25f * smooth(out); f.widen = 0.35f * smooth(out)
            f.alpha = 1f - smooth(seg(t, end - 0.3f, end)); f.bookGone = 0f
        }
        if (breathe >= 0f) f.light *= 1f + 0.07f * sin((breathe - handover) * 2.4f)
        f.stars = if (mode == Mode.INTRO) min(1.15f, 0.25f * f.openAmt + 0.9f * min(f.light, 1f)) * (1f - smooth(seg(f.widen, 0.05f, 0.75f))) else 0f
        return f
    }

    // ---- geometry helpers shared with the shaders (and checked by the tests) ---------------------------------------------
    /** a point of loose sheet i at s (0 hinge .. 1 free edge), in the hinge's plane: constant-curvature arc */
    fun sheetPoint(base: Float, bend: Float, s: Float): Pair<Float, Float> {
        val k = bend; val L = w - 0.02f
        return if (kotlin.math.abs(k) < 1e-4f) Pair(L * s * cos(base), L * s * sin(base))
        else Pair(L * (sin(base + k * s) - sin(base)) / k, -L * (cos(base + k * s) - cos(base)) / k)
    }
    /** the page surface height near the gutter of the open book: it dips into the spine and rises over the page */
    fun pageDip(x: Float, openAmt: Float): Float { val ax = kotlin.math.abs(x); return openAmt * (-0.075f * exp(-ax / 0.06f) + 0.035f * sin(PI.toFloat() * min(1f, ax / w)) ) }
}
