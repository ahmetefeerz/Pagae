package com.ahmetefe.lumen.book

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

/**
 * The page-turn sound, synthesised on the phone (no audio files), the same recipe as the web app's sound.js: every turn is
 * built from four layers and re-randomised, so no two turns sound alike: lift tick → paper friction (crackling band noise)
 * → air whoosh (sweeping low-pass) → landing flap and a soft thump, panned with the turn's direction, through a tiny room
 * and a gentle compressor. [render] makes the samples (plain Kotlin, testable); [play] renders off the UI thread and plays.
 */
object PageSound {
    const val RATE = 44100
    class Kind(val band: Double, val q: Double, val rub: Double, val air: Double, val flapHz: Double, val thump: Double, val thumpGain: Double, val len: Double)
    val KINDS = mapOf(
        "thin" to Kind(4300.0, 0.9, 0.55, 0.30, 2900.0, 150.0, 0.10, 0.90), "page" to Kind(3300.0, 0.8, 0.60, 0.38, 2300.0, 120.0, 0.20, 1.00),
        "glossy" to Kind(5200.0, 1.3, 0.50, 0.28, 3600.0, 135.0, 0.14, 0.95), "heavy" to Kind(2300.0, 0.7, 0.62, 0.50, 1700.0, 85.0, 0.42, 1.12))
    val STYLES = listOf("auto", "soft", "crisp", "heavy")
    private val STYLE_KINDS = mapOf("auto" to listOf("thin", "page", "page", "glossy", "heavy"), "soft" to listOf("thin", "page"), "crisp" to listOf("glossy", "thin"), "heavy" to listOf("heavy"))
    private var lastKind: String? = null
    fun pickKind(style: String, rnd: Random = Random.Default): String { val pool = (STYLE_KINDS[style] ?: STYLE_KINDS.getValue("auto")).filter { it != lastKind }
        val list = pool.ifEmpty { STYLE_KINDS.getValue("auto") }; return list[rnd.nextInt(list.size)].also { lastKind = it } }

    // ---- building blocks ---------------------------------------------------------------------------------------------------
    /** Web Audio-style parameter automation: set, linear and exponential ramps */
    class Auto(private var v0: Double) { private val ev = ArrayList<Triple<Int, Double, Double>>()   // (kind 0 set / 1 lin / 2 exp, time, value)
        fun set(v: Double, t: Double) = apply { ev.add(Triple(0, t, v)) }; fun lin(v: Double, t: Double) = apply { ev.add(Triple(1, t, v)) }; fun exp(v: Double, t: Double) = apply { ev.add(Triple(2, t, v)) }
        fun at(t: Double): Double { var v = v0; var tPrev = 0.0
            for ((k, te, ve) in ev) { if (t < te) { return when (k) { 1 -> v + (ve - v) * ((t - tPrev) / (te - tPrev).coerceAtLeast(1e-9)); 2 -> if (v > 0 && ve > 0) v * (ve / v).pow((t - tPrev) / (te - tPrev).coerceAtLeast(1e-9)) else v; else -> v } }
                v = ve; tPrev = te }
            return v } }
    /** a biquad filter as Web Audio defines its band-pass (Q), low-pass and high-pass (Q in dB) */
    class Biquad(val type: String) { private var b0 = 0.0; private var b1 = 0.0; private var b2 = 0.0; private var a1 = 0.0; private var a2 = 0.0; private var x1 = 0.0; private var x2 = 0.0; private var y1 = 0.0; private var y2 = 0.0
        fun tune(f: Double, q: Double) { val w = 2 * PI * f.coerceIn(10.0, RATE / 2.0 - 10) / RATE; val cw = cos(w); val sw = sin(w)
            when (type) {
                "bandpass" -> { val al = sw / (2 * q.coerceAtLeast(1e-4)); val a0 = 1 + al; b0 = al / a0; b1 = 0.0; b2 = -al / a0; a1 = -2 * cw / a0; a2 = (1 - al) / a0 }
                "lowpass" -> { val al = sw / 2 * 10.0.pow(-q / 20); val a0 = 1 + al; b0 = (1 - cw) / 2 / a0; b1 = (1 - cw) / a0; b2 = b0; a1 = -2 * cw / a0; a2 = (1 - al) / a0 }
                else -> { val al = sw / 2 * 10.0.pow(-q / 20); val a0 = 1 + al; b0 = (1 + cw) / 2 / a0; b1 = -(1 + cw) / a0; b2 = b0; a1 = -2 * cw / a0; a2 = (1 - al) / a0 } } }
        fun run(x: Double): Double { val y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y } }

    private var noise: FloatArray? = null
    /** 3 s of pink-ish noise (Paul Kellet's filter, as the web), made once */
    private fun pink(): FloatArray = noise ?: FloatArray(RATE * 3).also { d -> var b0 = 0.0; var b1 = 0.0; var b2 = 0.0; var b3 = 0.0; var b4 = 0.0; var b5 = 0.0; var b6 = 0.0; val r = Random(7)
        for (i in d.indices) { val w = r.nextDouble() * 2 - 1
            b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980
            d[i] = ((b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11).toFloat(); b6 = w * 0.115926 }; noise = d }
    private fun crackle(len: Int, density: Double, r: Random): DoubleArray { val a = DoubleArray(len); var last = 0.5
        for (i in 0 until len) { val spike = if (r.nextDouble() < density) r.nextDouble() else 0.0; last = last * 0.55 + (0.35 + 0.65 * r.nextDouble() * r.nextDouble() + spike) * 0.45; a[i] = last.coerceIn(0.05, 1.4) }; return a }

    /**
     * One page turn as interleaved stereo samples (-1..1). dur in seconds, speed 0..1.5, forward = the sheet moves right to
     * left, light = a quiet snap-back (no landing), volume 0..1.
     */
    fun render(dur0: Double, speed: Double, forward: Boolean, light: Boolean, kind: String, volume: Double, r: Random = Random.Default): FloatArray {
        val K = KINDS[kind] ?: KINDS.getValue("page"); fun rnd(a: Double, b: Double) = a + r.nextDouble() * (b - a)
        val dur = (dur0 * K.len * rnd(0.94, 1.08)).coerceIn(0.16, 1.1); val vol = volume.coerceIn(0.0, 1.0)
        val energy = (0.55 + 0.45 * speed).coerceIn(0.4, 1.0) * (if (light) 0.45 else 1.0) * rnd(0.88, 1.0); val detune = rnd(0.88, 1.14)
        val total = ((dur * 1.1 + 0.35) * RATE).toInt(); val mono = DoubleArray(total); val src = pink()
        fun noiseAt(off: Int, i: Int) = src[(off + i) % src.size].toDouble()
        // 1) lift tick
        run { val bp = Biquad("bandpass").apply { tune(5200 * detune, 1.4) }; val g = Auto(0.0).set(0.0, 0.0).lin(0.5 * energy, 0.004).exp(0.001, 0.045); val off = r.nextInt(src.size); val n = (0.05 * RATE).toInt()
            for (i in 0 until minOf(n, total)) mono[i] += bp.run(noiseAt(off, i)) * g.at(i.toDouble() / RATE) }
        // 2) paper friction with fibrous crackle
        run { val t0 = 0.01; val bp = Biquad("bandpass"); val hp = Biquad("highpass").apply { tune(850.0, 1.0) }; val q = K.q * rnd(0.85, 1.2)
            val f = Auto(K.band * detune * 0.8).set(K.band * detune * 0.8, 0.0).lin(K.band * detune * 1.15, dur * 0.5).lin(K.band * detune * 0.9, dur)
            val peak = K.rub * rnd(0.85, 1.1); val g = Auto(0.0).set(0.0, 0.0).lin(peak, dur * 0.22).lin(peak * 0.85, dur * 0.62).lin(0.0001, dur * 0.94)
            val curve = crackle(96, 0.16, r); val off = r.nextInt(src.size); val s0 = (t0 * RATE).toInt(); val n = (dur * RATE).toInt()
            for (i in 0 until n) { val k = s0 + i; if (k >= total) break; val t = k.toDouble() / RATE; if (i % 32 == 0) bp.tune(f.at(t), q)
                val pos = i.toDouble() / n * (curve.size - 1); val ci = pos.toInt().coerceAtMost(curve.size - 2); val m = curve[ci] + (curve[ci + 1] - curve[ci]) * (pos - ci)
                mono[k] += hp.run(bp.run(noiseAt(off, i))) * m * g.at(t) } }
        // 3) air whoosh
        run { val lp = Biquad("lowpass"); val f = Auto(420 * detune).set(420 * detune, 0.0).exp(1700 * detune, dur * 0.42).exp(520.0, dur)
            val peak = K.air * rnd(0.8, 1.1); val g = Auto(0.0).set(0.0, 0.0).lin(peak, dur * 0.45).lin(0.0001, dur); val off = r.nextInt(src.size); val n = (dur * 1.05 * RATE).toInt()
            for (i in 0 until minOf(n, total)) { val t = i.toDouble() / RATE; if (i % 32 == 0) lp.tune(f.at(t), 0.9); mono[i] += lp.run(noiseAt(off, i)) * g.at(t) } }
        // 4) landing: a flap of paper and a soft thump
        if (!light) { val tl = dur * rnd(0.80, 0.88); val s0 = (tl * RATE).toInt()
            run { val bp = Biquad("bandpass").apply { tune(K.flapHz * detune, 0.9) }; val g = Auto(0.0).set(0.0, 0.0).lin(0.55 * energy, 0.006).exp(0.001, rnd(0.07, 0.11)); val off = r.nextInt(src.size)
                for (i in 0 until (0.14 * RATE).toInt()) { val k = s0 + i; if (k >= total) break; mono[k] += bp.run(noiseAt(off, i)) * g.at(i.toDouble() / RATE) } }
            run { val f = Auto(K.thump * rnd(0.9, 1.15) * 1.5).exp(K.thump * 0.7, 0.09); val g = Auto(0.0).set(0.0, 0.0).lin(K.thumpGain * energy, 0.006).exp(0.0005, 0.12); var ph = 0.0
                for (i in 0 until (0.16 * RATE).toInt()) { val k = s0 + i; if (k >= total) break; val t = i.toDouble() / RATE; ph += 2 * PI * f.at(t) / RATE; mono[k] += sin(ph) * g.at(t) } } }
        // master gain, the small room (short dark feedback delay), panning across the turn, a gentle compressor
        val master = vol * 2.3 * energy; val dl = (rnd(0.017, 0.029) * RATE).toInt(); val line = DoubleArray(dl + 1); var w = 0; val tone = Biquad("lowpass").apply { tune(2600.0, 1.0) }
        val out = FloatArray(total * 2); var env = 0.0; val atk = exp(-1.0 / (0.004 * RATE)); val rel = exp(-1.0 / (0.12 * RATE)); val thr = 10.0.pow(-14.0 / 20); val pA = if (forward) 0.32 else -0.32
        for (i in 0 until total) { val x = mono[i] * master; val delayed = line[w]; val tv = tone.run(delayed); line[w] = x + tv * 0.2; w = (w + 1) % line.size
            var y = x + tv * 0.16; val a = kotlin.math.abs(y); env = if (a > env) atk * env + (1 - atk) * a else rel * env + (1 - rel) * a
            if (env > thr) y *= (thr * (env / thr).pow(1 / 3.5)) / env
            val t = i.toDouble() / RATE; val p = if (t >= dur) -pA else pA + (-pA - pA) * (t / dur); val xp = (p + 1) / 2
            out[2 * i] = (y * cos(xp * PI / 2)).coerceIn(-1.0, 1.0).toFloat(); out[2 * i + 1] = (y * sin(xp * PI / 2)).coerceIn(-1.0, 1.0).toFloat() }
        return out
    }

    private val worker = Executors.newSingleThreadScheduledExecutor { Thread(it, "page-sound").apply { isDaemon = true } }
    /** one voice for all page turns: it is reused, and a new turn ends the one before, so two sheets never rustle over each other */
    private var track: AudioTrack? = null; private var idle: java.util.concurrent.ScheduledFuture<*>? = null
    private val asked = java.util.concurrent.atomic.AtomicInteger()
    private fun voice(): AudioTrack = track ?: AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build())
        .setBufferSizeInBytes(FRAMES * 4).setTransferMode(AudioTrack.MODE_STATIC).build().also { track = it }
    private fun quiet() { val t = track ?: return; if (t.playState == AudioTrack.PLAYSTATE_PLAYING) { t.setVolume(0f); t.pause(); t.flush() } }
    /** makes the noise and runs the recipe once, so the first turn does not sound late */
    fun warm() { worker.execute { try { pink(); render(0.3, 0.6, true, false, "page", 0.5) } catch (_: Throwable) { } } }
    /** silence at once: the book is no longer on the screen. The audio track is given back */
    fun stop() { asked.incrementAndGet(); worker.execute { try { idle?.cancel(false); quiet(); track?.release() } catch (_: Throwable) { } finally { track = null } } }
    /** renders and plays one turn (off the UI thread); does nothing when off or silent, or when the sound would come too late */
    fun play(on: Boolean, style: String, volume: Double, dur: Double = 0.4, forward: Boolean = true, light: Boolean = false, speed: Double = 0.6) {
        if (!on || volume <= 0) return
        val mine = asked.incrementAndGet(); val at = System.nanoTime()
        worker.execute { try {
            if (mine != asked.get()) return@execute                       // a newer turn is already waiting
            val s = render(dur, speed, forward, light, pickKind(style), volume); val late = (System.nanoTime() - at) / 1e9; if (mine != asked.get() || late > 0.16) return@execute
            val skip = (late * RATE).toInt() * 2; val pcm = ShortArray(FRAMES * 2) { val i = it + skip; if (i < s.size) (s[i] * 32767 * min(1f, it / 176f)).toInt().toShort() else 0 }   // what was lost while rendering is cut off, so the landing stays on time
            val t = voice(); quiet(); if (t.state == AudioTrack.STATE_INITIALIZED) t.stop(); t.write(pcm, 0, pcm.size); t.reloadStaticData(); t.setVolume(1f); t.play()
            idle?.cancel(false); idle = worker.schedule({ try { track?.release() } catch (_: Throwable) { } finally { track = null } }, 20, java.util.concurrent.TimeUnit.SECONDS)
        } catch (_: Throwable) { track = null } }
    }
    /** the longest turn that is rendered, in frames */
    private const val FRAMES = 68_900
}
