package com.ahmetefe.lumen.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The native library's list rules: what is accepted from the web app, and how the shelf is searched and sorted. */
class LibraryTest {
    private val json = """[
      {"id":"a","title":"Zebra Atlas","type":"PDF","pages":101,"last":50,"opened":300,"added":1,"thumb":"data:image/jpeg;base64,AAAA"},
      {"id":"b","title":"alpha notes","type":"pdf","pages":10,"last":9,"opened":100,"added":2,"thumb":""},
      {"id":"c","title":"Middle Book","type":"docx","pages":1,"last":0,"opened":200,"added":3},
      {"id":"a","title":"duplicate id","pages":5},
      {"title":"no id"}, 7, null,
      {"id":"d","title":"","pages":-4,"last":99,"opened":-5}
    ]"""
    private fun rows() = LibraryStore.parse(json) { id, url -> if (url.isNotEmpty()) "$id.img" else "" }

    @Test fun parse_keeps_good_rows_and_drops_bad_ones() {
        val r = rows(); assertEquals(listOf("a", "b", "c", "d"), r.map { it.id })
        assertEquals("a.img", r[0].cover); assertEquals("", r[1].cover); assertEquals("pdf", r[0].type)
        assertEquals(0.5f, r[0].progress, 1e-6f); assertEquals(1f, r[1].progress, 1e-6f); assertEquals(0f, r[2].progress, 1e-6f)
        val d = r[3]; assertEquals("—", d.title); assertEquals(0, d.pages); assertEquals(0, d.last); assertEquals(0L, d.opened)
    }
    @Test fun parse_rejects_what_is_not_a_list() { assertTrue(runCatching { LibraryStore.parse("{\"x\":1}") { _, _ -> "" } }.isFailure) }
    @Test fun arrange_sorts_and_searches() {
        val r = rows()
        assertEquals(listOf("a", "c", "b", "d"), arrange(r, "", LibrarySort.RECENT).map { it.id })
        assertEquals(listOf("b", "c", "a", "d"), arrange(r, "", LibrarySort.TITLE).map { it.id })
        assertEquals(listOf("b", "a", "c", "d"), arrange(r, "", LibrarySort.PROGRESS).map { it.id })
        assertEquals(listOf("a"), arrange(r, "  ATLAS zeb ", LibrarySort.RECENT).map { it.id })
        assertEquals(emptyList<String>(), arrange(r, "nothing here", LibrarySort.TITLE).map { it.id })
    }
    @Test fun shelves_favourites_collections_and_the_trash() {
        val r = LibraryStore.parse("""[{"id":"a","title":"A","pages":5,"fav":true,"colls":["Fizik","Sınav"]},{"id":"b","title":"B","pages":5,"colls":["Fizik","Fizik",""]},{"id":"c","title":"C","pages":5,"deleted":99,"fav":true,"colls":["Çöp"]}]""") { _, _ -> "" }
        assertEquals(listOf("Fizik", "Sınav"), r[0].collections); assertEquals(listOf("Fizik"), r[1].collections); assertEquals(listOf("Fizik", "Sınav"), collectionsOf(r))
        assertEquals("the trash is not on any shelf", listOf("a", "b"), arrange(r, "", LibrarySort.TITLE, VIEW_ALL).map { it.id }); assertEquals(listOf("a"), arrange(r, "", LibrarySort.TITLE, VIEW_FAV).map { it.id })
        assertEquals(listOf("a", "b"), arrange(r, "", LibrarySort.TITLE, "c:Fizik").map { it.id }); assertEquals(listOf("a"), arrange(r, "", LibrarySort.TITLE, "c:Sınav").map { it.id }); assertTrue(arrange(r, "", LibrarySort.TITLE, "c:Yok").isEmpty())
        assertEquals("Recently deleted shows only what was deleted", listOf("c"), arrange(r, "", LibrarySort.TITLE, VIEW_TRASH).map { it.id })
    }
    @Test fun what_is_done_on_the_shelf_is_recorded_as_states_not_toggles() {
        val ops = LibraryOps(); val row = BookRow("k1", "Eski Ad", "pdf", 10, 0, 0, 0, ""); assertTrue(ops.isEmpty)
        assertEquals(null, ops.rename(row, "   ")); assertEquals(null, ops.rename(row, "Eski Ad")); assertTrue(ops.isEmpty)
        val a = ops.rename(row, "  Yeni   Ad  ")!!; assertEquals("Yeni Ad", a.title); val b = ops.favorite(a, true); assertTrue(b.fav); val c = ops.trash(b, 1234); assertEquals(1234L, c.deleted); val d = ops.restore(c); assertEquals(0L, d.deleted)
        val j = org.json.JSONArray(ops.json()); assertEquals(4, j.length()); assertEquals("rename", j.getJSONObject(0).getString("op")); assertEquals("Yeni Ad", j.getJSONObject(0).getString("title"))
        assertEquals(true, j.getJSONObject(1).getBoolean("value")); assertEquals(1234L, j.getJSONObject(2).getLong("at")); assertEquals("restore", j.getJSONObject(3).getString("op"))
        assertEquals(120, ops.title("x".repeat(500))!!.length)
    }
}
