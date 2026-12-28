package com.ahmetefe.lumen

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/**
 * A spoken question, without leaving the page. The phone's own speech service listens; Pagae gets the words and how loud it is right now, never
 * the sound itself, and keeps neither. Events for the page as (event, text): start, level (0 .. 1, at most 20 a second), part, text, end,
 * error (a word). All of it must be called on the UI thread.
 */
class VoiceInput(private val context: Context, private val say: (String, String) -> Unit) : RecognitionListener {
    private var rec: SpeechRecognizer? = null; private var last = 0L

    fun has(): Boolean = SpeechRecognizer.isRecognitionAvailable(context)

    fun start(lang: String?) {
        stop(); last = 0L; val r = SpeechRecognizer.createSpeechRecognizer(context); rec = r; r.setRecognitionListener(this)
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        if (!lang.isNullOrEmpty() && lang.length < 12) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang); r.startListening(i)
    }

    /** the reader is done speaking; the words still come */
    fun finish() { rec?.stopListening() }
    /** at once, without words */
    fun stop() { rec?.let { rec = null; it.cancel(); it.destroy() } }

    private fun over(event: String, text: String) { stop(); say(event, text) }

    override fun onReadyForSpeech(p: Bundle?) = say("start", "")
    override fun onRmsChanged(db: Float) { val now = System.nanoTime() / 1_000_000; if (rec != null && now - last >= 50) { last = now; say("level", level(db)) } }
    override fun onPartialResults(b: Bundle?) { first(b)?.let { say("part", it) } }
    override fun onResults(b: Bundle?) { val t = first(b); if (t == null) over("error", "none") else over("text", t) }
    override fun onEndOfSpeech() = say("end", "")
    override fun onError(code: Int) { if (rec != null) over("error", reason(code)) }
    override fun onBeginningOfSpeech() = Unit
    override fun onBufferReceived(b: ByteArray?) = Unit
    override fun onEvent(type: Int, p: Bundle?) = Unit
    private fun first(b: Bundle?): String? = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() }

    companion object {
        /** the services give about -2 (quiet) to 10 (loud) */
        fun level(db: Float): String = if (!db.isFinite()) "0" else ((db + 2f) / 12f).coerceIn(0f, 1f).let { Math.round(it * 100) / 100f }.toString()
        fun reason(code: Int): String = when (code) {
            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "none"
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permission"
            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "network"
            else -> "failed"
        }
    }
}
