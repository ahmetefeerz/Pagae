package com.ahmetefe.lumen

import android.media.AudioManager
import android.speech.SpeechRecognizer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SceneAudioTest {
    @Test fun soundsOnlyOnAPhoneThatRingsAndWhereNothingElsePlays() {
        assertTrue(SceneAudio.allowed(AudioManager.RINGER_MODE_NORMAL, false)); assertFalse(SceneAudio.allowed(AudioManager.RINGER_MODE_NORMAL, true))
        assertFalse(SceneAudio.allowed(AudioManager.RINGER_MODE_SILENT, false)); assertFalse(SceneAudio.allowed(AudioManager.RINGER_MODE_VIBRATE, false))
    }

    @Test fun aCallOrAnotherAppEndsIt() {
        assertEquals("loss", SceneAudio.word(AudioManager.AUDIOFOCUS_LOSS)); assertEquals("loss", SceneAudio.word(AudioManager.AUDIOFOCUS_LOSS_TRANSIENT))
        assertEquals("duck", SceneAudio.word(AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK)); assertEquals("back", SceneAudio.word(AudioManager.AUDIOFOCUS_GAIN)); assertNull(SceneAudio.word(99))
    }

    @Test fun loudnessStaysBetweenNothingAndOne() {
        assertEquals("0.0", VoiceInput.level(-2f)); assertEquals("0.0", VoiceInput.level(-40f)); assertEquals("0.5", VoiceInput.level(4f)); assertEquals("1.0", VoiceInput.level(30f)); assertEquals("0", VoiceInput.level(Float.NaN))
    }

    @Test fun everyErrorHasAWordThePageKnows() {
        assertEquals("none", VoiceInput.reason(SpeechRecognizer.ERROR_NO_MATCH)); assertEquals("permission", VoiceInput.reason(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS)); assertEquals("network", VoiceInput.reason(SpeechRecognizer.ERROR_NETWORK)); assertEquals("failed", VoiceInput.reason(12345))
    }
}
