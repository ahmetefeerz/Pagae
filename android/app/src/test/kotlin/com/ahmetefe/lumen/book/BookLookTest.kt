package com.ahmetefe.lumen.book

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The native book's look, paper tones, adaptive resolution and zoom limits. */
class BookLookTest {
    private fun rgb(c: Int) = intArrayOf((c shr 16) and 255, (c shr 8) and 255, c and 255)
    private val white = 0xFFFFFFFF.toInt(); private val black = 0xFF000000.toInt()

    @Test fun look_reads_what_the_reader_sends_and_survives_nonsense() {
        val l = BookLook.parse("""{"quality":"ultra","title":"Kuantum","env":{"inner":[0.1,0.2,0.3],"outer":[0,0,0],"glow":[0.5,0.5,0.5]},"cloth":[0.3,0.1,0.1],"paper":[1,0.9,0.8],"edge":[0.2,0.2,0.25],
            "tone":{"bg":[11,11,14],"fg":[231,233,238],"inv":true},"bright":0.8,"grain":2.2,"anim":1.6,"reduceMotion":true}""")
        assertEquals("ultra", l.quality); assertEquals("Kuantum", l.title); assertArrayEquals(doubleArrayOf(0.1, 0.2, 0.3), l.envInner, 1e-9); assertArrayEquals(doubleArrayOf(0.2, 0.2, 0.25), l.edge, 1e-9)
        assertNotNull(l.tone); assertTrue(l.tone!!.inv); assertEquals(0.8, l.bright, 1e-9); assertEquals(2.2, l.grain, 1e-9); assertEquals(1.6, l.anim, 1e-9); assertTrue(l.reduceMotion)
        assertEquals("low", BookLook.parse("low").quality); assertEquals("high", BookLook.parse(null).quality); assertEquals("high", BookLook.parse("{broken").quality)
        val odd = BookLook.parse("""{"quality":"hyper","bright":-4,"grain":99,"anim":"x","env":{"inner":[1]},"tone":{"bg":[1,2]},"paper":"white"}""")
        assertEquals("high", odd.quality); assertEquals(0.3, odd.bright, 1e-9); assertEquals(3.0, odd.grain, 1e-9); assertEquals(1.0, odd.anim, 1e-9); assertNull(odd.tone); assertArrayEquals(BookLook().envInner, odd.envInner, 1e-9); assertArrayEquals(doubleArrayOf(1.0, 1.0, 1.0), odd.paper, 1e-9)
    }
    @Test fun plain_tone_maps_white_to_paper_and_black_to_ink() {
        val t = Tone(intArrayOf(243, 234, 215), intArrayOf(58, 44, 28), false); val px = intArrayOf(white, black, 0xFF808080.toInt(), 0x80FFFFFF.toInt()); t.apply(px)
        assertArrayEquals(intArrayOf(243, 234, 215), rgb(px[0])); assertArrayEquals(intArrayOf(58, 44, 28), rgb(px[1]))
        val mid = rgb(px[2]); assertTrue(mid[0] in 149..152 && mid[1] in 138..141 && mid[2] in 120..123)
        assertEquals("alpha is kept", 0x80, px[3] ushr 24)
    }
    @Test fun night_tone_turns_lightness_around_and_keeps_colour() {
        val t = Tone(intArrayOf(11, 11, 14), intArrayOf(231, 233, 238), true); val px = intArrayOf(white, black, 0xFFFF0000.toInt()); t.apply(px)
        assertArrayEquals("white paper becomes the dark paper", intArrayOf(11, 11, 14), rgb(px[0])); assertArrayEquals("black ink becomes the light ink", intArrayOf(231, 233, 238), rgb(px[1]))
        val red = rgb(px[2]); assertTrue("red stays reddish: ${red.toList()}", red[0] > red[1] + 60 && red[0] > red[2] + 60)
    }
    @Test fun brightness_dims() {
        val px = intArrayOf(white, 0xFF646464.toInt()); Tone.dim(px, 0.5); assertTrue(rgb(px[0]).all { it in 126..128 }); assertTrue(rgb(px[1]).all { it in 49..50 })
        val same = intArrayOf(white); Tone.dim(same, 1.0); assertEquals(white, same[0])
        val t = Tone(intArrayOf(255, 255, 255), intArrayOf(0, 0, 0), false); val p2 = intArrayOf(white); t.apply(p2, 0.5); assertTrue(rgb(p2[0]).all { it in 126..128 })
        assertArrayEquals(intArrayOf(5, 5, 7), BookLook(tone = Tone(intArrayOf(11, 11, 14), intArrayOf(231, 233, 238), true), bright = 0.5).blank())
    }
    @Test fun resolution_has_a_ceiling_per_preset_and_steps_down_only_when_frames_are_late() {
        val w = 1264; val h = 2780                                                   // 3.5 MP screen
        assertEquals(1.0, RenderScale("high", w, h).scale, 1e-9); assertTrue(RenderScale("low", w, h).scale < 0.9)
        val big = RenderScale("normal", 2000, 3200); assertTrue(big.width * big.height <= 4.61e6)
        val s = RenderScale("high", w, h); val budget = 1000.0 / 120
        repeat(600) { assertFalse(s.frame(8.4, budget)) }; assertEquals("steady frames keep full resolution", 0, s.step)
        repeat(300) { s.frame(if (it % 10 == 0) 20.0 else 8.4, budget) }; assertEquals("a late frame in ten is tolerated", 0, s.step)
        var changed = 0; repeat(60) { if (s.frame(if (it % 3 == 0) 16.0 else 8.4, budget)) changed++ }; assertEquals(1, changed); assertEquals(1, s.step); assertEquals(0.9, s.scale, 1e-9)
        repeat(RenderScale.WINDOW * 20) { s.frame(30.0, budget) }; assertEquals("never below the last step", RenderScale.STEPS.size - 1, s.step); assertEquals(0.6, s.scale, 1e-9)
        val stall = RenderScale("high", w, h); repeat(200) { stall.frame(900.0, budget) }; assertEquals("stalls are not slow frames", 0, stall.step)
        assertEquals(3, RenderScale("high", w, h, 3).step); assertEquals(5, RenderScale("high", w, h, 99).step)
    }
    @Test fun zoom_stays_inside_the_book() {
        val z = ZoomState(); val box = doubleArrayOf(-0.9, 0.9, -0.8, 0.8)
        assertArrayEquals(doubleArrayOf(0.0, 0.0), z.clamp(0.7, -0.3, 1.0, box), 1e-9)
        val far = z.clamp(9.0, 9.0, 3.0, box); assertEquals(-1 - 3 * -0.9, far[0], 1e-9); assertEquals(-1 - 3 * -0.8, far[1], 1e-9)        // the left/bottom edge stops at the screen edge
        val other = z.clamp(-9.0, -9.0, 3.0, box); assertEquals(1 - 3 * 0.9, other[0], 1e-9)
        val narrow = z.clamp(0.5, 0.0, 1.05, box); assertEquals("smaller than the screen: centred", 0.0, narrow[0], 1e-9)
        z.zoomT = 2.6; z.panTX = 0.4; assertTrue(z.animating); var arrived = false; repeat(200) { if (z.step(1.0 / 60)) arrived = true }; assertTrue(arrived); assertEquals(2.6, z.zoom, 1e-9); assertEquals(0.4, z.panX, 1e-9); assertTrue(z.active)
        z.reset(true); assertFalse(z.active); assertFalse(z.animating)
    }
}
