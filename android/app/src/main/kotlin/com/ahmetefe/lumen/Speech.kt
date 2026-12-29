package com.ahmetefe.lumen

import android.content.Context
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

/** Read-aloud through the phone's own speech engine. Events go back to the page as (event, utterance id). */
class Speech(ctx: Context, private val onEvent: (event: String, id: String?) -> Unit) {
    @Volatile var ready = false; private set
    private var tts: TextToSpeech? = null
    /** 0 .. 1, on top of the volume of the phone */
    @Volatile var volume = 1f

    init {
        tts = TextToSpeech(ctx) { status ->
            ready = status == TextToSpeech.SUCCESS
            if (ready) tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) = onEvent("start", id)
                /** the next word begins: only that it does goes to the page, so the scene can move with the rhythm of the speech */
                override fun onRangeStart(id: String?, start: Int, end: Int, frame: Int) = onEvent("word", id)
                override fun onDone(id: String?) = onEvent("done", id)
                @Deprecated("kept for older engines") override fun onError(id: String?) = onEvent("error", id)
            })
        }
    }

    /** [{"n":name,"l":language tag,"o":works offline}] */
    fun voicesJson(): String {
        val sb = StringBuilder("[")
        try {
            val voices = if (ready) tts?.voices else null
            var first = true
            voices?.forEach { v ->
                if (!first) sb.append(','); first = false
                sb.append("{\"n\":\"").append(clean(v.name)).append("\",\"l\":\"").append(v.locale.toLanguageTag()).append("\",\"o\":").append(!v.isNetworkConnectionRequired).append('}')
            }
        } catch (_: Exception) { /* no voices */ }
        return sb.append(']').toString()
    }

    /** must be called on the UI thread */
    fun speak(id: String, text: String, lang: String?, voice: String?, rate: Float, pitch: Float) {
        val t = tts; if (!ready || t == null) { onEvent("error", id); return }
        try {
            var set = false
            if (!voice.isNullOrEmpty()) t.voices?.firstOrNull { clean(it.name) == voice }?.let { t.voice = it; set = true }
            if (!set && !lang.isNullOrEmpty()) t.language = Locale.forLanguageTag(lang)
            t.setSpeechRate(rate.coerceIn(0.3f, 3f)); t.setPitch(pitch.coerceIn(0.5f, 2f))
            val max = TextToSpeech.getMaxSpeechInputLength(); val s = if (text.length > max) text.substring(0, max) else text
            if (t.speak(s, TextToSpeech.QUEUE_FLUSH, Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume.coerceIn(0f, 1f)) }, id) != TextToSpeech.SUCCESS) onEvent("error", id)
        } catch (_: Exception) { onEvent("error", id) }
    }

    fun stop() { try { if (ready) tts?.stop() } catch (_: Exception) { } }
    fun shutdown() { try { tts?.stop(); tts?.shutdown() } catch (_: Exception) { } }
    private fun clean(name: String) = name.replace(Regex("[^A-Za-z0-9_.-]"), "_")
}
