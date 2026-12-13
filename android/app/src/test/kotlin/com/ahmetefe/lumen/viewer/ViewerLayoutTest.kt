package com.ahmetefe.lumen.viewer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ViewerLayoutTest {
    private val a4 = floatArrayOf(595f, 842f); private val land = floatArrayOf(842f, 595f)
    @Test fun continuous_pages_fill_the_width_one_under_the_other() {
        val l = ViewerLayout.make(listOf(a4, a4, land), 0, ViewerLayout.Mode.CONTINUOUS, 1080f, 2000f, false)
        assertEquals(3, l.rects.size); assertEquals(1064f, l.rects[0].w, 0.01f); assertEquals(1064f * 842 / 595, l.rects[0].h, 0.1f)
        assertEquals(l.rects[0].b + 12f, l.rects[1].t, 0.01f); assertEquals(1064f, l.rects[2].w, 0.01f); assertEquals(l.rects[2].b + 8f, l.height, 0.01f)
        assertEquals(1, l.pageAt(540f, l.rects[1].cy)); assertEquals(0, l.pageAt(-50f, 5f))
        val fit = ViewerLayout.make(listOf(a4), 0, ViewerLayout.Mode.CONTINUOUS, 1080f, 1000f, true); assertTrue("whole page fits", fit.rects[0].h <= 1000f - 16f + 0.01f)
    }
    @Test fun paged_modes_and_spreads() {
        val s = ViewerLayout.make(List(5) { a4 }, 0, ViewerLayout.Mode.SINGLE, 1000f, 1600f, true)
        assertEquals(5, s.cells.size); assertEquals(5000f, s.width, 0.01f); assertTrue(s.rects[3].l >= 3000f && s.rects[3].r <= 4000f); assertEquals(3, s.cellFor(3))
        val d = ViewerLayout.make(List(5) { a4 }, 0, ViewerLayout.Mode.DOUBLE, 1600f, 1000f, true)
        assertEquals(3, d.cells.size); assertEquals(0, d.cellFor(0)); assertEquals(1, d.cellFor(1)); assertEquals(1, d.cellFor(2)); assertEquals(2, d.cellFor(4))
        assertEquals(d.rects[1].r, d.rects[2].l, 0.01f); assertEquals("spread centred", 1600f + 800f, (d.rects[1].l + d.rects[2].r) / 2, 0.5f)
    }
    @Test fun turning_and_boxes() {
        val l = ViewerLayout.make(listOf(a4), 90, ViewerLayout.Mode.CONTINUOUS, 1000f, 1000f, false)
        assertTrue("turned page is landscape", l.rects[0].w > l.rects[0].h)
        val r = ViewerLayout.Rect(0f, 0f, 200f, 100f); val b = floatArrayOf(0f, 0f, 0.5f, 0.25f)       // top-left quarter-width strip of the page
        assertEquals(ViewerLayout.Rect(0f, 0f, 100f, 25f), ViewerLayout.box(b, r, 0))
        assertEquals(ViewerLayout.Rect(150f, 0f, 200f, 50f), ViewerLayout.box(b, r, 90))                // after a clockwise turn it is at the top right
        assertEquals(ViewerLayout.Rect(100f, 75f, 200f, 100f), ViewerLayout.box(b, r, 180))
        assertEquals(ViewerLayout.Rect(0f, 50f, 50f, 100f), ViewerLayout.box(b, r, 270))
    }
}
