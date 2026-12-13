package com.ahmetefe.lumen.scan

import com.ahmetefe.lumen.tools.PageRanges

/**
 * Which scanned pages go into the next PDF. Every page is in by default; a page left out stays in the scan (it can be used
 * for another PDF later). Pages are known by a stable key (their picture's path), so moving or deleting pages keeps the choice.
 */
object ScanChoice {
    /** the pages that go in, in the scan's own order */
    fun <T> chosen(pages: List<T>, key: (T) -> String, off: Map<String, Boolean>): List<T> = pages.filter { off[key(it)] != true }

    /** a typed page list ("1, 3, 5-7", "odd") -> the keys to leave out; null when it cannot be read or picks no page */
    fun offFor(spec: String, keys: List<String>): Set<String>? {
        val sel = try { PageRanges.parse(spec, keys.size) } catch (_: PageRanges.Bad) { return null }
        if (sel.isEmpty()) return null
        val keep = sel.toSet(); return keys.indices.filter { it !in keep }.map { keys[it] }.toSet()
    }

    /** the chosen pages written short, 1-based: "1, 3, 5-7" (empty when none) */
    fun label(keys: List<String>, off: Map<String, Boolean>): String {
        val on = keys.indices.filter { off[keys[it]] != true }; if (on.isEmpty()) return ""
        val parts = ArrayList<String>(); var a = on[0]; var b = a
        for (i in on.drop(1)) { if (i == b + 1) b = i else { parts.add(span(a, b)); a = i; b = i } }
        parts.add(span(a, b)); return parts.joinToString(", ")
    }
    private fun span(a: Int, b: Int) = if (a == b) "${a + 1}" else "${a + 1}-${b + 1}"
}
