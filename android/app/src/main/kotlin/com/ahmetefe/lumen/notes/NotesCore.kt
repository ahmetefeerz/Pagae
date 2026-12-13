package com.ahmetefe.lumen.notes

import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.sqrt

/**
 * The reader's marks on one book, as the native notes screen sees them: a copy the web app sends (it stays the owner), in the
 * order the web list uses (page, then top to bottom). Pen strokes and shapes come without their points - the list only needs
 * what they are and where.
 */
class Note(val id: String, val page: Int, val type: String, var color: String, var text: String, val t: Long, val tool: String, val shape: String) {
    val drawing get() = type == "ink" || type == "shape"
}

/** what the screen is given: the book, its marks, the colour palette and what the reader's colours mean */
class NotesData(val book: String, val title: String, val pages: Int, val items: List<Note>, val hex: Map<String, String>, val meanings: Map<String, String>) {
    companion object {
        val TEXT_COLORS = listOf("yellow", "green", "red", "blue")
        /** the colours a sticky note can take (the web note sheet offers the four meaning colours and pink) */
        val NOTE_COLORS = TEXT_COLORS + "pink"
        val TYPES = setOf("hl", "ul", "st", "note", "ink", "shape", "text", "img")
        private val HEX = Regex("#[0-9a-fA-F]{6}")
        fun parse(json: String?): NotesData {
            val o = try { JSONObject(json ?: "{}") } catch (_: Exception) { JSONObject() }
            val list = ArrayList<Note>(); val a = o.optJSONArray("items") ?: JSONArray(); val seen = HashSet<String>()
            for (i in 0 until minOf(a.length(), 20_000)) {
                val x = a.optJSONObject(i) ?: continue; val id = x.optString("id").take(64); val type = x.optString("type")
                val page = x.optInt("page", -1); if (id.isEmpty() || page < 0 || type !in TYPES || !seen.add(id)) continue
                list.add(Note(id, page, type, x.optString("color", "yellow").take(16), x.optString("text").take(20_000), x.optLong("t", 0), x.optString("tool").take(16), x.optString("shape").take(32)))
            }
            fun map(k: String, ok: (String) -> Boolean): Map<String, String> { val m = LinkedHashMap<String, String>(); val j = o.optJSONObject(k) ?: return m; for (key in j.keys()) { val v = j.optString(key); if (key.length <= 16 && ok(v)) m[key] = v }; return m }
            return NotesData(o.optString("book").take(120), o.optString("title").take(300), o.optInt("pages", 0), list, map("hex") { HEX.matches(it) }, map("meanings") { it.length <= 40 })
        }
    }
}

/** the filters of the list: kind ("all", "hl", "ul", "st", "note", "draw"), one colour or none, a search, and how to group */
data class NotesFilter(val type: String = "all", val color: String? = null, val q: String = "", val group: String = "page")

object NotesCore {
    val KINDS = listOf("all", "hl", "ul", "st", "note", "draw")

    fun matchesType(a: Note, type: String) = type == "all" || (if (type == "draw") a.drawing else a.type == type)

    private val MARKS = Regex("\\p{M}+")
    /** Turkish-aware search folding (as the web app's Efai.fold): İ/I/ı all become i, accents drop, so "BELİRSİZLİK" finds "belirsizlik" */
    fun fold(s: String) = MARKS.replace(java.text.Normalizer.normalize(s.replace("İ", "i").lowercase(Locale.ROOT).replace("ı", "i"), java.text.Normalizer.Form.NFD), "")

    /**
     * The marks the filters let through, in list order; [label] is what the search also looks in (the kind and colour names).
     * The search is folded (the web list only lower-cases, so a Turkish capital İ never matched there).
     */
    fun filter(items: List<Note>, f: NotesFilter, label: (Note) -> String): List<Note> {
        val q = fold(f.q.trim())
        return items.filter { matchesType(it, f.type) && (f.color == null || it.color == f.color) && (q.isEmpty() || fold(it.text + " " + label(it)).contains(q)) }
    }

    /** the colours in use, in order of first appearance */
    fun colorsUsed(items: List<Note>) = items.map { it.color }.distinct()

    /**
     * Groups a filtered list the way the web list does: by page (list order), by colour (colour name order, then page) or by
     * date (newest first). [key] names a group; groups keep the order their first member has.
     */
    fun group(list: List<Note>, mode: String, key: (Note) -> String): List<Pair<String, List<Note>>> {
        val ord = when (mode) { "date" -> list.sortedByDescending { it.t }; "color" -> list.sortedWith(compareBy<Note> { it.color }.thenBy { it.page }); else -> list }
        val out = LinkedHashMap<String, MutableList<Note>>(); for (a in ord) out.getOrPut(key(a)) { ArrayList() }.add(a)
        return out.map { it.key to it.value }
    }

    /** the texts a summary is built from: highlighted, underlined and struck passages (not the reader's own notes) */
    fun passages(list: List<Note>) = list.filter { it.text.isNotBlank() && it.type != "note" }.map { it.text.replace(Regex("\\s+"), " ").trim() }

    /** joins passages the way the web app does before summarising them */
    fun joined(texts: List<String>) = texts.joinToString(". ").replace(Regex("\\.\\s*\\."), ".")

    /**
     * The marks as Markdown, page by page, as the web app shares them. [words] supplies the few words in the reader's language:
     * "page" (with %d), "note", and the date line.
     */
    fun markdown(title: String, dateLine: String, list: List<Note>, meaning: (Note) -> String, typeName: (Note) -> String, pageWord: String, noteWord: String): String {
        val lines = arrayListOf("# $title", "_${dateLine}_", ""); var page = -1
        for (a in list.sortedBy { it.page }) {
            if (a.page != page) { page = a.page; lines.add(""); lines.add("## " + pageWord.replace("%d", (page + 1).toString())) }
            val m = meaning(a); val tag = if (m.isNotEmpty()) " _[${m}]_" else ""
            when (a.type) {
                "note" -> lines.add("- **$noteWord:** ${a.text}$tag")
                "hl", "ul", "st" -> { val s = if (a.type == "st") "~~" else ""; lines.add("- $s“${a.text.ifEmpty { "…" }}”$s$tag") }
                else -> lines.add("- (${typeName(a)})$tag")
            }
        }
        return lines.joinToString("\n")
    }
}

/**
 * The on-device summary of a text (the same extractive method as the web app's Efai.summarizeLocal, ported line by line and
 * compared against it in NotesCoreTest): sentences scored by how many of the text's frequent words they hold, a bonus for the
 * first one, the best few kept in their original order, plus the most frequent words as key words.
 */
object Summary {
    class Result(val bullets: List<String>, val keywords: List<String>, val lang: String)
    private val STOP = ("a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those i you he she we they them his her our your their not no do does did have has had will would can could should may might than then so such also into over under about after before between more most other some any each very just there here which who whom what when where why how " +
        "ve bir ve veya ama ile için bu şu o da de mi mı mu mü ne çok daha en gibi kadar ise ki ya hem her tüm bazı olan olarak olarak oldu olur olmuş var yok ben sen biz siz onlar bunu şunu onu bunlar şunlar diye göre sonra önce ancak fakat çünkü ayrıca").split(" ").toSet()
    private val TR = Regex("[çğıöşüÇĞİÖŞÜ]")
    private val WORD = Regex("[\\p{L}\\p{N}']+"); private val DIGITS = Regex("^\\d+$")
    private val STEM = Regex("(ing|ed|es|s|lar|ler|ın|in|un|ün|da|de|ta|te|ı|i|u|ü)$")
    private val SPLIT = Regex("(?<=[.!?…])\\s+(?=[\\p{Lu}\\p{N}\"“(])")

    /** JavaScript's toLowerCase: locale-free, and İ becomes i + a combining dot, exactly as there */
    private fun lower(s: String) = s.lowercase(Locale.ROOT)
    fun words(s: String) = WORD.findAll(lower(s)).map { it.value }.filter { it.length > 2 && it !in STOP && !DIGITS.matches(it) }.toList()
    fun stem(w: String) = STEM.replace(w, "")

    fun sentences(text: String): List<String> {
        val flat = text.replace(Regex("\\s*\\n\\s*"), " ").replace(Regex("\\s+"), " ").trim()
        val parts = flat.split(SPLIT).map { it.trim() }.filter { it.length >= 25 }
        return if (parts.isNotEmpty()) parts else if (flat.length >= 25) listOf(flat) else emptyList()
    }

    fun summarize(text: String, maxBullets: Int = 4): Result? {
        val lang = if (TR.containsMatchIn(text)) "tr" else "en"; val sents = sentences(text); if (sents.isEmpty()) return null
        val all = words(text); val tf = LinkedHashMap<String, Int>(); for (w in all) { val k = stem(w); tf[k] = (tf[k] ?: 0) + 1 }
        val max = maxOf(1, tf.values.maxOrNull() ?: 1).toDouble()
        class S(val s: String, val i: Int, val score: Double)
        val scored = sents.mapIndexed { i, s ->
            val ws = words(s); if (ws.isEmpty()) S(s, i, 0.0) else {
                var sc = 0.0; for (w in ws) sc += (tf[stem(w)] ?: 0) / max
                sc /= sqrt(ws.size + 4.0); if (i == 0) sc *= 1.35; if (s.length > 320) sc *= 0.7; if (s.length < 45) sc *= 0.8
                S(s, i, sc)
            }
        }
        val n = minOf(maxBullets, maxOf(1, ceil(sents.size / 3.0).toInt()))
        val picked = scored.sortedByDescending { it.score }.take(n).sortedBy { it.i }.map { it.s }
        val keywords = tf.entries.sortedByDescending { it.value }.take(6).map { (k, _) -> all.firstOrNull { stem(it) == k } ?: k }
        return Result(picked, keywords, lang)
    }
}

/**
 * What the reader changed on the screen, kept as end states so handing it back twice does no harm: the marks removed (with an
 * undo for the last ones) and each note's final text and colour.
 */
class NotesEdits(private val data: NotesData) {
    private val removed = LinkedHashMap<String, Note>(); private val undo = ArrayList<String>()
    private val before = HashMap<String, Pair<String, String>>()

    fun visible() = data.items.filter { it.id !in removed }
    fun remove(a: Note) { if (removed.put(a.id, a) == null) undo.add(a.id) }
    val canUndo get() = undo.isNotEmpty()
    /** brings back the last removed mark; returns it */
    fun undoRemove(): Note? { val id = undo.removeLastOrNull() ?: return null; return removed.remove(id) }
    /** changes a note's text and colour; an empty text is not allowed (the web sheet asks for some text too) */
    fun edit(a: Note, text: String, color: String): Boolean {
        val t = text.trim().take(20_000); if (t.isEmpty() || a.type != "note" || color !in NotesData.NOTE_COLORS) return false
        before.putIfAbsent(a.id, a.text to a.color); a.text = t; a.color = color; return true
    }
    val changed get() = removed.isNotEmpty() || before.any { (id, b) -> data.items.firstOrNull { it.id == id }?.let { it.text to it.color } != b }

    /** [{op:"del", id}] for every removed mark, [{op:"upd", id, text, color}] for every note that ends up different */
    fun ops(): JSONArray {
        val out = JSONArray()
        for (id in removed.keys) out.put(JSONObject().put("op", "del").put("id", id))
        for ((id, b) in before) { if (id in removed) continue; val a = data.items.firstOrNull { it.id == id } ?: continue; if ((a.text to a.color) != b) out.put(JSONObject().put("op", "upd").put("id", id).put("text", a.text).put("color", a.color)) }
        return out
    }
}
