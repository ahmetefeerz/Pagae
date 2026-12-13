package com.ahmetefe.lumen.annot

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Templates against the web app's own output (tools/export_templates_golden.js) */
class TemplatesTest {
    private val gold = JSONObject(javaClass.classLoader!!.getResource("templates_golden.json")!!.readText())
    private fun pt(a: JSONArray) = doubleArrayOf(a.getDouble(0), a.getDouble(1))

    @Test fun same_templates_paths_and_boxes() {
        val ids = gold.getJSONArray("ids"); assertEquals(ids.length(), Templates.ALL.size)
        for (i in 0 until ids.length()) { val g = ids.getJSONArray(i); val t = Templates.ALL[i]; assertEquals(g.getString(0), t.id); assertEquals(g.getString(1), t.label); assertEquals(g.getString(2), t.group); assertEquals(g.getBoolean(3), t.square) }
        val ps = gold.getJSONArray("paths")
        for (i in 0 until ps.length()) { val g = ps.getJSONArray(i); val b = g.getJSONArray(1)
            assertEquals("path of ${g.getString(0)} in $b", g.getString(2), Templates.path("tpl:" + g.getString(0), b.getDouble(0), b.getDouble(1), b.getDouble(2), b.getDouble(3))) }
        val bs = gold.getJSONArray("boxes")
        for (i in 0 until bs.length()) { val g = bs.getJSONArray(i); val p = pt(g.getJSONArray(1)); val (a, b) = Templates.defaultBox("tpl:" + g.getString(0), p[0], p[1], g.getDouble(2)); val e = g.getJSONArray(3)
            for (k in 0..1) { assertEquals(e.getJSONArray(0).getDouble(k), a[k], 1e-12); assertEquals(e.getJSONArray(1).getDouble(k), b[k], 1e-12) } }
        assertEquals("", Templates.path("tpl:nope", 0.0, 0.0, 1.0, 1.0))
    }

    @Test fun same_auto_shapes() {
        val ss = gold.getJSONArray("shapes")
        for (i in 0 until ss.length()) { val g = ss.getJSONArray(i); val s = g.getJSONArray(0); val r = Templates.recognize(List(s.length()) { pt(s.getJSONArray(it)) }, g.getDouble(1))
            val e = g.optJSONObject(2); if (e == null) { assertNull("stroke $i", r); continue }
            assertEquals("stroke $i", e.getString("shape"), r!!.first); for (k in 0..1) { assertEquals(e.getJSONArray("a").getDouble(k), r.second[k], 1e-12); assertEquals(e.getJSONArray("b").getDouble(k), r.third[k], 1e-12) } }
    }
}
