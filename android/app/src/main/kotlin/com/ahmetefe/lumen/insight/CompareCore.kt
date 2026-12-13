package com.ahmetefe.lumen.insight

import com.ahmetefe.lumen.efai.EfaiText
import java.util.Locale

/**
 * Comparing two PDFs sentence by sentence (plain Kotlin, ported from web/js/compare.js and checked against it in
 * InsightCoreTest): each page's text is cut into sentences, each sentence gets a key (lower case, letters and digits only),
 * and the longest common run of keys decides what is only in A, only in B, and shared.
 */
object CompareCore {
    data class Sentence(val t: String, val k: String, val p: Int)
    class Result(val onlyA: List<Sentence>, val onlyB: List<Sentence>, val same: Int) {
        /** how much of the two books is shared, in whole percent (as the web shows it) */
        val similarity: Int get() { val tot = same + onlyA.size + onlyB.size; return Math.round(same * 100.0 / maxOf(1, tot)).toInt() }
    }
    const val MAX_SENTENCES = 2600
    private val WS_RUN = Regex("${EfaiText.WS}+")
    private val CUT = Regex("(?<=[.!?…])${EfaiText.WS}+(?=[\\p{Lu}\\d\"“(])")
    private val NOT_WORD = Regex("[^\\p{L}\\p{N}]+"); private val THREE = Regex("\\p{L}{3}")

    fun sentences(pages: List<String?>): List<Sentence> {
        val out = ArrayList<Sentence>()
        pages.forEachIndexed { p, t -> for (s in CUT.split(WS_RUN.replace(t ?: "", " "))) { val x = jsTrim(s)
            if (x.length >= 12 && THREE.containsMatchIn(x)) out.add(Sentence(x, jsTrim(NOT_WORD.replace(x.lowercase(Locale.ROOT), " ")), p)) } }
        return out
    }
    /** the longest common subsequence of sentence keys (exact match), walked back into the three groups */
    fun diff(a: List<Sentence>, b: List<Sentence>): Result {
        val n = a.size; val m = b.size; val w = m + 1; val dp = IntArray((n + 1) * w)
        for (i in n - 1 downTo 0) for (j in m - 1 downTo 0) dp[i * w + j] = if (a[i].k == b[j].k) (dp[(i + 1) * w + j + 1] + 1) and 0xFFFF else maxOf(dp[(i + 1) * w + j], dp[i * w + j + 1])
        val onlyA = ArrayList<Sentence>(); val onlyB = ArrayList<Sentence>(); var i = 0; var j = 0; var same = 0
        while (i < n && j < m) { if (a[i].k == b[j].k) { same++; i++; j++ } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) onlyA.add(a[i++]) else onlyB.add(b[j++]) }
        while (i < n) onlyA.add(a[i++]); while (j < m) onlyB.add(b[j++]); return Result(onlyA, onlyB, same)
    }
    /** both books cut to the first MAX_SENTENCES sentences (true when that happened) */
    fun cap(a: List<Sentence>, b: List<Sentence>): Triple<List<Sentence>, List<Sentence>, Boolean> =
        if (a.size > MAX_SENTENCES || b.size > MAX_SENTENCES) Triple(a.take(MAX_SENTENCES), b.take(MAX_SENTENCES), true) else Triple(a, b, false)
    /** the text the web's "Share summary" makes */
    fun summary(r: Result, ta: String, tb: String): String { fun f(l: List<Sentence>) = l.take(40).joinToString("\n") { "- p.${it.p + 1}: ${it.t}" }
        return "Pagae - $ta vs $tb\n${r.similarity}% same\n\n+ NEW IN B (${r.onlyB.size})\n${f(r.onlyB)}\n\n- ONLY IN A (${r.onlyA.size})\n${f(r.onlyA)}" }
    private val EDGE = Regex("^${EfaiText.WS}+|${EfaiText.WS}+$")
    internal fun jsTrim(s: String) = EDGE.replace(s, "")
}
