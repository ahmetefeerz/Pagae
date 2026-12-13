package com.ahmetefe.lumen.notes

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NotesCoreTest {
    private fun golden() = JSONObject(javaClass.classLoader!!.getResource("notes_golden.json")!!.readText())
    private fun sample() = NotesData.parse(JSONObject().put("book", "k1").put("title", "Kuantum").put("pages", 40)
        .put("items", org.json.JSONArray()
            .put(JSONObject().put("id", "a1").put("page", 0).put("type", "hl").put("color", "yellow").put("text", "Işık hem dalga hem parçacıktır").put("t", 300))
            .put(JSONObject().put("id", "a2").put("page", 0).put("type", "note").put("color", "pink").put("text", "Sınavda çıkar").put("t", 500))
            .put(JSONObject().put("id", "a3").put("page", 2).put("type", "ink").put("color", "black").put("tool", "pen").put("t", 100))
            .put(JSONObject().put("id", "a4").put("page", 3).put("type", "st").put("color", "red").put("text", "Yanlış tanım").put("t", 400))
            .put(JSONObject().put("id", "a5").put("page", 3).put("type", "ul").put("color", "green").put("text", "Belirsizlik ilkesi").put("t", 200))
            .put(JSONObject().put("id", "a1").put("page", 5).put("type", "hl"))          // a repeated id is dropped
            .put(JSONObject().put("id", "bad").put("page", 1).put("type", "virus"))      // an unknown kind is dropped
            .put(JSONObject().put("id", "neg").put("page", -1).put("type", "hl")))
        .put("hex", JSONObject().put("yellow", "#fde047").put("evil", "url(x)"))
        .put("meanings", JSONObject().put("yellow", "Önemli").put("red", "Dikkat")).toString())

    @Test fun summary_matches_the_web_app() {
        val cases = golden().getJSONArray("cases")
        for (i in 0 until cases.length()) {
            val c = cases.getJSONObject(i); val text = c.getString("text")
            val sj = c.getJSONArray("sentences"); assertEquals("sentences of case $i", List(sj.length()) { sj.getString(it) }, Summary.sentences(text))
            val r = Summary.summarize(text, c.getInt("n")); val want = c.optJSONObject("result")
            if (want == null) { assertNull("case $i", r); continue }
            val b = want.getJSONArray("bullets"); val k = want.getJSONArray("keywords")
            assertEquals("bullets of case $i", List(b.length()) { b.getString(it) }, r!!.bullets)
            assertEquals("keywords of case $i", List(k.length()) { k.getString(it) }, r.keywords)
            assertEquals("language of case $i", want.getString("lang"), r.lang)
        }
    }

    @Test fun parse_keeps_only_sound_marks_and_colours() {
        val d = sample()
        assertEquals(listOf("a1", "a2", "a3", "a4", "a5"), d.items.map { it.id })
        assertEquals(mapOf("yellow" to "#fde047"), d.hex)
        assertEquals("Önemli", d.meanings["yellow"]); assertEquals(40, d.pages)
        assertEquals(0, NotesData.parse("not json").items.size)
    }

    @Test fun filters_like_the_web_list() {
        val d = sample(); val label: (Note) -> String = { it.type + " " + it.color }
        assertEquals(5, NotesCore.filter(d.items, NotesFilter(), label).size)
        assertEquals(listOf("a3"), NotesCore.filter(d.items, NotesFilter(type = "draw"), label).map { it.id })
        assertEquals(listOf("a2"), NotesCore.filter(d.items, NotesFilter(type = "note"), label).map { it.id })
        assertEquals(listOf("a4"), NotesCore.filter(d.items, NotesFilter(color = "red"), label).map { it.id })
        assertEquals(listOf("a5"), NotesCore.filter(d.items, NotesFilter(q = "  BELİRSİZLİK "), label).map { it.id })
        assertEquals(listOf("a2", "a3"), NotesCore.filter(d.items, NotesFilter(q = "ink"), label).map { it.id })
        assertEquals(listOf("a1"), NotesCore.filter(d.items, NotesFilter(q = "ISIK hem DALGA"), label).map { it.id })   // without Turkish letters
        assertEquals(listOf("a2"), NotesCore.filter(d.items, NotesFilter(q = "SINAV"), label).map { it.id })      // kind and colour names are searched too ("ink", "pink")
        assertEquals(listOf("yellow", "pink", "black", "red", "green"), NotesCore.colorsUsed(d.items))
    }

    @Test fun groups_by_page_colour_and_date() {
        val d = sample()
        assertEquals(listOf("p1" to listOf("a1", "a2"), "p3" to listOf("a3"), "p4" to listOf("a4", "a5")), NotesCore.group(d.items, "page") { "p" + (it.page + 1) }.map { it.first to it.second.map { n -> n.id } })
        assertEquals(listOf("black", "green", "pink", "red", "yellow"), NotesCore.group(d.items, "color") { it.color }.map { it.first })
        assertEquals(listOf("a2", "a4", "a1", "a5", "a3"), NotesCore.group(d.items, "date") { it.id }.flatMap { it.second }.map { it.id })
    }

    @Test fun markdown_is_page_by_page() {
        val d = sample(); val md = NotesCore.markdown("Kuantum", "Pagae notları · 1.1.2027", d.items, { d.meanings[it.color] ?: "" }, { if (it.type == "ink") "Kalem" else it.type }, "Sayfa %d", "Not")
        assertEquals(listOf("# Kuantum", "_Pagae notları · 1.1.2027_", "", "", "## Sayfa 1", "- “Işık hem dalga hem parçacıktır” _[Önemli]_", "- **Not:** Sınavda çıkar", "", "## Sayfa 3", "- (Kalem)", "", "## Sayfa 4", "- ~~“Yanlış tanım”~~ _[Dikkat]_", "- “Belirsizlik ilkesi”"), md.split("\n"))
        assertEquals(listOf("Işık hem dalga hem parçacıktır", "Yanlış tanım", "Belirsizlik ilkesi"), NotesCore.passages(d.items))
        assertEquals("A. B. C", NotesCore.joined(listOf("A.", "B", "C")))
    }

    @Test fun edits_hand_back_end_states_only() {
        val d = sample(); val e = NotesEdits(d); val note = d.items[1]
        assertFalse(e.changed); assertEquals(0, e.ops().length())
        assertFalse(e.edit(note, "   ", "yellow")); assertFalse(e.edit(note, "x", "black")); assertFalse(e.edit(d.items[0], "x", "yellow"))
        assertTrue(e.edit(note, "Sınavda kesin çıkar", "blue")); assertTrue(e.changed)
        e.edit(note, "Sınavda çıkar", "pink"); assertFalse("back to how it was: nothing to hand back", e.changed); assertEquals(0, e.ops().length())
        e.edit(note, "Yeni", "green"); e.remove(d.items[0]); e.remove(d.items[0]); e.remove(d.items[2])
        assertEquals(listOf("a2", "a4", "a5"), e.visible().map { it.id })
        assertEquals("a3", e.undoRemove()!!.id); assertEquals(listOf("a2", "a3", "a4", "a5"), e.visible().map { it.id })
        val ops = e.ops(); assertEquals(2, ops.length())
        assertEquals("del", ops.getJSONObject(0).getString("op")); assertEquals("a1", ops.getJSONObject(0).getString("id"))
        assertEquals("upd", ops.getJSONObject(1).getString("op")); assertEquals("Yeni", ops.getJSONObject(1).getString("text")); assertEquals("green", ops.getJSONObject(1).getString("color"))
        e.remove(note); assertEquals("a removed note is only removed", 2, e.ops().length()); assertEquals("del", e.ops().getJSONObject(1).getString("op"))
        e.undoRemove(); e.undoRemove(); assertFalse(e.canUndo); assertNull(e.undoRemove())
    }
}
