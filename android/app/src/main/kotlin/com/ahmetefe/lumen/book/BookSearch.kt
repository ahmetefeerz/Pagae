package com.ahmetefe.lumen.book

/** A box on a page, as fractions of the page (0..1), with the colour it is painted in (ARGB). */
class Mark(val left: Float, val top: Float, val right: Float, val bottom: Float, val color: Int)

/**
 * Search results in a book: every match with its page and boxes, the one the reader is looking at, and stepping through
 * them. Pure Kotlin; the text itself comes from whoever can read the PDF's text.
 */
class BookSearch {
    class Hit(val page: Int, val boxes: List<FloatArray>)
    private val hits = ArrayList<Hit>()
    var query = ""; private set
    var current = -1; private set
    val count get() = hits.size
    val hit get() = hits.getOrNull(current)

    fun start(q: String) { query = clean(q); hits.clear(); current = -1 }
    /** matches of one page, in reading order; pages may arrive in any order */
    fun add(page: Int, matches: List<List<FloatArray>>) {
        for (m in matches) { val boxes = m.filter { it.size >= 4 && it[2] > it[0] && it[3] > it[1] }; if (boxes.isNotEmpty()) hits.add(Hit(page, boxes)) }
        hits.sortWith(compareBy<Hit> { it.page }.thenBy { it.boxes[0][1] }.thenBy { it.boxes[0][0] })
    }
    /** the first match on or after [page] becomes the current one (wrapping to the start); returns it */
    fun focusFrom(page: Int): Hit? { if (hits.isEmpty()) return null; val i = hits.indexOfFirst { it.page >= page }; current = if (i >= 0) i else 0; return hit }
    fun next(): Hit? { if (hits.isEmpty()) return null; current = (current + 1) % hits.size; return hit }
    fun previous(): Hit? { if (hits.isEmpty()) return null; current = (current - 1 + hits.size) % hits.size; return hit }
    fun clear() { query = ""; hits.clear(); current = -1 }
    /** what to paint, page by page: every match softly, the current one strongly */
    fun marks(): Map<Int, List<Mark>> {
        val out = HashMap<Int, ArrayList<Mark>>()
        hits.forEachIndexed { i, h -> val c = if (i == current) CURRENT else OTHER; val l = out.getOrPut(h.page) { ArrayList() }; for (b in h.boxes) l.add(Mark(b[0], b[1], b[2], b[3], c)) }
        return out
    }
    companion object {
        const val OTHER = 0x66FFD54A; const val CURRENT = 0x99FF8A1F.toInt()
        /** trims and collapses spaces; a search needs at least two characters (one letter would match half the book) */
        fun clean(q: String) = q.trim().replace(Regex("\\s+"), " ").take(120)
        fun usable(q: String) = clean(q).length >= 2
    }
}
