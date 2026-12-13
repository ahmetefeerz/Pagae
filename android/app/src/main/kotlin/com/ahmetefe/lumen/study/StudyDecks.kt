package com.ahmetefe.lumen.study

import org.json.JSONArray
import org.json.JSONObject

/** The deck of one book, as the native study screen holds it. */
class StudyDeck(val book: String, val title: String, val kind: String, val items: List<StudyItem>)

/**
 * Reading the decks the web app sends and writing back what a study session changed. The web app owns the decks; the native
 * screen gets a copy and returns, per item, where it now stands in spaced repetition (values, not "add one"), so applying it
 * twice changes nothing. Nothing in the copy is trusted: sizes are capped and odd entries skipped.
 */
object StudyDecks {
    const val MAX_DECKS = 400; const val MAX_ITEMS = 6000
    private fun text(o: JSONObject, k: String, cap: Int) = (if (o.isNull(k)) "" else o.optString(k, "")).take(cap)
    private fun list(o: JSONObject, k: String, n: Int, cap: Int): List<String> { val a = o.optJSONArray(k) ?: return emptyList(); return (0 until minOf(a.length(), n)).map { (if (a.isNull(it)) "" else a.optString(it, "")).take(cap) } }
    fun item(o: JSONObject): StudyItem? {
        val id = text(o, "id", 80); val t = text(o, "t", 2); val q = text(o, "q", 4000); if (id.isEmpty() || t !in setOf("q", "c", "s") || q.isBlank()) return null
        val opts = list(o, "o", 6, 1200)
        return StudyItem(id, t, q, opts, o.optInt("a", -1).let { if (it in opts.indices) it else -1 }, text(o, "e", 4000), list(o, "k", 12, 200).filter { it.isNotBlank() }, text(o, "tp", 120), o.optInt("p", -1), text(o, "kind", 8),
            text(o, "quote", 1200), text(o, "why", 1200), text(o, "src", 16), o.optBoolean("fig", false),
            o.optInt("box", 0).coerceIn(0, 6), o.optInt("n", 0).coerceAtLeast(0), o.optInt("ok", 0).coerceAtLeast(0), o.optInt("bad", 0).coerceAtLeast(0), o.optLong("due", 0).coerceAtLeast(0), o.optLong("last", 0).coerceAtLeast(0))
    }
    fun parse(json: String?): List<StudyDeck> {
        val arr = try { JSONArray(json ?: "") } catch (_: Exception) { return emptyList() }; val out = ArrayList<StudyDeck>(); val seen = HashSet<String>()
        for (i in 0 until minOf(arr.length(), MAX_DECKS)) {
            val d = arr.optJSONObject(i) ?: continue; val book = text(d, "book", 120); if (book.isEmpty() || !seen.add(book)) continue
            val src = d.optJSONArray("items") ?: continue; val items = ArrayList<StudyItem>(); val ids = HashSet<String>()
            for (j in 0 until minOf(src.length(), MAX_ITEMS)) { val it = src.optJSONObject(j)?.let(::item) ?: continue; if (ids.add(it.id)) items.add(it) }
            if (items.any(StudyCore::usable)) out.add(StudyDeck(book, text(d, "title", 300).ifBlank { "—" }, text(d, "kind", 12), items))
        }
        return out
    }
    /** [{book, id, box, n, ok, bad, due, last}] for every item a session touched, plus one history line per finished session */
    fun ops(changes: Map<String, Collection<StudyItem>>, history: List<JSONObject>): String {
        val a = JSONArray()
        for ((book, items) in changes) for (it in items) a.put(JSONObject().put("op", "item").put("book", book).put("id", it.id).put("box", it.box).put("n", it.n).put("ok", it.ok).put("bad", it.bad).put("due", it.due).put("last", it.last))
        for (h in history) a.put(h)
        return a.toString()
    }
    fun historyLine(book: String, mode: String, r: StudySession.Result, now: Long): JSONObject = JSONObject().put("op", "hist").put("book", book).put("t", now).put("m", mode).put("n", r.asked).put("ok", r.right).put("secs", r.seconds)
}
