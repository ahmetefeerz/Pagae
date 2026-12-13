package com.ahmetefe.lumen.text

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** checked against PyMuPDF, an independent PDF reader: from the same characters, the same words, hits and selections */
class TextLayoutTest {
    private val g by lazy { JSONObject(javaClass.classLoader!!.getResource("text_golden.json")!!.readText()).getJSONArray("cases") }
    private fun page(file: String, i: Int): Pair<PageText, List<Pair<String, FloatArray>>> {
        for (k in 0 until g.length()) { val c = g.getJSONObject(k); if (c.getString("file") != file || c.getInt("page") != i) continue
            val ga = c.getJSONArray("glyphs"); val gl = (0 until ga.length()).map { val a = ga.getJSONArray(it); Glyph(a.getString(0), a.getDouble(1).toFloat(), a.getDouble(2).toFloat(), a.getDouble(3).toFloat(), a.getDouble(4).toFloat()) }
            val wa = c.getJSONArray("words"); val ws = (0 until wa.length()).map { val a = wa.getJSONArray(it); a.getString(0) to FloatArray(4) { j -> a.getDouble(j + 1).toFloat() } }
            return PageText.of(Lines.group(gl)) to ws }
        throw AssertionError("no page $file $i")
    }
    private fun center(b: FloatArray) = floatArrayOf((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)

    @Test fun words_are_the_same_as_an_independent_reader_finds() {
        for (k in 0 until g.length()) {
            val c = g.getJSONObject(k); val (p, ws) = page(c.getString("file"), c.getInt("page"))
            assertEquals("${c.getString("file")} p${c.getInt("page")}", ws.map { it.first }, p.words.map { r -> r.joinToString("") { p.glyphs[it].c } })
        }
    }

    @Test fun the_word_under_a_finger_and_a_selection_between_two_words() {
        val (p, ws) = page("sample.pdf", 1)
        val bel = ws.first { it.first == "Belirsizlik" }.second; val mom = ws.first { it.first == "momentum" }.second
        val c = center(bel); assertEquals("Belirsizlik", p.wordAt(c[0], c[1])!!.text)
        val s = p.select(bel[0] + 0.02f, c[1], mom[0] + 0.01f, center(mom)[1])!!          // ends inside the words: snapped to whole words
        assertEquals("Belirsizlik ilkesine göre konum ve momentum", s.text)
        assertEquals("one box for the one line", 1, s.lines.size)
        val back = p.select(mom[0] + 0.01f, center(mom)[1], bel[0] + 0.02f, c[1])!!; assertEquals("either direction", s.text, back.text)
        // across lines: the line break is kept
        val dalga = ws.first { it.first == "Dalga" && it.second[1] > 0.14f }.second; val cok = ws.first { it.first == "çöker." }.second
        val two = p.select(center(dalga)[0], center(dalga)[1], center(cok)[0], center(cok)[1])!!
        assertTrue(two.text, two.text.startsWith("Dalga fonksiyonu") && two.text.endsWith("çöker.") && two.text.contains("\n")); assertEquals(2, two.lines.size)
        // a point between lines takes the nearest line; a point far right of a line takes its last word
        assertEquals("olasılığını", p.wordAt(0.98f, ws.first { it.first == "olasılığını" }.second.let { center(it)[1] })!!.text)
        assertNull(PageText.EMPTY.wordAt(0.5f, 0.5f))
    }

    @Test fun search_ignores_case_accents_and_turkish_i() {
        val (p, _) = page("sample.pdf", 1)
        assertEquals(2, p.search("belirsizlik").size); assertEquals(2, p.search("BELİRSİZLİK ilkesine").size); assertEquals(2, p.search("olcum yapildiginda").size)
        assertEquals(0, p.search("kuantum bilgisayar").size)
        val (t, _) = page("twocol.pdf", 0)
        assertEquals(1, t.search("istanbul bogazi").size); assertEquals(1, t.search("çağdaş fizik").size); assertEquals(listOf("Işığın", "ışığın"), t.search("isigin").map { it.text }.sorted().reversed().let { l -> l.sortedBy { it[0] != 'I' } })
        val hit = t.search("enerji paketlerinden")[0]; assertEquals("enerji paketlerinden", hit.text); assertTrue("left column", hit.boxes.all { it[2] < 0.5f })
        assertEquals("a match over a line break is found as words", 1, t.search("olay, ışığın").size)
    }

    @Test fun two_columns_and_an_empty_page() {
        val (t, ws) = page("twocol.pdf", 0)
        val a = ws.first { it.first == "Işık" }.second; val b = ws.first { it.first == "davranır." }.second
        assertEquals("Işık hem dalga hem parçacık gibi davranır.", t.select(center(a)[0], center(a)[1], center(b)[0], center(b)[1])!!.text)
        val (e, _) = page("twocol.pdf", 1); assertTrue(e.isEmpty); assertEquals(0, e.search("x").size); assertNull(e.select(0.1f, 0.1f, 0.9f, 0.9f))
        val (l, _) = page("twocol.pdf", 2); assertEquals(1, l.search("dalga fonksiyonu").size)
    }
}
