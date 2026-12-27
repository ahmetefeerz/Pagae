package com.ahmetefe.lumen.book

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * How the book looks: the desk and light, the paper tone, brightness, grain and animation speed. The web app sends the
 * reader's current settings, so the native book opens looking like the book the reader was just showing.
 * Pure Kotlin except for reading the JSON.
 */
data class BookLook(
    val envInner: DoubleArray = doubleArrayOf(0.190, 0.150, 0.112), val envOuter: DoubleArray = doubleArrayOf(0.016, 0.014, 0.015),
    val envGlow: DoubleArray = doubleArrayOf(0.020, 0.015, 0.010), val cloth: DoubleArray = doubleArrayOf(0.230, 0.150, 0.098),
    /** light tint of the paper under the room's light (the desk theme's) */
    val paper: DoubleArray = doubleArrayOf(1.0, 1.0, 1.0),
    /** colour of the page-block edges (follows the paper tone) */
    val edge: DoubleArray = doubleArrayOf(1.0, 1.0, 1.0),
    val tone: Tone? = null, val bright: Double = 1.0, val grain: Double = 1.0, val anim: Double = 1.0,
    val quality: String = "high", val title: String = "", val reduceMotion: Boolean = false,
    /** the closing cover, the reflection on the desk and the light that follows the phone (the web reader's cover settings) */
    val cover: Boolean = true, val reflect: Boolean = true, val tilt: Boolean = true, val reflectK: Double = 1.0, val material: String = "leather", val id: String = "",
    /** light shafts: on / off and their strength (0..1.5, the reader's slider) */
    val shafts: Boolean = true, val shaftK: Double = 0.5,
    /** the page-turn sound: on / off, its style and volume (the reader's sound settings) */
    val sound: Boolean = true, val soundStyle: String = "auto", val soundVolume: Double = 0.7,
) {
    /** what the graphics preset allows: the battery-saver preset draws neither reflection nor moving light */
    val reflectOn get() = reflect && quality != "low"
    val tiltOn get() = tilt && quality != "low"
    /** how strong the light shafts are drawn: the preset's ceiling times the reader's slider; 0 = not drawn */
    val shaftStrength get() = if (!shafts || !tiltOn) 0.0 else shaftK * when (quality) { "normal" -> 0.10; "high" -> 0.15; "ultra" -> 0.18; else -> 0.0 }
    /** tight shine, broad shine, mirror, mirror at grazing angles, tightness */
    val materialValues get() = MATERIALS[material] ?: MATERIALS.getValue("leather")
    /** background the page has before its picture arrives */
    fun blank(): IntArray { val t = tone; val c = if (t != null) t.bg else intArrayOf(252, 250, 246); return IntArray(3) { (c[it] * bright).toInt().coerceIn(0, 255) } }

    companion object {
        private fun rgb(a: JSONArray?, d: DoubleArray): DoubleArray { if (a == null || a.length() < 3) return d; return DoubleArray(3) { val v = a.optDouble(it, d[it]); if (v.isNaN()) d[it] else v.coerceIn(0.0, 4.0) } }
        private fun rgb255(a: JSONArray?): IntArray? { if (a == null || a.length() < 3) return null; return IntArray(3) { a.optInt(it, 0).coerceIn(0, 255) } }
        /** reads what the web app sends; anything missing or odd falls back to the default look. A bare quality name is accepted too. */
        fun parse(text: String?): BookLook {
            val d = BookLook(); val s = (text ?: "").trim()
            if (!s.startsWith("{")) return if (s in QUALITIES) d.copy(quality = s) else d
            val o = try { JSONObject(s) } catch (_: Exception) { return d }
            val env = o.optJSONObject("env"); val t = o.optJSONObject("tone"); val cv = o.optJSONObject("cover")
            val bg = rgb255(t?.optJSONArray("bg")); val fg = rgb255(t?.optJSONArray("fg"))
            fun num(k: String, lo: Double, hi: Double): Double { val v = o.optDouble(k, 1.0); return if (v.isNaN()) 1.0 else v.coerceIn(lo, hi) }
            return BookLook(rgb(env?.optJSONArray("inner"), d.envInner), rgb(env?.optJSONArray("outer"), d.envOuter), rgb(env?.optJSONArray("glow"), d.envGlow), rgb(o.optJSONArray("cloth"), d.cloth),
                rgb(o.optJSONArray("paper"), d.paper), rgb(o.optJSONArray("edge"), d.edge), if (bg != null && fg != null) Tone(bg, fg, t!!.optBoolean("inv", false)) else null,
                num("bright", 0.3, 1.0), num("grain", 0.0, 3.0), num("anim", 0.4, 3.0), o.optString("quality", "high").let { if (it in QUALITIES) it else "high" }, o.optString("title").take(200), o.optBoolean("reduceMotion", false),
                cv?.optBoolean("on", true) ?: true, cv?.optBoolean("reflect", true) ?: true, cv?.optBoolean("tilt", true) ?: true, (cv?.optDouble("reflectK", 1.0) ?: 1.0).let { if (it.isNaN()) 1.0 else it.coerceIn(0.0, 2.0) },
                (cv?.optString("material") ?: "leather").let { if (it in MATERIALS) it else "leather" }, o.optString("id").take(120),
                cv?.optBoolean("shafts", true) ?: true, (cv?.optDouble("shaftK", 0.5) ?: 0.5).let { if (it.isNaN()) 0.5 else it.coerceIn(0.0, 1.5) },
                o.optJSONObject("sound")?.optBoolean("on", true) ?: true, (o.optJSONObject("sound")?.optString("style") ?: "auto").let { if (it in PageSound.STYLES) it else "auto" },
                (o.optJSONObject("sound")?.optDouble("volume", 0.7) ?: 0.7).let { if (it.isNaN()) 0.7 else it.coerceIn(0.0, 1.0) })
        }
        val QUALITIES = setOf("low", "normal", "high", "ultra")
        val MATERIALS = mapOf("leather" to doubleArrayOf(0.22, 0.05, 0.05, 0.30, 38.0), "matte" to doubleArrayOf(0.07, 0.04, 0.02, 0.12, 18.0), "gloss" to doubleArrayOf(0.55, 0.08, 0.10, 0.55, 110.0))
    }
}

/**
 * A paper/ink pair laid over a page picture - the same arithmetic as the web reader's:
 *  - plain: white becomes the paper colour, black becomes the ink colour, everything between is mixed;
 *  - inverting (night papers): lightness is turned around while hue is kept, so coloured charts stay readable.
 */
class Tone(val bg: IntArray, val fg: IntArray, val inv: Boolean) {
    /** changes [px] (ARGB pixels) in place; [bright] below 1 darkens the result like a dimmed lamp */
    fun apply(px: IntArray, bright: Double = 1.0) {
        val br = bg[0]; val bgG = bg[1]; val bb = bg[2]; val fr = fg[0]; val fgG = fg[1]; val fb = fg[2]; val k = (bright.coerceIn(0.0, 1.0) * 256).toInt()
        if (inv) {
            val sr = (fr - br) / 255f; val sg = (fgG - bgG) / 255f; val sb = (fb - bb) / 255f
            for (i in px.indices) {
                val c = px[i]; val r = (c shr 16) and 255; val g = (c shr 8) and 255; val b = c and 255
                val y = 0.299f * r + 0.587f * g + 0.114f * b; val ny = 255f - y
                val o1 = (ny + r - y).coerceIn(0f, 255f); val o2 = (ny + g - y).coerceIn(0f, 255f); val o3 = (ny + b - y).coerceIn(0f, 255f)
                px[i] = pack(c, ((br + o1 * sr).toInt() * k) shr 8, ((bgG + o2 * sg).toInt() * k) shr 8, ((bb + o3 * sb).toInt() * k) shr 8)
            }
        } else {
            val kr = (br - fr) / 255f; val kg = (bgG - fgG) / 255f; val kb = (bb - fb) / 255f
            for (i in px.indices) {
                val c = px[i]
                px[i] = pack(c, ((fr + ((c shr 16) and 255) * kr).toInt() * k) shr 8, ((fgG + ((c shr 8) and 255) * kg).toInt() * k) shr 8, ((fb + (c and 255) * kb).toInt() * k) shr 8)
            }
        }
    }
    companion object {
        private fun pack(c: Int, r: Int, g: Int, b: Int) = (c and -0x1000000) or (r.coerceIn(0, 255) shl 16) or (g.coerceIn(0, 255) shl 8) or b.coerceIn(0, 255)
        /** brightness alone (no tone) */
        fun dim(px: IntArray, bright: Double) { val k = (bright.coerceIn(0.0, 1.0) * 256).toInt(); if (k >= 256) return
            for (i in px.indices) { val c = px[i]; px[i] = (c and -0x1000000) or (((((c shr 16) and 255) * k) shr 8) shl 16) or (((((c shr 8) and 255) * k) shr 8) shl 8) or (((c and 255) * k) shr 8) } }
    }
}

/**
 * Picks the drawing resolution: a ceiling from the graphics preset, then steps down while the phone keeps missing frames
 * (judged against its own screen rate). A phone that has kept the pace for a while (it was hot, or busy) gets one step back; if
 * that step turns out too much again, the next try waits four times as long. Pure Kotlin.
 */
class RenderScale(quality: String, private val fullW: Int, private val fullH: Int, startStep: Int = 0) {
    private val megapixels = when (quality) { "low" -> 2.6; "normal" -> 4.6; "ultra" -> 9.5; else -> 7.0 }
    private val base = min(1.0, sqrt(megapixels * 1e6 / max(fullW.toDouble() * fullH, 1.0)))
    var step = startStep.coerceIn(0, STEPS.size - 1); private set
    val scale get() = base * STEPS[step]
    val width get() = max(64, (fullW * scale).toInt()); val height get() = max(64, (fullH * scale).toInt())
    private var n = 0; private var late = 0; private var calm = 0
    private var patience = PATIENCE; private var tried = false

    /** one frame interval while something moved; [budgetMs] is the screen's frame time. Returns true when the resolution should change now. */
    fun frame(ms: Double, budgetMs: Double): Boolean {
        if (ms > 250) return false                          // a stall (app switch, GC pause), not a slow frame
        n++; if (ms > budgetMs * 1.35) late++
        if (n < WINDOW) return false
        val bad = late > WINDOW * 0.20; n = 0; late = 0
        if (bad) { if (tried && calm < 4) patience = min(patience * 4, 4096); tried = false; calm = 0; if (step < STEPS.size - 1) { step++; return true } }
        else if (++calm >= patience && step > 0) { calm = 0; tried = true; step--; return true }
        return false
    }
    companion object { val STEPS = doubleArrayOf(1.0, 0.9, 0.82, 0.74, 0.66, 0.6); const val WINDOW = 60; const val PATIENCE = 16 }
}

/** Zoom and pan of the book view, in the reader's terms: [zoom] 1..5, [pan] in screen units of -1..1. Pure Kotlin. */
class ZoomState {
    var zoom = 1.0; var zoomT = 1.0; var panX = 0.0; var panY = 0.0; var panTX = 0.0; var panTY = 0.0
    val active get() = zoom > 1.02 || zoomT > 1.02
    val animating get() = kotlin.math.abs(zoomT - zoom) > 0.002 || kotlin.math.abs(panTX - panX) > 0.001 || kotlin.math.abs(panTY - panY) > 0.001
    /** eases toward the target; returns true on the frame it arrives */
    fun step(dt: Double): Boolean {
        if (!animating) return false
        val k = 1 - kotlin.math.exp(-dt * 12); zoom += (zoomT - zoom) * k; panX += (panTX - panX) * k; panY += (panTY - panY) * k
        if (kotlin.math.abs(zoomT - zoom) <= 0.002) { zoom = zoomT; panX = panTX; panY = panTY; return true }
        return false
    }
    fun reset(now: Boolean) { zoomT = 1.0; panTX = 0.0; panTY = 0.0; if (now) { zoom = 1.0; panX = 0.0; panY = 0.0 } }
    /** keeps the book inside the screen: [b] is the pages' box at zoom 1 as x0, x1, y0, y1 in -1..1 */
    fun clamp(px: Double, py: Double, z: Double, b: DoubleArray): DoubleArray {
        if (z <= 1.0001) return doubleArrayOf(0.0, 0.0)
        fun fit(a0: Double, a1: Double, t: Double) = if (z * (a1 - a0) >= 2) min(max(t, 1 - z * a1), -1 - z * a0) else -z * (a0 + a1) / 2
        return doubleArrayOf(fit(b[0], b[1], px), fit(b[2], b[3], py))
    }
}

/**
 * The light that follows the phone: the raw sensor is noisy, so small shakes are ignored (dead band) and the light eases
 * toward the new position. [x], [y] run -1..1. The sensor thread calls [aim]; the drawing thread calls [step].
 */
class Tilt {
    @Volatile var tx = 0.0; private set
    @Volatile var ty = 0.0; private set
    @Volatile var have = false; private set
    var x = 0.0; private set
    var y = 0.0; private set
    /** [gamma] left-right and [beta] front-back lean in degrees, as a browser reports them; returns true when the light should move */
    fun aim(gamma: Double, beta: Double, landscape: Boolean): Boolean {
        have = true; val g = if (landscape) beta else gamma; val b = if (landscape) -gamma else beta - 40
        val nx = (g / 26).coerceIn(-1.0, 1.0); val ny = (b / 30).coerceIn(-1.0, 1.0)        // a lean of about 26 degrees carries the lamp all the way
        if (kotlin.math.abs(nx - tx) + kotlin.math.abs(ny - ty) < 0.03) return false
        tx = nx; ty = ny; return true
    }
    /** eases toward the aim; returns true while still moving */
    fun step(dt: Double): Boolean {
        val dx = tx - x; val dy = ty - y; if (kotlin.math.abs(dx) + kotlin.math.abs(dy) < 0.004) return false
        val k = 1 - kotlin.math.exp(-dt.coerceIn(0.0, 0.1) * 7); x += dx * k; y += dy * k; return true
    }
}
