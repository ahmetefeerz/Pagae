package com.ahmetefe.lumen.book

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

/** the page-turn synthesiser: a real, bounded, panned sound; quieter when light; every kind and style */
class PageSoundTest {
    private fun rms(s: FloatArray, ch: Int, from: Double, to: Double): Double { val n = s.size / 2; val a = (n * from).toInt(); val b = (n * to).toInt(); var sum = 0.0
        for (i in a until b) sum += s[2 * i + ch] * s[2 * i + ch].toDouble(); return Math.sqrt(sum / maxOf(1, b - a)) }

    @Test fun a_turn_is_audible_bounded_and_moves_across() {
        for (kind in PageSound.KINDS.keys) {
            val s = PageSound.render(0.42, 0.6, true, false, kind, 0.7, Random(3)); assertEquals(0, s.size % 2)
            val peak = s.maxOf { Math.abs(it) }; assertTrue("$kind peak $peak", peak in 0.02f..1f)
            assertTrue("$kind forward starts on the right", rms(s, 1, 0.0, 0.25) > rms(s, 0, 0.0, 0.25))
            val back = PageSound.render(0.42, 0.6, false, false, kind, 0.7, Random(3)); assertTrue("$kind backward starts on the left", rms(back, 0, 0.0, 0.25) > rms(back, 1, 0.0, 0.25))
        }
        val full = PageSound.render(0.42, 0.6, true, false, "page", 0.7, Random(5)); val light = PageSound.render(0.42, 0.6, true, true, "page", 0.7, Random(5))
        assertTrue("a snap-back is quieter", rms(light, 0, 0.0, 1.0) < rms(full, 0, 0.0, 1.0))
        assertTrue("silent at volume 0", PageSound.render(0.42, 0.6, true, false, "page", 0.0, Random(1)).all { it == 0f })
        val r = Random(9); val picks = (0 until 40).map { PageSound.pickKind("auto", r) }; assertTrue("never the same kind twice in a row", picks.zipWithNext().none { it.first == it.second })
        assertTrue(PageSound.pickKind("heavy", r) == "heavy")
    }
}
