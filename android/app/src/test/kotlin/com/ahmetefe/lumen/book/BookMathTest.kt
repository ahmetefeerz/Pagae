package com.ahmetefe.lumen.book

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs
import kotlin.math.max

/** The Kotlin book core must give the same numbers as the JavaScript one (book_golden.json comes from tools/export_book_golden.js). */
class BookMathTest {
    private val golden = JSONObject(javaClass.classLoader!!.getResourceAsStream("book_golden.json")!!.readBytes().toString(Charsets.UTF_8))
    private fun JSONArray.doubles() = DoubleArray(length()) { getDouble(it) }
    private fun near(exp: Double, act: Double, what: String, tol: Double = 1e-9) = assertTrue("$what: expected $exp, got $act", abs(exp - act) <= tol * max(1.0, abs(exp)))
    private fun sum(a: FloatArray): DoubleArray { var s = 0.0; var w = 0.0; for (i in a.indices) { s += a[i]; w += a[i] * ((i % 97) + 1) }; return doubleArrayOf(a.size.toDouble(), s, w) }
    private fun sum(a: IntArray): DoubleArray { var s = 0.0; var w = 0.0; for (i in a.indices) { s += a[i]; w += a[i].toDouble() * ((i % 97) + 1) }; return doubleArrayOf(a.size.toDouble(), s, w) }

    @Test fun camera_matches() {
        val arr = golden.getJSONArray("camera")
        for (n in 0 until arr.length()) {
            val g = arr.getJSONObject(n); val c = BookCamera(); c.zoom = g.getDouble("zoom"); c.tx = g.getDouble("tx"); c.ty = g.getDouble("ty")
            val vw = g.getDouble("vw"); val vh = g.getDouble("vh"); val m = c.update(vw, vh, g.getJSONArray("ref").doubles()); val gm = g.getJSONArray("m").doubles()
            for (i in 0 until 16) near(gm[i], m[i], "camera $n m[$i]")
            val pts = arrayOf(doubleArrayOf(100.0, 200.0), doubleArrayOf(vw / 2, vh / 2), doubleArrayOf(vw - 50, vh - 80)); val gp = g.getJSONArray("project")
            for (i in pts.indices) { val p = c.project(pts[i][0], pts[i][1]); near(gp.getJSONArray(i).getDouble(0), p[0], "project x"); near(gp.getJSONArray(i).getDouble(1), p[1], "project y") }
            val ups = arrayOf(doubleArrayOf(10.0, 20.0), doubleArrayOf(vw / 2, vh / 3), doubleArrayOf(vw - 5, vh - 9)); val gu = g.getJSONArray("unproject")
            for (i in ups.indices) { val p = c.unproject(ups[i][0], ups[i][1]); near(gu.getJSONArray(i).getDouble(0), p[0], "unproject x", 1e-7); near(gu.getJSONArray(i).getDouble(1), p[1], "unproject y", 1e-7) }
        }
    }

    @Test fun page_block_thickness_and_meshes_match() {
        val th = golden.getJSONArray("thickness")
        for (n in 0 until th.length()) { val g = th.getJSONObject(n); val t = Stack.thickness(g.getDouble("p"), g.getInt("n"), g.getDouble("h")); near(g.getDouble("left"), t[0], "left"); near(g.getDouble("right"), t[1], "right"); assertEquals(g.getInt("sheets"), Stack.sheetCount(t[1])) }
        fun check(g: JSONObject, m: StackMesh?, what: String) {
            if (g.isNull("v")) { assertNull(what, m); return }
            assertNotNull(what, m); m!!
            val gv = g.getJSONArray("v").doubles(); val v = sum(m.vertices); assertEquals("$what vertex count", gv[0], v[0], 0.0); near(gv[1], v[1], "$what vertex sum", 2e-5); near(gv[2], v[2], "$what weighted vertex sum", 2e-5)
            val gg = g.getJSONArray("g").doubles(); val gr = sum(m.grow); for (k in 0 until 3) near(gg[k], gr[k], "$what grow", 2e-5)
            val gi = g.getJSONArray("i").doubles(); val i = sum(m.indices); for (k in 0 until 3) assertEquals("$what indices", gi[k], i[k], 0.0)
            val head = g.getJSONArray("head").doubles(); for (k in head.indices) near(head[k], m.vertices[k].toDouble(), "$what head[$k]", 1e-5)
            val tail = g.getJSONArray("tail").doubles(); for (k in tail.indices) near(tail[k], m.vertices[m.vertices.size - tail.size + k].toDouble(), "$what tail[$k]", 1e-5)
        }
        val side = golden.getJSONArray("side")
        for (n in 0 until side.length()) { val g = side.getJSONObject(n); val a = g.getJSONArray("a").doubles(); check(g, Stack.buildSide(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9].toInt()), "side $n") }
        val front = golden.getJSONArray("front")
        for (n in 0 until front.length()) { val g = front.getJSONObject(n); val ja = g.getJSONArray("a"); val a = DoubleArray(11) { ja.getDouble(it) }; val clip = if (ja.isNull(11)) null else ja.getJSONArray(11).doubles()
            check(g, Stack.buildFront(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10].toInt(), clip), "front $n") }
    }

    private val table = LeafTable(java.io.File("src/main/res/raw/leaf_table.bin").readBytes())

    @Test fun page_turns_match_step_by_step() {
        val turns = golden.getJSONArray("curl"); var steps = 0
        for (n in 0 until turns.length()) {
            val g = turns.getJSONObject(n); val c = LeafController(table).also { it.clock = { 0L } }; val what = g.getString("sc"); val arr = g.getJSONArray("steps")
            for (k in 0 until arr.length()) {
                val s = arr.getJSONObject(k); val op = s.getJSONArray("op"); var ev: Any? = null
                when (op.getString(0)) {
                    "auto" -> c.autoTurn(op.getInt(1) == 1, op.getDouble(2), op.getInt(3) == 1)
                    "begin" -> c.beginDrag(op.getInt(1) == 1, op.getDouble(2), op.getDouble(3), op.getInt(4) == 1, op.getDouble(5).takeIf { it >= 0 })
                    "drag" -> c.dragTo(if (op.length() > 4) doubleArrayOf(op.getDouble(1), op.getDouble(2), op.getDouble(4), op.getDouble(5)) else doubleArrayOf(op.getDouble(1), op.getDouble(2)), op.getDouble(3))
                    "update" -> ev = c.update(op.getDouble(1))
                    "finish" -> ev = c.finishDrag()
                }
                val at = "$what step $k ${op.getString(0)}"
                assertEquals("$at state", s.getString("state"), c.state.name.lowercase())
                near(s.getDouble("progress"), c.progress, "$at progress", 1e-6)
                when (op.getString(0)) {
                    "finish" -> assertEquals("$at decision", s.getString("ev") == "complete", ev)
                    "update" -> assertEquals("$at event", if (s.isNull("ev")) null else s.getString("ev"), (ev as CurlEvent?)?.name?.lowercase())
                }
                val p = c.params()
                if (s.isNull("p")) assertNull("$at params", p) else {
                    val e = s.getJSONArray("p").doubles(); p!!
                    val s2 = sum(p.shape); val a = doubleArrayOf(p.phase, p.was, p.becomes, p.dir, p.aspect, p.inAir, c.settled, c.pan ?: -1.0) + DoubleArray(p.edge.size) { p.edge[it].toDouble() } + p.grip + doubleArrayOf(s2[1], s2[2])
                    assertEquals("$at param count", e.size, a.size); val live = what.startsWith("hold")   // the solver works in single precision on both sides
                    for (i in e.indices) near(e[i], a[i], "$at param $i", if (i == e.size - 1) (if (live) 2e-2 else 1e-3) else if (live) 1e-3 else 2e-5)
                }
                steps++
            }
        }
        assertTrue("compared $steps steps", steps > 250)
    }
}
