package com.ahmetefe.lumen.book

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ReadAloudTest {
    @Test fun a_page_is_read_sentence_by_sentence_with_layout_breaks_mended() {
        val t = "2. Belirsizlik İlkesi\n\nKuantum deneyimi, bilgiyi ekranda değil zihinde canlan-\ndırmakla başlar. Bu bölümde\ntemel kavramlar ele alınır! Neden önemli?  Çünkü öyle."
        assertEquals(listOf("2.", "Belirsizlik İlkesi.", "Kuantum deneyimi, bilgiyi ekranda değil zihinde canlandırmakla başlar.", "Bu bölümde temel kavramlar ele alınır!", "Neden önemli?", "Çünkü öyle."), ReadAloud.split(t))
    }
    @Test fun a_very_long_sentence_is_cut_at_commas_or_spaces_and_nothing_is_lost() {
        val s = (1..120).joinToString(" ") { if (it % 9 == 0) "kelime$it," else "kelime$it" } + "."
        val p = ReadAloud.split(s); assertTrue(p.size > 2); assertTrue(p.all { it.length <= ReadAloud.MAX }); assertEquals(s, p.joinToString(" "))
        val solid = "x".repeat(900); val q = ReadAloud.split(solid); assertTrue(q.all { it.length <= ReadAloud.MAX }); assertEquals(solid, q.joinToString(""))
    }
    @Test fun empty_pages_and_bare_punctuation_give_nothing() { assertTrue(ReadAloud.split("").isEmpty()); assertTrue(ReadAloud.split(" \n\n  ").isEmpty()); assertTrue(ReadAloud.split("... — !").isEmpty()) }
    @Test fun the_place_is_kept_and_the_end_of_the_page_is_reported() {
        val r = ReadAloud(); assertFalse(r.active); assertFalse(r.start(3, null)); assertTrue(r.active); assertNull(r.next())
        assertTrue(r.start(4, "Bir. İki. Üç.")); assertEquals(4, r.page); assertEquals(3, r.remaining); assertEquals("Bir.", r.next()); assertEquals("İki.", r.next()); assertEquals("Üç.", r.next()); assertNull(r.next()); assertEquals(0, r.remaining)
        r.stop(); assertFalse(r.active); assertNull(r.next())
    }
}
