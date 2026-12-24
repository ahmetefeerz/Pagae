package com.ahmetefe.lumen.reading

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.content.ContextCompat
import com.ahmetefe.lumen.R
import kotlinx.coroutines.flow.MutableStateFlow
import java.util.Locale

/**
 * Reading aloud for reading mode, as a foreground service: it goes on with the screen off or the app in the background, shows
 * a media notification (pause, next paragraph, stop; also on the lock screen and from headphone buttons) and gives way to
 * calls and other sound. The text is spoken a few sentences at a time ([Speech.chunks]), so pausing is instant and the piece
 * being read can be highlighted; [state] tells the reading screen which paragraph and which piece.
 */
class ReadAloudService : Service(), TextToSpeech.OnInitListener {
    data class State(val ready: Boolean = false, val playing: Boolean = false, val para: Int = -1, val span: IntRange? = null, val failed: Boolean = false)
    class Voice(val name: String, val lang: String)

    companion object {
        val state = MutableStateFlow(State())
        val voices = MutableStateFlow<List<Voice>>(emptyList())
        @Volatile var paras: List<String> = emptyList()
        @Volatile var title: String = ""
        @Volatile var rate = 1f; @Volatile var pitch = 1f; @Volatile var voice = ""
        private const val PLAY = "play"; private const val PAUSE = "pause"; private const val NEXT = "next"; private const val PREV = "prev"; private const val STOP = "stop"
        private const val CHANNEL = "read_aloud"; private const val NOTE = 7301
        fun play(ctx: Context, from: Int) = ContextCompat.startForegroundService(ctx, Intent(ctx, ReadAloudService::class.java).setAction(PLAY).putExtra("from", from))
        fun pause(ctx: Context) = send(ctx, PAUSE); fun stop(ctx: Context) = send(ctx, STOP); fun next(ctx: Context) = send(ctx, NEXT); fun prev(ctx: Context) = send(ctx, PREV)
        private fun send(ctx: Context, a: String) { if (state.value.playing || state.value.para >= 0) try { ctx.startService(Intent(ctx, ReadAloudService::class.java).setAction(a)) } catch (_: Exception) { } }
    }

    private var tts: TextToSpeech? = null; private var ready = false; private var pendingFrom = -1
    private val main = Handler(Looper.getMainLooper())
    private var para = -1; private var pieces: List<String> = emptyList(); private var spans: List<IntRange> = emptyList(); private var piece = 0
    private var gen = 0; private var playing = false; private var lang = ""
    private lateinit var session: MediaSession; private var focus: AudioFocusRequest? = null; private var lostTransient = false
    private var wake: PowerManager.WakeLock? = null; private var foreground = false

    override fun onBind(intent: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate()
        tts = TextToSpeech(this, this)
        session = MediaSession(this, "PagaeReadAloud").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { resume() }; override fun onPause() { pauseNow() }; override fun onSkipToNext() { jump(1) }; override fun onSkipToPrevious() { jump(-1) }; override fun onStop() { stopAll() }
            })
            isActive = true
        }
        wake = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pagae:readaloud").apply { setReferenceCounted(false) }
    }
    override fun onInit(status: Int) {
        val t = tts ?: return; ready = status == TextToSpeech.SUCCESS
        if (!ready) { state.value = State(failed = true); return }
        t.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
        try { voices.value = t.voices?.filter { !it.isNetworkConnectionRequired || it.features?.contains("notInstalled") != true }?.sortedBy { it.locale.toLanguageTag() }?.map { Voice(it.name, it.locale.toLanguageTag()) } ?: emptyList() } catch (_: Exception) { }
        t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String?) { val (g, p, c) = parse(id) ?: return; main.post { if (g == gen && p == para && c < spans.size) publish(spans[c]) } }
            override fun onDone(id: String?) { val (g, p, c) = parse(id) ?: return; main.post { if (g == gen && p == para && c == piece && playing) advance() } }
            @Deprecated("old engines") override fun onError(id: String?) { onDone(id) }
            override fun onError(id: String?, code: Int) { onDone(id) }
        })
        state.value = state.value.copy(ready = true)
        if (pendingFrom >= 0) { val f = pendingFrom; pendingFrom = -1; startAt(f) }
    }
    private fun parse(id: String?): Triple<Int, Int, Int>? = id?.split(':')?.takeIf { it.size == 3 }?.let { Triple(it[0].toIntOrNull() ?: return null, it[1].toIntOrNull() ?: return null, it[2].toIntOrNull() ?: return null) }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            PLAY -> { goForeground(); val f = intent.getIntExtra("from", -1); if (f >= 0) { if (ready) startAt(f) else pendingFrom = f } else resume() }
            PAUSE -> pauseNow(); NEXT -> jump(1); PREV -> jump(-1); STOP -> stopAll()
        }
        return START_NOT_STICKY
    }

    private fun startAt(i: Int) {
        val list = paras; if (list.isEmpty()) { stopAll(); return }
        if (!takeFocus()) { publish(null); return }
        gen++; playing = true; para = i.coerceIn(0, list.size - 1); loadPara(); piece = 0; wake?.acquire(4 * 3600 * 1000L); speakPiece(); note()
    }
    private fun loadPara() {
        val text = paras.getOrNull(para) ?: ""; pieces = Speech.chunks(text, 220); spans = Speech.spans(text, pieces)   // about a sentence at a time: the highlight follows the voice closely
        val g = Speech.guess(text).ifEmpty { lang.ifEmpty { "" } }
        val t = tts ?: return
        if (voice.isNotEmpty()) { val v = try { t.voices?.firstOrNull { it.name == voice } } catch (_: Exception) { null }; if (v != null && t.voice?.name != v.name) t.voice = v }
        else if (g.isNotEmpty() && g != lang) { lang = g; try { t.language = Locale.forLanguageTag(g) } catch (_: Exception) { } }
        t.setSpeechRate(rate.coerceIn(0.4f, 3f)); t.setPitch(pitch.coerceIn(0.5f, 2f))
    }
    private fun speakPiece() {
        val t = tts ?: return
        if (piece >= pieces.size) { advance(); return }
        t.speak(pieces[piece], TextToSpeech.QUEUE_FLUSH, Bundle(), "$gen:$para:$piece")
        publish(spans.getOrNull(piece))
    }
    /** the next piece, or the next paragraph; the end of the text ends reading aloud */
    private fun advance() {
        piece++
        if (piece < pieces.size) { speakPiece(); return }
        if (para + 1 >= paras.size) { stopAll(); return }
        para++; loadPara(); piece = 0; while (pieces.isEmpty() && para + 1 < paras.size) { para++; loadPara() }
        speakPiece(); note()
    }
    private fun jump(d: Int) { if (paras.isEmpty()) return; val to = (if (para < 0) 0 else para + d).coerceIn(0, paras.size - 1); if (playing) startAt(to) else { para = to; loadPara(); piece = 0; publish(null); note() } }
    private fun pauseNow() { if (!playing) return; playing = false; gen++; tts?.stop(); wake?.let { if (it.isHeld) it.release() }; publish(spans.getOrNull(piece)); note() }
    private fun resume() { if (playing) return; if (para < 0) { startAt(0); return }; if (!takeFocus()) return; playing = true; gen++; loadPara(); wake?.acquire(4 * 3600 * 1000L); speakPiece(); note() }
    private fun stopAll() {
        playing = false; gen++; tts?.stop(); para = -1; pieces = emptyList(); spans = emptyList(); dropFocus(); wake?.let { if (it.isHeld) it.release() }
        state.value = State(ready = ready); session.setPlaybackState(PlaybackState.Builder().setState(PlaybackState.STATE_STOPPED, 0, 1f).build())
        if (foreground) { stopForeground(STOP_FOREGROUND_REMOVE); foreground = false }; stopSelf()
    }
    private fun publish(span: IntRange?) {
        state.value = State(ready = ready, playing = playing, para = para, span = span)
        session.setPlaybackState(PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_STOP)
            .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, para.toLong().coerceAtLeast(0), 1f).build())
    }

    // ---- sound focus: a call or another app's sound pauses reading; a short interruption resumes it ----------------------
    private val onFocus = AudioManager.OnAudioFocusChangeListener { change -> main.post {
        when (change) { AudioManager.AUDIOFOCUS_LOSS -> { lostTransient = false; pauseNow() }; AudioManager.AUDIOFOCUS_LOSS_TRANSIENT, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> { if (playing) { lostTransient = true; pauseNow() } }
            AudioManager.AUDIOFOCUS_GAIN -> if (lostTransient) { lostTransient = false; resume() } } } }
    private fun takeFocus(): Boolean {
        val am = getSystemService(AUDIO_SERVICE) as AudioManager
        return if (Build.VERSION.SDK_INT >= 26) { val r = focus ?: AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setOnAudioFocusChangeListener(onFocus).build().also { focus = it }
            am.requestAudioFocus(r) != AudioManager.AUDIOFOCUS_REQUEST_FAILED }
        else @Suppress("DEPRECATION") (am.requestAudioFocus(onFocus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN) != AudioManager.AUDIOFOCUS_REQUEST_FAILED)
    }
    private fun dropFocus() { val am = getSystemService(AUDIO_SERVICE) as AudioManager; if (Build.VERSION.SDK_INT >= 26) focus?.let { am.abandonAudioFocusRequest(it) } else @Suppress("DEPRECATION") am.abandonAudioFocus(onFocus) }

    // ---- the media notification ----------------------------------------------------------------------------------------
    private fun goForeground() { if (foreground) return; val n = build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(NOTE, n); foreground = true }
    private fun note() { if (!foreground) return; try { (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(NOTE, build()) } catch (_: Exception) { } }
    private fun action(icon: Int, label: String, a: String) = Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), label,
        PendingIntent.getService(this, a.hashCode(), Intent(this, ReadAloudService::class.java).setAction(a), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build()
    private fun build(): Notification {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) nm.createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.rd_channel), NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 1, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
        val text = paras.getOrNull(para)?.take(140) ?: ""
        return b.setSmallIcon(R.drawable.ic_notification).setContentTitle(title.ifBlank { getString(R.string.rd_aloud) }).setContentText(text).setContentIntent(open).setOngoing(playing).setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(action(android.R.drawable.ic_media_previous, getString(R.string.rd_prev), PREV))
            .addAction(if (playing) action(android.R.drawable.ic_media_pause, getString(R.string.rd_pause), PAUSE) else action(android.R.drawable.ic_media_play, getString(R.string.rd_play), PLAY))
            .addAction(action(android.R.drawable.ic_media_next, getString(R.string.rd_next), NEXT))
            .addAction(action(android.R.drawable.ic_menu_close_clear_cancel, getString(R.string.rd_stop), STOP))
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2)).build()
    }

    override fun onDestroy() { gen++; try { tts?.stop(); tts?.shutdown() } catch (_: Exception) { }; tts = null; dropFocus(); session.release(); wake?.let { if (it.isHeld) it.release() }; state.value = State(); super.onDestroy() }
}
