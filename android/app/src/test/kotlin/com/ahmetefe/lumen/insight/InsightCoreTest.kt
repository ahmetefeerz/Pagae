package com.ahmetefe.lumen.insight

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** CompareCore and ConceptCore against the web app's own output (tools/export_insight_golden.js) */
class InsightCoreTest {
    private val gold = JSONObject(javaClass.classLoader!!.getResource("insight_golden.json")!!.readText())
    private fun strs(a: JSONArray) = List(a.length()) { a.getString(it) }

    @Test fun compare_matches_the_web() {
        val cs = gold.getJSONArray("compare"); assertTrue(cs.length() >= 3)
        for (c in 0 until cs.length()) { val g = cs.getJSONObject(c)
            val sa = CompareCore.sentences(strs(g.getJSONArray("a"))); val sb = CompareCore.sentences(strs(g.getJSONArray("b")))
            val ga = g.getJSONArray("sa"); assertEquals("sentences of A, case $c", ga.length(), sa.size)
            for (i in sa.indices) { val s = ga.getJSONArray(i); assertEquals(s.getString(0), sa[i].t); assertEquals(s.getString(1), sa[i].k); assertEquals(s.getInt(2), sa[i].p) }
            assertEquals(g.getInt("sb"), sb.size)
            val d = CompareCore.diff(sa, sb); assertEquals(g.getInt("same"), d.same)
            for ((k, list) in listOf("onlyA" to d.onlyA, "onlyB" to d.onlyB)) { val e = g.getJSONArray(k); assertEquals("$k, case $c", e.length(), list.size)
                for (i in list.indices) { assertEquals(e.getJSONArray(i).getString(0), list[i].t); assertEquals(e.getJSONArray(i).getInt(1), list[i].p) } }
        }
        val r = CompareCore.diff(emptyList(), emptyList()); assertEquals(0, r.similarity)
    }

    @Test fun concept_map_matches_the_web() {
        val cs = gold.getJSONArray("cmap"); assertTrue(cs.length() >= 4)
        for (c in 0 until cs.length()) { val g = cs.getJSONObject(c)
            val m = ConceptCore.build(strs(g.getJSONArray("pages"))); val gn = g.getJSONArray("nodes"); assertEquals("ideas, case $c", gn.length(), m.nodes.size)
            for (i in m.nodes.indices) { val n = gn.getJSONObject(i); val k = m.nodes[i]
                assertEquals("key $i case $c", n.getString("k"), k.c.k); assertEquals(n.getString("label"), k.c.label)
                assertEquals("x of ${k.c.label}", n.getDouble("x"), k.x, 1e-9); assertEquals("y of ${k.c.label}", n.getDouble("y"), k.y, 1e-9); assertEquals(n.getDouble("r"), k.r, 1e-12) }
            val ge = g.getJSONArray("edges"); assertEquals("links, case $c", ge.length(), m.edges.size)
            for (i in m.edges.indices) { val e = ge.getJSONArray(i); assertEquals(e.getInt(0), m.edges[i].a); assertEquals(e.getInt(1), m.edges[i].b); assertEquals(e.getDouble(2), m.edges[i].w, 1e-12) }
            // the user's edits laid over it
            val ov = ConceptCore.Edits.parse(g.getJSONObject("ov")); val (shown, edges) = ConceptCore.assemble(m, ov); val ga = g.getJSONObject("assembled")
            val an = ga.getJSONArray("nodes"); assertEquals(an.length(), shown.size)
            for (i in shown.indices) { val n = an.getJSONArray(i); assertEquals(n.getString(0), shown[i].id); assertEquals(n.getString(1), shown[i].label); assertEquals(n.getDouble(2), shown[i].x, 1e-9); assertEquals(n.getDouble(3), shown[i].y, 1e-9); assertEquals(n.getBoolean(5), shown[i].manual) }
            val ae = ga.getJSONArray("edges"); assertEquals(ae.length(), edges.size)
            for (i in edges.indices) { val e = ae.getJSONArray(i); assertEquals(e.getInt(0), edges[i].a); assertEquals(e.getInt(1), edges[i].b); assertEquals(e.getBoolean(3), edges[i].manual) }
            // and stored back the same way
            val again = ConceptCore.Edits.parse(ov.json()); assertEquals(ov.json().toString(), again.json().toString())
        }
    }

    @Test fun hypot_is_the_browsers() {
        assertEquals(5.0, ConceptCore.hypot(3.0, 4.0), 0.0); assertEquals(0.0, ConceptCore.hypot(0.0, -0.0), 0.0); assertTrue(ConceptCore.hypot(Double.NaN, 1.0).isNaN())
    }
}
