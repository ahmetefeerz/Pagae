package com.ahmetefe.lumen.study

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Kotlin study logic against the web app's (tools/export_study_golden.js), plus how a session plays out. */
class StudyCoreTest {
    private val g = JSONObject(javaClass.classLoader!!.getResource("study_golden.json")!!.readText())
    private val now = g.getLong("now")
    private fun deck(): List<StudyItem> { val a = g.getJSONArray("deck"); return (0 until a.length()).map { StudyDecks.item(a.getJSONObject(it))!! } }
    private fun rng(seed0: Int): () -> Double { var s = seed0.toLong(); return { s = (s * 1664525L + 1013904223L) and 0xFFFFFFFFL; s / 4294967296.0 } }
    private fun <T> JSONArray.map(f: (JSONObject) -> T) = (0 until length()).map { f(getJSONObject(it)) }

    @Test fun folding_and_normalising_text_match_the_web_app() { g.getJSONArray("fold").map { o -> assertEquals(o.getString("fold"), StudyCore.fold(o.getString("s"))); assertEquals(o.getString("norm"), StudyCore.norm(o.getString("s"))) } }
    @Test fun spaced_repetition_moves_through_the_same_boxes_and_dates() {
        val it = StudyItem("g", "c", "Soru g", emptyList(), -1, "Cevap g", emptyList(), "", -1, "", "", "", "", false)
        g.getJSONArray("grades").map { o -> StudyCore.grade(it, o.getInt("g"), o.getLong("now")); val s = o.getJSONObject("state")
            assertEquals(s.getInt("box"), it.box); assertEquals(s.getInt("n"), it.n); assertEquals(s.getInt("ok"), it.ok); assertEquals(s.getInt("bad"), it.bad); assertEquals(s.getLong("due"), it.due); assertEquals(s.getLong("last"), it.last) }
    }
    @Test fun what_counts_as_usable_and_the_deck_numbers_match() {
        val d = deck(); val u = g.getJSONArray("usable"); d.forEachIndexed { i, it -> assertEquals(it.id, u.getBoolean(i), StudyCore.usable(it)) }
        val c = StudyCore.counts(d, now); val w = g.getJSONObject("counts")
        assertEquals(listOf(w.getInt("total"), w.getInt("q"), w.getInt("c"), w.getInt("s"), w.getInt("due"), w.getInt("fresh"), w.getInt("mastered")), listOf(c.total, c.q, c.c, c.s, c.due, c.fresh, c.mastered))
    }
    @Test fun topics_come_out_in_the_same_order_with_the_same_numbers() {
        val mine = StudyCore.topicStats(deck().filter(StudyCore::usable)); val want = g.getJSONArray("topics"); assertEquals(want.length(), mine.size)
        want.map { it }.forEachIndexed { i, o -> val t = mine[i]; assertEquals(o.getString("topic"), t.topic); assertEquals(listOf(o.getInt("n"), o.getInt("seen"), o.getInt("ok"), o.getInt("bad"), o.getInt("box")), listOf(t.n, t.seen, t.ok, t.bad, t.box))
            if (o.isNull("acc")) assertNull(t.acc) else assertEquals(o.getDouble("acc"), t.acc!!, 1e-12); assertEquals(o.getDouble("mastery"), t.mastery, 1e-12) }
    }
    @Test fun sessions_contain_the_same_items_in_the_same_order() {
        val all = g.getJSONArray("sessions"); assertTrue(all.length() >= 27)
        all.map { o -> val ids = o.getJSONArray("ids"); val want = (0 until ids.length()).map { ids.getString(it) }
            val got = StudyCore.buildSession(deck(), o.getString("mode"), o.getInt("n"), o.optString("topic").ifEmpty { null }, o.optString("only").ifEmpty { null }, now, rng(o.getInt("seed"))).map { it.id }
            assertEquals("${o.getString("mode")} n=${o.getInt("n")} topic=${o.optString("topic")} only=${o.optString("only")} seed=${o.getInt("seed")}", want, got) }
    }
    @Test fun typed_answers_get_the_same_score() { val d = deck().associateBy { it.id }; g.getJSONArray("shorts").map { o -> assertEquals(o.getString("user"), o.getDouble("score"), StudyCore.checkShort(o.getString("user"), d.getValue(o.getString("id"))), 1e-12) } }

    @Test fun a_study_session_grades_at_once_and_brings_a_wrong_answer_back_once() {
        var t = now; val d = deck().associateBy { it.id }; val s = StudySession("study", listOf(d.getValue("q2"), d.getValue("c2"), d.getValue("s1")), clock = { t })
        assertEquals("q2", s.current!!.id); assertFalse(s.pick(3)!!); assertTrue(s.shown); assertNull("a second tap does nothing", s.pick(1)); assertEquals("the wrong one is asked again at the end", 4, s.size)
        assertEquals(0, d.getValue("q2").box); assertEquals(1, d.getValue("q2").bad); s.next()
        assertEquals("c2", s.current!!.id); assertFalse(s.shown); s.reveal(); assertTrue(s.shown); s.rate(3); assertEquals(2, d.getValue("c2").box); assertEquals(now + 3 * StudyCore.DAY, d.getValue("c2").due)
        assertEquals("s1", s.current!!.id); s.check("belirsizlik ilkesi, konum ve momentum"); assertEquals(1.0, s.score, 1e-9); assertEquals("belirsizlik ilkesi, konum ve momentum", s.typed); s.rate(2)
        assertEquals("q2", s.current!!.id); assertTrue(s.pick(1)!!); assertEquals("not a third time", 4, s.size); s.next(); assertTrue(s.finished); t += 65_000
        val r = s.result(); assertEquals("first answers only", 3, r.asked); assertEquals(2, r.right); assertEquals(65, r.seconds); assertEquals(listOf("q2" to 3), r.wrong.map { it.first.id to it.second }); assertEquals(setOf("q2", "c2", "s1"), s.touched.keys)
    }
    @Test fun an_exam_shows_nothing_until_the_end_and_never_repeats() {
        val d = deck().associateBy { it.id }; val s = StudySession("exam", listOf(d.getValue("q2"), d.getValue("q8")), clock = { now })
        assertFalse(s.pick(0)!!); assertFalse("no feedback during an exam", s.shown); assertEquals(2, s.size); s.next(); assertTrue(s.pick(1)!!); s.next(); assertTrue(s.finished); assertEquals(1, s.result().right)
    }
    @Test fun decks_from_the_web_app_are_read_carefully_and_changes_go_back_as_values() {
        val json = """[{"book":"b1","title":"Kuantum","kind":"text","items":[{"id":"x1","t":"q","q":"S?","o":["a","b","c"],"a":2,"e":"çünkü","tp":"Dalga","box":3,"n":4,"ok":3,"bad":1,"due":99,"last":5},{"id":"x1","t":"q","q":"dup","o":["a","b","c"],"a":0},
          {"id":"x2","t":"video","q":"?"},{"id":"","t":"c","q":"?"},{"id":"x3","t":"c","q":" ","e":"e"},{"id":"x4","t":"q","q":"S","o":["a","b","c"],"a":9,"box":40,"n":-3},7,null]},
          {"book":"b1","title":"again","items":[{"id":"y","t":"c","q":"k","e":"e"}]},{"book":"b2","title":"","items":[{"id":"z","t":"q","q":"unanswered","o":["a","b","c"],"a":-1}]},{"title":"no book","items":[]},"x"]"""
        val decks = StudyDecks.parse(json); assertEquals(listOf("b1"), decks.map { it.book }); assertEquals(listOf("x1", "x4"), decks[0].items.map { it.id })
        val x1 = decks[0].items[0]; assertEquals(listOf(3, 4, 3, 1), listOf(x1.box, x1.n, x1.ok, x1.bad)); val x4 = decks[0].items[1]; assertEquals("an answer outside the options is no answer", -1, x4.a); assertEquals(6, x4.box); assertEquals(0, x4.n)
        assertTrue(StudyDecks.parse("nonsense").isEmpty()); assertTrue(StudyDecks.parse(null).isEmpty())
        StudyCore.grade(x1, 2, 1000); val ops = JSONArray(StudyDecks.ops(mapOf("b1" to listOf(x1)), listOf(StudyDecks.historyLine("b1", "study", StudySession.Result(3, 2, 40, emptyList()), 2000))))
        val o = ops.getJSONObject(0); assertEquals("item", o.getString("op")); assertEquals("b1", o.getString("book")); assertEquals("x1", o.getString("id")); assertEquals(4, o.getInt("box")); assertEquals(5, o.getInt("n")); assertEquals(1000L + 16 * StudyCore.DAY, o.getLong("due"))
        val h = ops.getJSONObject(1); assertEquals("hist", h.getString("op")); assertEquals(3, h.getInt("n")); assertEquals(2, h.getInt("ok")); assertEquals(40, h.getInt("secs"))
    }
}
