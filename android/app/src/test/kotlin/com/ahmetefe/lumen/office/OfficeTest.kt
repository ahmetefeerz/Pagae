package com.ahmetefe.lumen.office

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** the native Office readers against the web ones (tools/export_office_golden.js runs web/js/office.js in Chromium on the same files) */
class OfficeTest {
    private val g by lazy { JSONObject(javaClass.classLoader!!.getResource("office_golden.json")!!.readText()) }
    private fun fx(n: String) = File(System.getProperty("user.dir"), "../../tests/fixtures/office/$n").canonicalFile
    private fun norm(s: String) = s.replace(Regex("\\s+"), " ").trim()

    @Test fun excel_values_are_the_same() {
        val x = OfficeZip(fx("tablo.xlsx")).use { OfficeXlsx.read(it) }; val want = g.getJSONObject("xlsx").getJSONArray("sheets")
        assertEquals(want.length(), x.sheets.size)
        for (k in 0 until want.length()) { val w = want.getJSONObject(k); val s = x.sheets[k]
            assertEquals(w.getString("name"), s.name); assertEquals("columns of ${s.name}", w.getInt("cols"), s.cols); assertEquals(w.getBoolean("truncated"), s.truncated)
            val rows = w.getJSONArray("rows"); assertEquals("rows of ${s.name}", rows.length(), s.rows.size)
            for (r in 0 until rows.length()) { if (rows.isNull(r)) { assertEquals(null, s.rows[r]); continue }; val row = rows.getJSONArray(r); for (c in 0 until row.length()) assertEquals("${s.name} ${OfficeXlsx.colName(c)}${r + 1}", row.getString(c), s.cell(r, c)) }
            assertEquals(g.getJSONObject("xlsx").getJSONArray("texts").getString(k), x.text(k)) }
        assertTrue(x.csv(0).startsWith("Öğrenci,Vize,Final,Tarih,Geçti,,\r\nAyşe Çelik,78,85.5,2026-06-12,TRUE,,yan not\r\n"))
        assertEquals("0.3", OfficeXlsx.jsNum(Math.floor((0.1 + 0.2) * 1e10 + 0.5) / 1e10)); assertEquals("1e+21", OfficeXlsx.jsNum(1e21)); assertEquals("1.5e-7", OfficeXlsx.jsNum(1.5e-7)); assertEquals("123456789012", OfficeXlsx.jsNum(123456789012.0))
    }

    @Test fun slides_are_the_same() {
        val p = OfficeZip(fx("sunum.pptx")).use { OfficePptx.read(it) }; val want = g.getJSONObject("pptx")
        assertEquals(want.getLong("W"), p.W); assertEquals(want.getLong("H"), p.H); val ws = want.getJSONArray("slides"); assertEquals(ws.length(), p.slides.size)
        for (k in 0 until ws.length()) { val w = ws.getJSONObject(k); val s = p.slides[k]; assertEquals("slide $k text", w.getString("text"), s.text); assertEquals(w.getString("bg"), s.bg)
            assertEquals(want.getJSONArray("texts").getString(k), p.text(k))
            val items = w.getJSONArray("items"); assertEquals("slide $k items", items.length(), s.items.size)
            for (j in 0 until items.length()) { val wi = items.getJSONObject(j); val it = s.items[j]; val b = wi.getJSONObject("box")
                for ((key, v) in listOf("x" to it.box.x, "y" to it.box.y, "w" to it.box.w, "h" to it.box.h, "rot" to it.box.rot)) assertEquals("slide $k item $j $key", b.getDouble(key), v, 1e-9)
                if (wi.getString("k") == "img") { assertTrue(it is OfficePptx.Pic); assertEquals(wi.getString("mime"), (it as OfficePptx.Pic).mime); continue }
                val t = it as OfficePptx.TextBox; assertEquals(wi.getBoolean("title"), t.title); assertEquals(wi.getString("fill"), t.fill)
                val ps = wi.getJSONArray("paras"); assertEquals(ps.length(), t.paras.size)
                for (q in 0 until ps.length()) { val wp = ps.getJSONObject(q); val tp = t.paras[q]; assertEquals(wp.getInt("lvl"), tp.lvl); assertEquals(wp.getBoolean("bul"), tp.bul); assertEquals(if (wp.isNull("algn")) null else wp.getString("algn"), tp.algn)
                    val rs = wp.getJSONArray("runs"); assertEquals(rs.length(), tp.runs.size)
                    for (r in 0 until rs.length()) { val wr = rs.getJSONObject(r); val tr = tp.runs[r]; assertEquals(wr.getString("t"), tr.t); assertEquals(wr.getDouble("sz"), tr.sz, 1e-9); assertEquals(wr.optBoolean("b", false), tr.b == true); assertEquals(wr.optBoolean("i", false), tr.i == true); assertEquals(wr.getString("c"), tr.c) } } } }
    }

    @Test fun word_blocks_match_mammoth() {
        val d = OfficeZip(fx("metin.docx")).use { OfficeDocx.read(it) }; val want = g.getJSONObject("docx").getJSONArray("blocks")
        val got = ArrayList<JSONObject>()
        for (b in d.blocks) when (b) {
            is OfficeDocx.Heading -> got.add(JSONObject().put("k", "h${b.level}").put("t", norm(b.text)))
            is OfficeDocx.Para -> { fun sets(f: (OfficeDocx.Run) -> Boolean) = org.json.JSONArray(b.runs.filter(f).map { norm(it.t) }.filter { it.isNotEmpty() })
                got.add(JSONObject().put("k", "p").put("t", norm(b.text)).put("b", sets { it.b }).put("i", sets { it.i }).put("u", org.json.JSONArray())) }   // mammoth leaves underline out by default; we keep it (checked below)
            is OfficeDocx.Item -> got.add(JSONObject().put("k", "li").put("o", b.ordered).put("t", norm(b.text)))
            is OfficeDocx.Table -> got.add(JSONObject().put("k", "table").put("rows", org.json.JSONArray(b.rows.map { r -> org.json.JSONArray(r.map { c -> norm(c.joinToString(" ") { OfficeDocx.textOf(it) }) }) })))
            is OfficeDocx.Picture -> got.add(JSONObject().put("k", "img"))
            else -> {}
        }
        assertEquals(want.toString(2), org.json.JSONArray(got).toString(2))
        val titles = g.getJSONObject("docx").getJSONArray("titles"); assertEquals(List(titles.length()) { titles.getString(it) }, d.sections().map { it.title })
        val items = d.blocks.filterIsInstance<OfficeDocx.Item>(); assertEquals(listOf("•", "•", "•", "1.", "2.", "3."), items.map { it.label })
        assertTrue(d.blocks.contains(OfficeDocx.PageBreak))
        assertEquals(listOf("Önemli"), d.blocks.filterIsInstance<OfficeDocx.Para>().flatMap { p -> p.runs.filter { it.u }.map { it.t } })
    }
}
