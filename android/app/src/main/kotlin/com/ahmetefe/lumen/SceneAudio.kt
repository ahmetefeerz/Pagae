package com.ahmetefe.lumen

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper

/**
 * Whether the quiet sound of Efai's surroundings may be heard (web/js/efsound.js makes it; nothing is played here).
 *
 * It stays silent while the phone is on silent or vibrate and while another app plays. It holds the audio focus while it sounds, so a call or
 * another app ends it, and it ends when headphones are pulled out or the phone is set to silent. Why it ended goes back as one word:
 * loss, duck, back, noisy.
 *
 * talk: the same for the guide of the Cosmic Collection (web/js/efguide.js). Who asks for it hears it also on a silent phone and over quiet music, which steps
 * back; when it begins by itself it keeps the rules above.
 */
class SceneAudio(private val context: Context, private val talk: Boolean = false, private val say: (String) -> Unit) {
    private val manager get() = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(if (talk) AudioAttributes.CONTENT_TYPE_SPEECH else AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    private var request: AudioFocusRequest? = null; var on = false; private set
    private val listener = AudioManager.OnAudioFocusChangeListener { change -> word(change)?.let { if (it == "loss") release(); say(it) } }
    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) {
            val quiet = !talk && i?.action == AudioManager.RINGER_MODE_CHANGED_ACTION && manager?.ringerMode != AudioManager.RINGER_MODE_NORMAL
            if (i?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY || quiet) { release(); say("noisy") }
        }
    }

    /** @return false when it must stay silent now */
    @Synchronized fun start(asked: Boolean = false, own: Boolean = false): Boolean {
        if (on) return true; val m = manager ?: return false; if (!asked && !allowed(m.ringerMode, m.isMusicActive && !own)) return false; if (m.mode != AudioManager.MODE_NORMAL) return false /* a call */
        val got = if (Build.VERSION.SDK_INT >= 26) {
            val r = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attributes).setWillPauseWhenDucked(false).setOnAudioFocusChangeListener(listener, Handler(Looper.getMainLooper())).build(); request = r; m.requestAudioFocus(r)
        } else @Suppress("DEPRECATION") m.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        if (got != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { request = null; return false }
        on = true; val f = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY).apply { addAction(AudioManager.RINGER_MODE_CHANGED_ACTION) }
        // both are broadcasts of the system itself, so nobody else has to be let in
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(receiver, f, Context.RECEIVER_NOT_EXPORTED) else @Suppress("UnspecifiedRegisterReceiverFlag") context.registerReceiver(receiver, f)
        return true
    }

    @Synchronized fun release() {
        if (!on) return; on = false; try { context.unregisterReceiver(receiver) } catch (_: IllegalArgumentException) { /* was not registered */ }
        val m = manager ?: return; if (Build.VERSION.SDK_INT >= 26) request?.let { m.abandonAudioFocusRequest(it) } else @Suppress("DEPRECATION") m.abandonAudioFocus(listener); request = null
    }

    companion object {
        fun allowed(ringer: Int, music: Boolean): Boolean = ringer == AudioManager.RINGER_MODE_NORMAL && !music
        fun word(change: Int): String? = when (change) {
            AudioManager.AUDIOFOCUS_LOSS, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> "loss"
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> "duck"
            AudioManager.AUDIOFOCUS_GAIN -> "back"
            else -> null
        }
    }
}
