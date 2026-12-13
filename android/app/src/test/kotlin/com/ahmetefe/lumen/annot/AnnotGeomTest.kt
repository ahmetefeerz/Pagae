package com.ahmetefe.lumen.annot

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AnnotGeomTest {
    private val g by lazy { JSONObject(javaClass.classLoader!!.getResource("annot_golden.json")!!.readText()) }
    @Test fun paths_are_the_web_readers() {
        val ps = g.getJSONArray("paths")
        for (i in 0 until ps.length()) { val o = ps.getJSONObject(i); val pts = o.getJSONArray("pts"); assertEquals(o.getString("d"), AnnotGeom.pathD(List(pts.length()) { val p = pts.getJSONArray(it); doubleArrayOf(p.getDouble(0), p.getDouble(1)) }, o.getDouble("asp"))) }
        val ss = g.getJSONArray("shapes")
        for (i in 0 until ss.length()) { val o = ss.getJSONObject(i); val a = o.getJSONArray("a"); val b = o.getJSONArray("b")
            assertEquals(o.getString("shape"), o.getString("d"), AnnotGeom.shapeD(o.getString("shape"), doubleArrayOf(a.getDouble(0), a.getDouble(1)), doubleArrayOf(b.getDouble(0), b.getDouble(1)), o.getDouble("w"), o.getDouble("asp"))) }
        val st = g.getJSONArray("strokes")
        for (i in 0 until st.length()) { val o = st.getJSONObject(i); val a = o.getJSONObject("a"); val s = o.getJSONObject("s")
            val k = AnnotGeom.stroke(a.getString("type") == "ink", a.optString("tool"), a.getDouble("w"), if (a.has("op")) a.getDouble("op") else null, a.optBoolean("dash"))
            assertEquals(s.getDouble("w"), k.w, 1e-9); assertEquals(s.getDouble("op"), k.op, 1e-9); assertEquals(s.getBoolean("hi"), k.hi); assertEquals(s.getString("cap") == "round", k.round)
            assertEquals(s.getString("dash").isNotEmpty(), k.dash != null) }
    }
    @Test fun strokes_are_simplified_but_keep_their_shape() {
        val line = List(100) { doubleArrayOf(it / 100.0, 0.5) }; assertEquals(2, AnnotGeom.simplify(line, 1.4).size)
        val zig = List(50) { doubleArrayOf(it / 50.0, if (it % 2 == 0) 0.4 else 0.45) }; assertTrue(AnnotGeom.simplify(zig, 1.4).size > 40)
    }
}
