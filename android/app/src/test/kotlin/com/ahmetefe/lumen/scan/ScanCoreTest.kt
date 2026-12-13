package com.ahmetefe.lumen.scan

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

/** the scanner's picture work against the web scanner (tools/export_scan_golden.js runs web/js/scan.js on the same pictures) */
class ScanCoreTest {
    private val g by lazy { JSONObject(javaClass.classLoader!!.getResource("scan_golden.json")!!.readText()) }
    private fun bytes(s: String) = Base64.getDecoder().decode(s).map { it.toInt() and 255 }.toIntArray()
    private fun img(o: JSONObject): Img { val d = bytes(o.getString("rgba")); return ScanCore.fromRgba(d, o.getInt("w"), o.getInt("h")) }
    private fun quad(a: JSONArray) = Array(4) { val p = a.getJSONArray(it); doubleArrayOf(p.getDouble(0), p.getDouble(1)) }

    @Test fun finds_the_same_page_corners() {
        val a = g.getJSONArray("detect")
        for (i in 0 until a.length()) {
            val c = a.getJSONObject(i); val got = ScanCore.corners(img(c)); val name = c.getString("name")
            if (c.isNull("corners")) { assertNull(name, got); continue }
            val want = quad(c.getJSONArray("corners")); assertTrue(name, got != null)
            for (k in 0 until 4) for (j in 0 until 2) assertEquals("$name corner $k", want[k][j], got!![k][j], 1e-12)
        }
    }

    @Test fun straightens_pixel_for_pixel() {
        val src = img(g.getJSONObject("warpSrc")); val a = g.getJSONArray("warp")
        for (i in 0 until a.length()) {
            val c = a.getJSONObject(i); val out = ScanCore.warp(src, quad(c.getJSONArray("q")), c.getInt("max"), c.getDouble("ratio"))
            assertEquals("width $i", c.getInt("w"), out.w); assertEquals("height $i", c.getInt("h"), out.h)
            assertArrayEquals("pixels $i", bytes(c.getString("rgba")), ScanCore.toRgba(out))
        }
    }

    @Test fun blurs_and_cleans_like_the_web_scanner() {
        val b = g.getJSONArray("box")
        for (i in 0 until b.length()) { val c = b.getJSONObject(i); val d = bytes(c.getString("in")); ScanCore.box(d, c.getInt("w"), c.getInt("h"), c.getInt("r")); assertArrayEquals("box $i", bytes(c.getString("out")), d) }
        val p = g.getJSONArray("pixels")
        for (i in 0 until p.length()) { val c = p.getJSONObject(i); val d = bytes(c.getString("in")); ScanCore.pixels(d, bytes(c.getString("bg")), c.getString("mode")); assertArrayEquals(c.getString("mode"), bytes(c.getString("out")), d) }
    }

    @Test fun shadows_go_and_paper_turns_white() {
        // a grey page with a shadow growing to the right and dark text strokes: after cleaning the paper is even and white
        val w = 300; val h = 200; val src = Img(w, h)
        for (y in 0 until h) for (x in 0 until w) { val text = y % 20 in 8..10 && x % 30 < 22; val base = 200 - 90 * x / w; val v = if (text) base / 4 else base; src.px[y * w + x] = (255 shl 24) or (v shl 16) or (v shl 8) or v }
        val out = ScanCore.enhance(src, "auto"); val bw = ScanCore.enhance(src, "bw")
        fun at(i: Img, x: Int, y: Int) = i.px[y * w + x] and 255
        assertTrue("paper left white: ${at(out, 20, 2)}", at(out, 20, 2) > 235); assertTrue("paper right white too: ${at(out, 280, 2)}", at(out, 280, 2) > 225)
        assertTrue("text stays dark: ${at(out, 10, 9)}", at(out, 10, 9) < 90); assertEquals(255, at(bw, 280, 2)); assertEquals(0, at(bw, 10, 9))
        assertTrue(ScanCore.enhance(src, "orig") === src)
    }

    @Test fun turns_and_shapes() {
        val s = Img(intArrayOf(1, 2, 3, 4, 5, 6), 3, 2)                      // 1 2 3 / 4 5 6
        assertArrayEquals(intArrayOf(4, 1, 5, 2, 6, 3), ScanCore.rotate(s, 90).px); assertEquals(2, ScanCore.rotate(s, 90).w)
        assertArrayEquals(intArrayOf(6, 5, 4, 3, 2, 1), ScanCore.rotate(s, 180).px)
        assertArrayEquals(intArrayOf(3, 6, 2, 5, 1, 4), ScanCore.rotate(s, -90).px)
        assertTrue(ScanCore.sane(ScanCore.FULL)); assertFalse("crossed", ScanCore.sane(arrayOf(doubleArrayOf(0.0, 0.0), doubleArrayOf(1.0, 1.0), doubleArrayOf(1.0, 0.0), doubleArrayOf(0.0, 1.0))))
        assertFalse("tiny", ScanCore.sane(arrayOf(doubleArrayOf(0.5, 0.5), doubleArrayOf(0.55, 0.5), doubleArrayOf(0.55, 0.55), doubleArrayOf(0.5, 0.55))))
        val r = ScanCore.centeredRect(1000, 1000, 210.0 / 297); assertEquals(0.5, (r[0][0] + r[1][0]) / 2, 1e-9); assertEquals(0.92, r[2][1] - r[0][1], 1e-9)
        val ps = ScanCore.pageSize(1000, 1414); assertEquals(595.28f, ps[0], 0.01f); assertEquals(841.7f, ps[1], 0.5f)
        val sy = ScanCore.symmetric(arrayOf(doubleArrayOf(0.1, 0.1), doubleArrayOf(0.9, 0.2), doubleArrayOf(0.8, 0.9), doubleArrayOf(0.2, 0.8))); assertEquals(sy[0][1], sy[1][1], 1e-12); assertEquals(sy[1][0], sy[2][0], 1e-12)
        assertEquals(0.1, ScanCore.moved(ScanCore.FULL, ScanCore.FULL.map { doubleArrayOf(it[0] + 0.1, it[1]) }.toTypedArray()), 1e-9)
    }
}

class ScanFastPathTest {
    @Test fun the_fast_clean_up_is_the_same_formula() {
        val rnd = java.util.Random(5); val n = 5000
        for (mode in listOf("auto", "color", "bw")) {
            val px = IntArray(n) { (255 shl 24) or rnd.nextInt(1 shl 24) }; val bg = IntArray(n) { (255 shl 24) or rnd.nextInt(1 shl 24) }
            val d = ScanCore.toRgba(Img(px, n, 1)); ScanCore.pixels(d, ScanCore.toRgba(Img(bg, n, 1)), mode)
            val fast = px.copyOf(); ScanCore.pixelsArgb(fast, bg, mode)
            assertArrayEquals(mode, ScanCore.fromRgba(d, n, 1).px, fast)
        }
    }

    /** 1.7: an edge's middle can be pulled on its own, so the cut follows a bent page; straight edges change nothing */
    @Test fun curved_edges_follow_a_bent_page() {
        // a white page on a dark photo whose top edge sags 40 px in the middle (a page curling in a hand)
        val W = 400; val H = 400; val px = IntArray(W * H) { 0xff202020.toInt() }
        for (y in 0 until H) for (x in 50..350) { val t = (x - 50) / 300.0; val top = 60 + 40 * 4 * t * (1 - t); if (y >= top && y <= 350) px[y * W + x] = -1 }
        val src = Img(px, W, H); val q = arrayOf(doubleArrayOf(50.0 / W, 60.0 / H), doubleArrayOf(350.0 / W, 60.0 / H), doubleArrayOf(350.0 / W, 350.0 / H), doubleArrayOf(50.0 / W, 350.0 / H))
        fun darkTop(o: Img): Int { var n = 0; for (y in 1..4) for (x in 0 until o.w) if ((o.px[y * o.w + x] and 255) < 128) n++; return n }
        val straight = ScanCore.warp(src, q, 400, 0.0)
        val bend = arrayOf(doubleArrayOf(0.0, 40.0 / H), DoubleArray(2), DoubleArray(2), DoubleArray(2))
        val curved = ScanCore.warp(src, q, 400, 0.0, bend = bend)
        assertTrue("the straight cut takes in the dark above the sag: " + darkTop(straight), darkTop(straight) > straight.w)
        assertEquals("the curved cut stays on the page", 0, darkTop(curved))
        // no bend: the same pixels as before 1.7, exactly
        assertArrayEquals(straight.px, ScanCore.warp(src, q, 400, 0.0, bend = Array(4) { DoubleArray(2) }).px)
        // outlines: a middle pulled across the page, or out of the photo, is refused; a modest bend is fine
        assertTrue(ScanCore.sane(q, bend))
        assertFalse(ScanCore.sane(q, arrayOf(doubleArrayOf(0.0, 0.9), DoubleArray(2), DoubleArray(2), DoubleArray(2))))
        assertFalse(ScanCore.sane(q, arrayOf(doubleArrayOf(0.0, -0.3), DoubleArray(2), DoubleArray(2), DoubleArray(2))))
        // the curved edge is longer than its chord, so the page keeps its proportions
        assertTrue(ScanCore.outSize(q, W, H, 4000, 0.0, bend)[0] > ScanCore.outSize(q, W, H, 4000, 0.0)[0])
    }
}
