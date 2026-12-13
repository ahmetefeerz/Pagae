package com.ahmetefe.lumen.lightbook

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** 1.8: the opening film on tablets and phones on their side is shown large, with the book in the middle of the screen */
class LightBookFitTest {
    private val vw = 720; private val vh = 1560   // the film

    @Test fun a_tall_phone_is_covered_as_before() {
        val (s, dy) = LightBook.wideScale(1080f, 2340f, vw, vh)
        assertEquals(1.5f, s, 1e-4f); assertEquals(0f, dy, 0f)
    }
    @Test fun wide_screens_show_the_book_much_larger_and_still_whole() {
        for ((w, h) in listOf(2340f to 1080f, 1280f to 800f, 2560f to 1600f, 1600f to 1500f)) {
            val old = minOf(w / vw, h / vh); val (s, dy) = LightBook.wideScale(w, h, vw, vh)
            assertTrue("$w x $h: ${s / old}x larger", s >= old * 1.6f)
            assertTrue("$w x $h: the film fills the height", vh * s >= h - 0.5f)
            // the book's band, on screen: its top and bottom stay inside the screen
            val top = h / 2f + dy + (LightBook.BAND_TOP - 0.5f) * vh * s; val bottom = top + LightBook.BAND * vh * s
            assertTrue("$w x $h: book band inside ($top..$bottom)", top >= -0.5f && bottom <= h + 0.5f)
            // and no edge of the film shows
            val filmTop = h / 2f + dy - vh * s / 2f; val filmBottom = h / 2f + dy + vh * s / 2f
            assertTrue("$w x $h: film covers the height", filmTop <= 0.5f && filmBottom >= h - 0.5f)
        }
    }
}
