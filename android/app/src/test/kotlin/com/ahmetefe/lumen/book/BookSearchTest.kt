package com.ahmetefe.lumen.book

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BookSearchTest {
    private fun box(l: Float, t: Float) = floatArrayOf(l, t, l + 0.1f, t + 0.02f)
    @Test fun results_are_kept_in_reading_order_whatever_order_pages_arrive_in() {
        val s = BookSearch(); s.start("  dalga   fonksiyonu "); assertEquals("dalga fonksiyonu", s.query)
        s.add(7, listOf(listOf(box(0.2f, 0.5f)))); s.add(2, listOf(listOf(box(0.5f, 0.8f)), listOf(box(0.1f, 0.1f), box(0.1f, 0.13f)))); s.add(4, emptyList())
        assertEquals(3, s.count); assertEquals(-1, s.current); assertNull(s.hit)
        assertEquals(2, s.focusFrom(0)!!.page); assertEquals(0.1f, s.hit!!.boxes[0][1], 1e-6f); assertEquals(2, s.hit!!.boxes.size)
        assertEquals(2, s.next()!!.page); assertEquals(7, s.next()!!.page); assertEquals("wraps to the start", 2, s.next()!!.page); assertEquals("and backwards to the end", 7, s.previous()!!.page)
        assertEquals("from page 5 the next match is on 7", 7, s.focusFrom(5)!!.page); assertEquals("past the last match it wraps", 2, s.focusFrom(9)!!.page)
    }
    @Test fun marks_paint_every_match_and_single_out_the_current_one() {
        val s = BookSearch(); s.start("x y"); s.add(1, listOf(listOf(box(0.1f, 0.1f)), listOf(box(0.1f, 0.4f)))); s.add(3, listOf(listOf(box(0.3f, 0.3f)))); s.focusFrom(0); s.next()
        val m = s.marks(); assertEquals(setOf(1, 3), m.keys); assertEquals(listOf(BookSearch.OTHER, BookSearch.CURRENT), m.getValue(1).map { it.color }); assertEquals(BookSearch.OTHER, m.getValue(3)[0].color)
        s.clear(); assertTrue(s.marks().isEmpty()); assertEquals(0, s.count); assertNull(s.next())
    }
    @Test fun broken_boxes_are_dropped_and_short_queries_refused() {
        val s = BookSearch(); s.start("ab"); s.add(0, listOf(listOf(floatArrayOf(0.5f, 0.5f, 0.4f, 0.6f)), listOf(floatArrayOf(0.1f, 0.1f)), listOf(box(0.2f, 0.2f)))); assertEquals(1, s.count)
        assertFalse(BookSearch.usable(" a ")); assertTrue(BookSearch.usable("ab")); assertEquals(120, BookSearch.clean("x".repeat(500)).length)
    }
}
