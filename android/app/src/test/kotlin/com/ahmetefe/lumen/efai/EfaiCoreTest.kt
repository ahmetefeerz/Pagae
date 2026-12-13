package com.ahmetefe.lumen.efai

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EfaiCoreTest {
    private val g by lazy { JSONObject(javaClass.classLoader!!.getResource("efai_golden.json")!!.readText()) }
    private fun strs(a: JSONArray) = List(a.length()) { a.getString(it) }
    private fun index(book: JSONObject): DocIndex { val idx = DocIndex(); val ps = book.getJSONArray("pages"); for (i in 0 until ps.length()) { val t = ps.getString(i); if (t.isNotBlank()) idx.addPage(i, t) }; idx.finish(); return idx }

    @Test fun folding_language_and_terms_match_the_web_app() {
        val f = g.getJSONArray("fold"); for (i in 0 until f.length()) { val o = f.getJSONObject(i); assertEquals(o.getString("s"), o.getString("fold"), EfaiText.fold(o.getString("s"))) }
        val l = g.getJSONArray("lang"); for (i in 0 until l.length()) { val o = l.getJSONObject(i); assertEquals(o.getString("s"), o.getString("lang"), EfaiText.detectLang(o.getString("full"))) }
        val t = g.getJSONArray("terms"); for (i in 0 until t.length()) { val o = t.getJSONObject(i); assertEquals(o.getString("s"), strs(o.getJSONArray("terms")), EfaiText.terms(o.getString("s"), o.getBoolean("tr"))) }
    }

    @Test fun the_index_cuts_and_ranks_passages_like_the_web_app() {
        val books = g.getJSONArray("books")
        for (b in 0 until books.length()) {
            val book = books.getJSONObject(b); val idx = index(book); val name = book.getString("name")
            assertEquals("$name language", book.getString("lang"), idx.lang)
            val ch = book.getJSONArray("chunks"); assertEquals("$name passages", ch.length(), idx.chunks.size)
            for (i in 0 until ch.length()) { val c = ch.getJSONObject(i); assertEquals("$name passage $i page", c.getInt("page"), idx.chunks[i].page); assertEquals("$name passage $i", c.getString("text"), idx.chunks[i].text); assertEquals("$name passage $i length", c.getInt("len"), idx.chunks[i].len) }
            val se = book.getJSONArray("searches")
            for (i in 0 until se.length()) { val s = se.getJSONObject(i); val hits = idx.search(s.getString("q"), s.getInt("k")).map { idx.chunks.indexOf(it) }; val want = s.getJSONArray("hits"); assertEquals("$name search '${s.getString("q")}'", List(want.length()) { want.getInt(it) }, hits) }
            val sp = book.getJSONArray("spread")
            for (i in 0 until sp.length()) { val s = sp.getJSONObject(i); val want = s.getJSONArray("parts"); val got = idx.spread(s.getInt("budget")); assertEquals("$name spread ${s.getInt("budget")}", List(want.length()) { want.getJSONObject(it).let { p -> Part(p.getInt("page"), p.getString("text")) } }, got) }
        }
    }

    @Test fun passages_for_a_question_are_gathered_like_the_web_app() {
        val books = g.getJSONArray("books"); var n = 0
        for (b in 0 until books.length()) {
            val book = books.getJSONObject(b); val idx = index(book); val ga = book.getJSONArray("gather")
            for (i in 0 until ga.length()) {
                val o = ga.getJSONObject(i); val r = EfaiAsk.gather(o.getString("q"), idx, o.getString("extra"), o.getInt("cur")); val want = o.getJSONArray("parts")
                val label = "${book.getString("name")} '${o.getString("q")}' cur=${o.getInt("cur")} extra='${o.getString("extra")}'"
                assertEquals("$label hits", o.getInt("hits"), r.hits)
                assertEquals(label, List(want.length()) { want.getJSONObject(it).let { p -> Part(p.getInt("page"), p.getString("text")) } }, r.parts); n++
            }
        }
        assertEquals(120, n)
    }

    @Test fun answers_are_split_into_text_bold_and_citations_of_sent_pages_only() {
        val segs = EfaiFormat.segments("Işık **ikilidir** [p.2]. Bkz. [p.3, 9] ve (p.5).", setOf(2, 3, 5))
        assertEquals(listOf(Seg.Txt("Işık ", false), Seg.Txt("ikilidir", true), Seg.Txt(" ", false), Seg.Cite(2), Seg.Txt(". Bkz. ", false), Seg.Cite(3), Seg.Txt(" ve ", false), Seg.Cite(5), Seg.Txt(".", false)), segs)
        assertEquals(listOf(2, 3), EfaiAsk.cited("See p.2 and p. 3, also p.7 and [p.2]", setOf(2, 3, 4)))
        assertEquals("Işık ikilidir . Devam ", EfaiAsk.hideCites("Işık ikilidir [p.2]. Devam [p.3–4]"))
        for (tail in listOf("[", "[p", "[p.", "[p. 1", "[p.12, 1")) assertEquals("a half-arrived citation is hidden: $tail", "Metin ", EfaiAsk.hideCites("Metin $tail"))
        assertEquals("[not a cite] stays", "Bu [not] kalır", EfaiAsk.hideCites("Bu [not] kalır"))
        assertEquals("foton enerji isik", EfaiAsk.cleanKeywords("  foton, enerji!\n\"ışık\" ".replace("ışık", "isik")))
        assertTrue(EfaiAsk.langLine("Bu kitapta ışık ne anlatılıyor?", "auto").contains("Turkish")); assertTrue(EfaiAsk.langLine("Belirsizlik ilkesi nedir?", "auto").contains("same language")); assertTrue(EfaiAsk.langLine("Bu nedir", "en").contains("English"))
        assertTrue(EfaiAsk.userMessage(listOf(Part(1, "metin")), "Soru?", "Answer in Turkish (Türkçe).").startsWith("Book excerpts:\n[p.2] metin\n\nQuestion: Soru?\n"))
    }
}
