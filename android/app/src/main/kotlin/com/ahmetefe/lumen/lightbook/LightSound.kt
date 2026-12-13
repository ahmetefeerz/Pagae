package com.ahmetefe.lumen.lightbook

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Pagae's own little sounds for the reward moment, made on the phone (no sound files): a soft cloth-bound cover, a short breath of
 * paper, and a warm, quiet glint. Quiet by design, and silent when the phone is on silent or vibrate.
 */
class LightSound private constructor(private val tracks: Array<AudioTrack?>, private val vols: FloatArray = FloatArray(tracks.size) { 1f }) {
    fun play(i: Int) { try { tracks.getOrNull(i)?.let { it.stop(); it.reloadStaticData(); it.setVolume(vols.getOrElse(i) { 1f }); it.play() } } catch (_: Exception) { } }
    fun stop() { for (t in tracks) try { t?.pause() } catch (_: Exception) { } }
    fun release() { for (t in tracks) try { t?.release() } catch (_: Exception) { } }

    companion object {
        const val RATE = 44100
        /** null when sound should not play (phone on silent or vibrate) */
        fun make(ctx: Context, volume: Float): LightSound? {
            val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            if (am.ringerMode != AudioManager.RINGER_MODE_NORMAL) return null
            return LightSound(arrayOf(track(cover(), volume), track(paper(), volume * 0.8f), track(glint(), volume * 0.7f)))
        }
        private fun track(pcm: ShortArray, vol: Float): AudioTrack? = try {
            AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(pcm.size * 2).setTransferMode(AudioTrack.MODE_STATIC).build().also { it.write(pcm, 0, pcm.size); it.setVolume(vol) }
        } catch (_: Exception) { null }

        /** small deterministic noise, so the sounds are the same every time */
        private class Rnd(var s: Int) { fun next(): Float { s = s * 1103515245 + 12345; return ((s ushr 9) and 0x7fff) / 16384f - 1f } }
        private fun out(f: FloatArray): ShortArray { var peak = 1e-6f; for (x in f) peak = maxOf(peak, kotlin.math.abs(x)); return ShortArray(f.size) { (f[it] / peak * 0.9f * 32767f).toInt().toShort() } }

        /** the cover: a low, padded "thup" and the hiss of cloth over paper (band-passed noise), 190 ms */
        fun cover(): ShortArray {
            val n = (RATE * 0.19).toInt(); val f = FloatArray(n); val r = Rnd(7); var lp = 0f; var lp2 = 0f
            for (i in 0 until n) { val t = i / RATE.toFloat()
                val thump = sin(2 * PI.toFloat() * (92f - 40f * t) * t) * exp(-t * 34f) * 0.9f
                val x = r.next(); lp += 0.18f * (x - lp); lp2 += 0.05f * (lp - lp2); val band = (lp - lp2) * exp(-((t - 0.05f) * (t - 0.05f)) / 0.0018f) * 2.2f
                f[i] = (thump + band) * (1f - exp(-t * 400f)) }
            return out(f)
        }
        /** a page: a short, airy swish (high-passed noise with a soft rise and fall), 170 ms */
        fun paper(): ShortArray {
            val n = (RATE * 0.17).toInt(); val f = FloatArray(n); val r = Rnd(11); var prev = 0f; var hp = 0f; var lp = 0f
            for (i in 0 until n) { val t = i / RATE.toFloat(); val x = r.next(); hp = 0.86f * (hp + x - prev); prev = x; lp += 0.45f * (hp - lp)
                val env = (t / 0.035f).coerceAtMost(1f) * exp(-t * 16f) * (0.8f + 0.2f * sin(2 * PI.toFloat() * 31f * t))
                f[i] = lp * env * 0.6f }
            return out(f)
        }
        /**
         * Pagae's signature, played as the light rises: a warm, felt-soft rising D-major figure (D4 · A4 · D5 · F♯5, rolled 70 ms
         * apart) over a low cushioned pad, with the upper partials dying first so it settles warm, not bright. 1.25 s.
         */
        fun glint(): ShortArray {
            val n = (RATE * 1.25).toInt(); val f = FloatArray(n); val tau = 2 * PI.toFloat()
            val notes = floatArrayOf(293.66f, 440f, 587.33f, 739.99f); val gains = floatArrayOf(0.9f, 0.75f, 0.6f, 0.45f)
            for ((k, hz) in notes.withIndex()) { val on = (RATE * 0.07f * k).toInt()
                for (i in on until n) { val t = (i - on) / RATE.toFloat(); val att = 1f - exp(-t * 90f)
                    var s = 0f; for (h in 1..5) s += sin(tau * hz * h * (1f + 0.0007f * h) * t) * exp(-t * (2.2f + h * h * 0.9f)) / (h * h)
                    s += 0.35f * sin(tau * hz * 1.0021f * t) * exp(-t * 2.6f)                                  // a slightly detuned twin: warmth
                    f[i] += s * att * gains[k] } }
            for (i in 0 until n) { val t = i / RATE.toFloat()                                                      // the cushion under it
                f[i] += (sin(tau * 146.83f * t) * 0.5f + sin(tau * 73.42f * t) * 0.3f) * (1f - exp(-t * 14f)) * exp(-t * 2.4f) * 0.55f }
            for (i in n - 1 downTo 0) { val a = i - (RATE * 0.029).toInt(); val b = i - (RATE * 0.061).toInt(); val c = i - (RATE * 0.097).toInt()
                if (a >= 0) f[i] += f[a] * 0.2f; if (b >= 0) f[i] += f[b] * 0.13f; if (c >= 0) f[i] += f[c] * 0.08f }
            val fade = (RATE * 0.12).toInt(); for (i in 0 until fade) f[n - 1 - i] *= i / fade.toFloat()
            return out(f)
        }
}
}
