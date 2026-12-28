package com.ahmetefe.lumen.lightbook

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** which opening film a screen gets, and how it is laid over it */
class OpeningFilmTest {
    private val phones = listOf(1080 to 2400, 1080 to 1920, 720 to 1600, 1440 to 3120)
    private val wide = listOf(2400 to 1080, 1280 to 800, 2560 to 1600)
    private val square = listOf(2076 to 2152, 1812 to 2176)

    @Test fun a_tall_screen_gets_the_tall_film_and_a_wide_one_the_wide() {
        for ((w, h) in phones) assertEquals("$w x $h", false, OpeningFilm.pick(w, h).wide)
        for ((w, h) in wide) assertEquals("$w x $h", true, OpeningFilm.pick(w, h).wide)
    }

    @Test fun the_film_covers_every_screen_without_being_stretched() {
        for ((w, h) in phones + wide + square) {
            val f = OpeningFilm.pick(w, h); val (fw, fh) = OpeningFilm.cover(w, h, f.w, f.h)
            assertTrue("$w x $h: covered ($fw x $fh)", fw >= w && fh >= h)
            assertEquals("$w x $h: same shape", f.w.toFloat() / f.h, fw.toFloat() / fh, 0.003f)
            assertTrue("$w x $h: not larger than needed", fw <= w + 1 || fh <= h + 1)
        }
    }

    @Test fun ordinary_phones_lose_little_at_the_edges() {
        for ((w, h) in phones.filter { it.second.toFloat() / it.first > 2f }) {
            val f = OpeningFilm.pick(w, h); val (fw, fh) = OpeningFilm.cover(w, h, f.w, f.h)
            assertTrue("$w x $h", w.toFloat() * h / (fw.toFloat() * fh) > 0.93f)
        }
    }
}
