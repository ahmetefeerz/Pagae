package com.ahmetefe.lumen.reading

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechTest {
    @Test fun splits_and_guesses_like_the_web_app() {
        val a = JSONArray(javaClass.classLoader!!.getResource("speech_golden.json")!!.readText())
        for (i in 0 until a.length()) { val o = a.getJSONObject(i); val t = o.getString("t")
            fun list(k: String) = o.getJSONArray(k).let { j -> List(j.length()) { j.getString(it) } }
            assertEquals("chunks of #$i", list("c"), Speech.chunks(t)); assertEquals("short chunks of #$i", list("c80"), Speech.chunks(t, 80)); assertEquals("language of #$i", o.getString("g"), Speech.guess(t))
            val sp = Speech.spans(t, Speech.chunks(t, 80)); val f = Speech.fold(t); for ((k, r) in sp.withIndex()) assertEquals(Speech.chunks(t, 80)[k], f.substring(r.first, r.last + 1))
            assertTrue(sp.zipWithNext().all { (x, y) -> x.last < y.first })
        }
    }
}
