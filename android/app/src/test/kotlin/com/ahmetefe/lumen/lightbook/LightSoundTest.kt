package com.ahmetefe.lumen.lightbook

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** the reward's three little sounds (the only sounds left in the light book: the opening and the library riffle are silent) */
class LightSoundTest {
    private val all by lazy { listOf(LightSound.cover(), LightSound.paper(), LightSound.glint()) }

    @Test fun shortAndNotClipped() {
        for (pcm in all) {
            assertTrue("under 1.5 s", pcm.size in 1..(LightSound.RATE * 3 / 2))
            val peak = pcm.maxOf { kotlin.math.abs(it.toInt()) }
            assertTrue("peak $peak below full scale", peak in 1..32700)
        }
    }

    @Test fun sameEveryTime() {
        assertArrayEquals(LightSound.cover(), LightSound.cover())
        assertArrayEquals(LightSound.paper(), LightSound.paper())
        assertArrayEquals(LightSound.glint(), LightSound.glint())
    }
}
