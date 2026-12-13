package com.ahmetefe.lumen.reading

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** reading mode's rebuilding against the web reading mode (tools/export_reflow_golden.js runs web/js/reflow.js on the same documents) */
class ReflowCoreTest {
    private val g by lazy { JSONObject(javaClass.classLoader!!.getResource("reflow_golden.json")!!.readText()) }

    @Test fun rebuilds_the_same_paragraphs_and_kind() {
        val docs = g.getJSONArray("docs")
        for (d in 0 until docs.length()) {
            val doc = docs.getJSONObject(d); val name = doc.getString("name"); val pj = doc.getJSONArray("pages")
            val pages = List(pj.length()) { k -> val p = pj.getJSONObject(k); val it = p.getJSONArray("items")
                ReflowCore.extractPage(List(it.length()) { j -> val o = it.getJSONObject(j); ReflowCore.Item(o.getString("s"), o.getDouble("x"), o.getDouble("y"), o.getDouble("w"), o.getDouble("fs"), o.getBoolean("v")) }, p.getDouble("W"), p.getDouble("H")) }
            val cols = doc.getJSONArray("cols"); val words = doc.getJSONArray("words")
            for (k in pages.indices) { assertEquals("$name page $k columns", cols.getInt(k), pages[k].cols); assertEquals("$name page $k words", words.getInt(k), pages[k].words) }
            assertEquals("$name kind", doc.getString("kind"), ReflowCore.profileOf(pages))
            val got = ReflowCore.extractAll(pages).paras; val want = doc.getJSONArray("paras")
            assertEquals("$name paragraph count", want.length(), got.size)
            for (k in 0 until want.length()) { val w = want.getJSONObject(k); assertEquals("$name §$k", ReflowCore.Para(w.getInt("p"), w.getString("t"), w.getInt("h")), got[k]) }
        }
    }
}
