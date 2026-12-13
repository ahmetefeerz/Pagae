package com.ahmetefe.lumen.office

/** the text-and-look arithmetic of the Word editor: editing the typed text of a paragraph or formatting part of it, on [WordDoc.Run]s */
object RunEdit {
    private fun looks(runs: List<WordDoc.Run>): ArrayList<WordDoc.Run> { val out = ArrayList<WordDoc.Run>(); for (r in runs) for (k in r.text.indices) out.add(r); return out }
    private fun build(text: String, looks: List<WordDoc.Run>, empty: WordDoc.Run?): List<WordDoc.Run> {
        if (text.isEmpty()) return emptyList()
        val out = ArrayList<WordDoc.Run>(); var from = 0
        for (k in 1..text.length) if (k == text.length || !looks[k].sameLook(looks[from])) { out.add(looks[from].copy(text = text.substring(from, k))); from = k }
        return out
    }
    /** [runs] with the text [newText]: what was typed or deleted is found by comparing, and typed text takes the look of the character before it */
    fun edit(runs: List<WordDoc.Run>, newText: String): List<WordDoc.Run> {
        val old = runs.joinToString("") { it.text }; if (old == newText) return runs
        var a = 0; while (a < old.length && a < newText.length && old[a] == newText[a]) a++
        var e = 0; while (e < old.length - a && e < newText.length - a && old[old.length - 1 - e] == newText[newText.length - 1 - e]) e++
        val ins = newText.length - e - a; val ch = looks(runs)
        val look = when { a > 0 -> ch[a - 1]; ch.isNotEmpty() -> ch[0]; else -> runs.firstOrNull() ?: WordDoc.Run("") }
        val all = ArrayList<WordDoc.Run>(); for (k in 0 until a) all.add(ch[k]); repeat(ins) { all.add(look) }; for (k in old.length - e until old.length) all.add(ch[k])
        return build(newText, all, null)
    }
    /** [runs] with [f] applied to the characters [start] until [end] (clamped); the rest is untouched */
    fun format(runs: List<WordDoc.Run>, start: Int, end: Int, f: (WordDoc.Run) -> WordDoc.Run): List<WordDoc.Run> {
        val text = runs.joinToString("") { it.text }; val s = start.coerceIn(0, text.length); val e = end.coerceIn(s, text.length); if (s == e) return runs
        val ch = looks(runs); val cache = HashMap<WordDoc.Run, WordDoc.Run>(); for (k in s until e) ch[k] = cache.getOrPut(ch[k]) { f(ch[k]) }
        return build(text, ch, null)
    }
    /** true when every character in the range has the look [f] reads */
    fun all(runs: List<WordDoc.Run>, start: Int, end: Int, f: (WordDoc.Run) -> Boolean): Boolean {
        val ch = looks(runs); val s = start.coerceIn(0, ch.size); val e = end.coerceIn(s, ch.size); if (s == e) return false; return (s until e).all { f(ch[it]) }
    }
}
