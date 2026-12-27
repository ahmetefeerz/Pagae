package com.ahmetefe.lumen.book

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class BookSelectTest {
    private fun box(l: Float, t: Float, r: Float, b: Float) = floatArrayOf(l, t, r, b)

    @Test fun word_boxes_merge_into_one_box_per_line() {
        val lines = BookSelect.mergeLines(listOf(
            box(0.10f, 0.100f, 0.20f, 0.120f), box(0.21f, 0.101f, 0.35f, 0.121f),        // line 1, two words
            box(0.10f, 0.130f, 0.30f, 0.150f),                                            // line 2
            box(0.36f, 0.099f, 0.50f, 0.119f),                                            // line 1 again, given late
            box(0.80f, 0.100f, 0.90f, 0.120f),                                            // same height but far away: another column
            box(0.10f, 0.20f, 0.10f, 0.22f)))                                             // empty: dropped
        assertEquals(3, lines.size)
        val l1 = lines[0]; assertEquals(0.10f, l1[0], 1e-6f); assertEquals(0.099f, l1[1], 1e-6f); assertEquals(0.40f, l1[2], 1e-6f); assertEquals(0.022f, l1[3], 1e-6f)
        assertEquals(0.80f, lines[1][0], 1e-6f); assertEquals(0.130f, lines[2][1], 1e-6f)
    }

    @Test fun marks_go_back_in_the_web_apps_form() {
        val m = BookSelect.Made(4, "hl", "green", listOf(floatArrayOf(0.123456f, 0.2f, 0.3f, 0.02f)), "x".repeat(500))
        val o = BookSelect.ops(listOf(m)).getJSONObject(0)
        assertEquals("add", o.getString("op")); assertEquals(4, o.getInt("page")); assertEquals("hl", o.getString("type")); assertEquals("green", o.getString("color"))
        assertEquals(0.1235, o.getJSONArray("rects").getJSONArray(0).getDouble(0), 1e-9); assertEquals(400, o.getString("text").length)
        val a = BookSelect.annot(m); assertEquals("hl", a.kind); assertEquals(0xFF86EFAC.toInt(), a.color)
    }

    @Test fun the_page_map_finds_the_page_under_a_finger_and_back() {
        val cam = BookCamera(); val ref = doubleArrayOf(40.0, 100.0, 1000.0, 1400.0); cam.update(1080.0, 1600.0, ref)
        val left = doubleArrayOf(40.0, 100.0, 500.0, 700.0); val right = doubleArrayOf(540.0, 100.0, 500.0, 700.0)
        val map = PageMap(cam, listOf(6 to left, 7 to right))
        for ((pg, u, v) in listOf(Triple(6, 0.25, 0.4), Triple(7, 0.9, 0.95), Triple(7, 0.01, 0.02))) {
            val s = map.toScreen(pg, u, v)!!; val h = map.hit(s[0], s[1])!!
            assertEquals(pg, h.first); assertTrue(abs(h.second - u) < 1e-6 && abs(h.third - v) < 1e-6)
        }
        val off = map.toScreen(6, -0.3, 0.5)!!; assertNull("left of the book: no page", map.hit(off[0], off[1]))
        assertNull(map.toScreen(9, 0.5, 0.5))
    }

    @Test fun a_page_that_rises_from_the_binding_is_found_where_it_is_seen() {
        val cam = BookCamera(); cam.update(1080.0, 1600.0, doubleArrayOf(40.0, 100.0, 1000.0, 1400.0))
        val l = doubleArrayOf(40.0, 100.0, 500.0, 700.0, 1.0); val r = doubleArrayOf(540.0, 100.0, 500.0, 700.0, 0.0)
        val flat = PageMap(cam, listOf(6 to l, 7 to r)); val map = PageMap(cam, listOf(6 to l, 7 to r), 0.062)
        for ((pg, u, v) in listOf(Triple(6, 0.25, 0.4), Triple(7, 0.8, 0.5), Triple(7, 0.3, 0.12), Triple(6, 0.7, 0.9))) {
            val s = map.toScreen(pg, u, v)!!; val h = map.hit(s[0], s[1])!!
            assertEquals(pg, h.first); assertEquals(u, h.second, 0.002); assertEquals(v, h.third, 0.002)
        }
        val up = flat.toScreen(7, 0.3, 0.5)!![1] - map.toScreen(7, 0.3, 0.5)!![1]; assertTrue("the crest is seen higher than a flat page ($up px)", up > 3)
    }
}
