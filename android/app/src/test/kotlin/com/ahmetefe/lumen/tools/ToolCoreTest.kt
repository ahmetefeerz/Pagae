package com.ahmetefe.lumen.tools

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class ToolCoreTest {
    private val g by lazy { JSONObject(javaClass.classLoader!!.getResource("tools_golden.json")!!.readText()) }

    @Test fun page_ranges_read_like_the_web_tools() {
        val a = g.getJSONArray("ranges")
        for (i in 0 until a.length()) {
            val c = a.getJSONObject(i); val s = c.getString("s"); val n = c.getInt("n")
            if (c.has("ok")) { val ok = c.getJSONArray("ok"); assertEquals("'$s' of $n", List(ok.length()) { ok.getInt(it) }, PageRanges.parse(s, n)) }
            else try { PageRanges.parse(s, n); fail("'$s' should fail") } catch (e: PageRanges.Bad) { assertEquals("'$s'", c.getString("err"), e.kind.name) }
        }
    }

    @Test fun move_split_and_cut() {
        assertEquals(listOf(0, 4, 1, 2, 3, 5), PageRanges.move("5 2", 6)); assertEquals(listOf(1, 2, 0), PageRanges.move("1 → 3", 3)); assertEquals(listOf(1, 0, 2), PageRanges.move("2-1", 3))
        try { PageRanges.move("5", 6); fail() } catch (e: PageRanges.Bad) { assertEquals(PageRanges.Bad.Kind.MOVE, e.kind) }
        try { PageRanges.move("9 1", 6); fail() } catch (e: PageRanges.Bad) { assertEquals(PageRanges.Bad.Kind.RANGE, e.kind) }
        assertEquals(listOf(0..3, 4..7, 8..9), PageRanges.parts(4, 10))
        assertEquals(listOf(0..4, 5..11, 12..19), PageRanges.cuts(listOf(4, 11), 20)); assertEquals(emptyList<IntRange>(), PageRanges.cuts(listOf(19), 20))
    }

    @Test fun text_wraps_like_the_web_text_boxes() {
        val a = g.getJSONArray("wrap"); val mono: (String) -> Float = { it.length * 10f }
        val prop: (String) -> Float = { s -> s.fold(0f) { w, c -> w + (if (c in "ilI.,'") 4f else if (c in "mwMW") 15f else if (c == ' ') 5f else 9f) } }
        for (i in 0 until a.length()) {
            val c = a.getJSONObject(i); val t = c.getString("t"); val w = c.getInt("w").toFloat()
            val m = c.getJSONArray("mono"); val p = c.getJSONArray("prop")
            assertEquals("mono '$t'", List(m.length()) { m.getString(it) }, TextWrap.wrap(t, mono, w)); assertEquals("prop '$t'", List(p.length()) { p.getString(it) }, TextWrap.wrap(t, prop, w))
        }
    }

    @Test fun svg_paths_become_absolute_commands() {
        val c = SvgPath.parse("M10 20 L30 40 h5 v-5 C1,2 3,4 5,6 s10 0 10 10 Q20 20 30 30 t10 0 Z m5 5 l1 1")
        assertTrue(c[0] == SvgPath.Cmd.M(10f, 20f)); assertTrue(c[1] == SvgPath.Cmd.L(30f, 40f)); assertTrue(c[2] == SvgPath.Cmd.L(35f, 40f)); assertTrue(c[3] == SvgPath.Cmd.L(35f, 35f))
        assertTrue(c[4] == SvgPath.Cmd.C(1f, 2f, 3f, 4f, 5f, 6f)); assertTrue("smooth curve mirrors the last control point", c[5] == SvgPath.Cmd.C(7f, 8f, 15f, 6f, 15f, 16f))
        val q = c[6] as SvgPath.Cmd.C; assertEquals(30f, q.x); assertEquals(30f, q.y)
        assertTrue(c[8] == SvgPath.Cmd.Z); assertTrue("after Z, relative moves start from the subpath start", c[9] == SvgPath.Cmd.M(15f, 25f)); assertTrue(c[10] == SvgPath.Cmd.L(16f, 26f))
        assertEquals(3, SvgPath.parse("M0 0 1 1 2 2").size); assertEquals(SvgPath.Cmd.L(1f, 1f), SvgPath.parse("M0 0 1 1")[1])
        assertEquals(listOf(SvgPath.Cmd.M(100f, -3.5f), SvgPath.Cmd.L(0.5f, 1f)), SvgPath.parse("M1e2-3.5.5 1"))
    }
}
