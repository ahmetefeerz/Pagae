package com.ahmetefe.lumen.insight

import com.ahmetefe.lumen.efai.EfaiText
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * The concept map of a PDF, computed on the phone without AI (plain Kotlin, ported from web/js/conceptmap.js and checked
 * against it value by value in InsightCoreTest): the most telling words (frequency × rarity across pages, Turkish words cut
 * to their first five letters), linked when they share pages, laid out by a small force simulation on a 1080 × 1350 card.
 * The user's own edits (ideas added, renamed, moved, deleted, linked, unlinked) are kept apart and laid over the computed map.
 */
object ConceptCore {
    const val W = 1080.0; const val H = 1350.0
    class Cand(val k: String, val tf: Int, val df: Int, val pages: Set<Int>, val score: Double) { var label = "" }
    class Node(val c: Cand, var x: Double, var y: Double, val r: Double) { var vx = 0.0; var vy = 0.0 }
    class Edge(val a: Int, val b: Int, val w: Double, val manual: Boolean = false)
    class Map(val nodes: List<Node>, val edges: List<Edge>)

    private val XSTOP = ("aşağıdakilerden hangisi hangisidir kaçtır nedir nelerdir test soru sorusu cevap doğru geçer geçir kendi yoğun bulunur harcanmadan yapar yapılır yapan edilir edilen eder bulunan görülür görev sağlar sağlayan verir veren alır alan kullanılır kullanan denir denilir ifade ettiği ettiğinde diğerleri birçok herhangi başka büyük küçük farklı önemli temel genel özel yeni yine hala artık hep bunu şunu onun onlar hatta zaman kısım olması oluşur oluşan sahip olduğunda ise ile olarak olan olur oldu olduğu olması ancak ayrıca bunun bunlar şeklinde kadar sonra göre için gibi daha çok fazla diğer herhangi bazı yani veya ancak bile hem çünkü ise ile ama fakat ki bir iki üç dört beş her tüm ayrı arasında üzerinde içinde yoluyla sırasında tarafından there their which would could should about other these those into than then them also such very more most some only over after before between through while where when because being have been were what will can may one two three first second").split(" ").toSet()
    private val WORD = Regex("\\p{L}{4,}"); private val EN_END = Regex("(ing|ed|es|s)$")

    /** which pages are read: every page up to 300, otherwise evenly spaced ones */
    fun sampled(count: Int): List<Int> { val step = if (count > 300) Math.ceil(count / 300.0).toInt() else 1; return (0 until count step step).toList() }

    /** the computed map from the sampled pages' text (empty when there is too little) */
    fun build(pt: List<String>): Map {
        val all = pt.joinToString(" "); val tr = EfaiText.detectLang(all.take(8000)) == "tr"
        class Stat { val form = LinkedHashMap<String, Int>(); var tf = 0; val pages = LinkedHashSet<Int>() }
        val stat = LinkedHashMap<String, Stat>()
        pt.forEachIndexed { pi, t -> for (m in WORD.findAll(t.lowercase(Locale.ROOT))) { val w = m.value; if (w in XSTOP) continue; val f = EfaiText.fold(w); if (f in XSTOP) continue
            val k = if (tr) f.take(5) else EN_END.replace(f, ""); if (k.length < 4) continue
            val e = stat.getOrPut(k) { Stat() }; e.tf++; e.pages.add(pi); e.form[w] = (e.form[w] ?: 0) + 1 } }
        val np = pt.size
        val cand = stat.entries.filter { (_, e) -> e.tf >= 2 && e.pages.size <= maxOf(2.0, np * 0.8) }.map { (k, e) -> Cand(k, e.tf, e.pages.size, e.pages, e.tf * StrictMath.log(1 + np.toDouble() / e.pages.size)) }
            .sortedByDescending { it.score }.take(16)
        for (c in cand) { val best = stat[c.k]!!.form.entries.sortedByDescending { it.value }[0].key; c.label = best.substring(0, 1).uppercase(Locale.ROOT) + best.substring(1) }
        var edges = ArrayList<Edge>()
        for (i in cand.indices) for (j in i + 1 until cand.size) { var w = 0; for (p in cand[i].pages) if (p in cand[j].pages) w++; val j2 = w.toDouble() / (cand[i].pages.size + cand[j].pages.size - w)
            if (w >= 1 && j2 >= (if (np > 3) 0.25 else 0.4)) edges.add(Edge(i, j, j2)) }
        run { edges.sortByDescending { it.w }; val keep = HashSet<Edge>(); val deg = IntArray(cand.size)
            for (e in edges) if (deg[e.a] < 3 && deg[e.b] < 3) { keep.add(e); deg[e.a]++; deg[e.b]++ }; edges = ArrayList(edges.filter { it in keep }) }
        // force layout (the same numbers, in the same order, as the web)
        val nodes = cand.mapIndexed { i, c -> Node(c, W / 2 + StrictMath.cos(i * 2.4) * 260, 700 + StrictMath.sin(i * 2.4) * 300, 34 + minOf(40.0, c.score / cand[0].score * 40)) }
        repeat(320) {
            for (i in nodes.indices) for (j in i + 1 until nodes.size) { val a = nodes[i]; val b = nodes[j]; var dx = b.x - a.x; var dy = b.y - a.y; val d = hypot(dx, dy).let { if (it == 0.0) 1.0 else it }
                val min = a.r + b.r + 150; var f = if (d < min * 2.5) (min * min) / (d * d) * 5 else 0.0; if (Math.abs(dy) < 70) f *= 1.6; dx /= d; dy /= d; a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f }
            for (e in edges) { val a = nodes[e.a]; val b = nodes[e.b]; var dx = b.x - a.x; var dy = b.y - a.y; val d = hypot(dx, dy).let { if (it == 0.0) 1.0 else it }; val f = (d - 300) * 0.012 * (0.5 + e.w); dx /= d; dy /= d
                a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f }
            for (a in nodes) { a.vx += (W / 2 - a.x) * 0.004; a.vy += (760 - a.y) * 0.004; a.x += maxOf(-30.0, minOf(30.0, a.vx)); a.y += maxOf(-30.0, minOf(30.0, a.vy)); a.vx *= 0.6; a.vy *= 0.6
                val hw = maxOf(a.r, a.c.label.length * 15.0); a.x = maxOf(hw + 40, minOf(W - hw - 40, a.x)); a.y = maxOf(a.r + 250, minOf(H - a.r - 190, a.y)) }
        }
        return Map(nodes, edges)
    }
    fun hypot(x: Double, y: Double) = com.ahmetefe.lumen.JsMath.hypot(x, y)

    // ---- the user's edits ------------------------------------------------------------------------------------------------
    /** the edits of one book's map, stored as the web stores them ({add, links, unlink, del, ren, pos}) */
    class Edits(val add: MutableList<Added> = ArrayList(), val links: MutableList<Pair<String, String>> = ArrayList(), val unlink: MutableList<String> = ArrayList(),
                val del: MutableList<String> = ArrayList(), val ren: MutableMap<String, String> = LinkedHashMap(), val pos: MutableMap<String, DoubleArray> = LinkedHashMap()) {
        class Added(val id: String, val label: String, val x: Double, val y: Double)
        fun json(): JSONObject = JSONObject().put("add", JSONArray().apply { for (m in add) put(JSONObject().put("id", m.id).put("label", m.label).put("x", m.x).put("y", m.y)) })
            .put("links", JSONArray().apply { for ((a, b) in links) put(JSONArray().put(a).put(b)) }).put("unlink", JSONArray(unlink)).put("del", JSONArray(del))
            .put("ren", JSONObject().apply { for ((k, v) in ren) put(k, v) }).put("pos", JSONObject().apply { for ((k, v) in pos) put(k, JSONArray().put(v[0]).put(v[1])) })
        val empty get() = add.isEmpty() && links.isEmpty() && unlink.isEmpty() && del.isEmpty() && ren.isEmpty() && pos.isEmpty()
        companion object {
            /** read leniently: anything malformed is left out */
            fun parse(o: JSONObject?): Edits { val e = Edits(); if (o == null) return e
                o.optJSONArray("add")?.let { a -> for (i in 0 until a.length()) { val m = a.optJSONObject(i) ?: continue; val id = m.optString("id"); val l = m.optString("label")
                    if (id.isNotEmpty() && l.isNotEmpty()) e.add.add(Added(id, l.take(28), m.optDouble("x", 540.0).let { if (it.isNaN()) 540.0 else it }, m.optDouble("y", 760.0).let { if (it.isNaN()) 760.0 else it })) } }
                o.optJSONArray("links")?.let { a -> for (i in 0 until a.length()) { val p = a.optJSONArray(i) ?: continue; if (p.length() == 2) e.links.add(p.optString(0) to p.optString(1)) } }
                o.optJSONArray("unlink")?.let { a -> for (i in 0 until a.length()) a.optString(i).takeIf { it.isNotEmpty() }?.let(e.unlink::add) }
                o.optJSONArray("del")?.let { a -> for (i in 0 until a.length()) a.optString(i).takeIf { it.isNotEmpty() }?.let(e.del::add) }
                o.optJSONObject("ren")?.let { r -> for (k in r.keys()) r.optString(k).takeIf { it.isNotEmpty() }?.let { e.ren[k] = it.take(28) } }
                o.optJSONObject("pos")?.let { r -> for (k in r.keys()) { val p = r.optJSONArray(k) ?: continue; val x = p.optDouble(0); val y = p.optDouble(1); if (!x.isNaN() && !y.isNaN()) e.pos[k] = doubleArrayOf(x, y) } }
                return e }
        }
    }
    class Shown(val id: String, val label: String, var x: Double, var y: Double, val r: Double, val manual: Boolean)
    fun ekey(a: String, b: String) = if (a < b) "$a|$b" else "$b|$a"
    /** the map as shown: computed ideas minus deletions, with renames and moves, plus added ideas; computed links minus the unlinked ones, plus the user's links */
    fun assemble(base: Map, ov: Edits): Pair<List<Shown>, List<Edge>> {
        val nodes = ArrayList<Shown>()
        for (n in base.nodes) { val id = "k:" + n.c.k; if (id in ov.del) continue; val p = ov.pos[id]; nodes.add(Shown(id, ov.ren[id] ?: n.c.label, p?.get(0) ?: n.x, p?.get(1) ?: n.y, n.r, false)) }
        for (m in ov.add) { if (m.id in ov.del) continue; val p = ov.pos[m.id]; nodes.add(Shown(m.id, ov.ren[m.id] ?: m.label, p?.get(0) ?: m.x, p?.get(1) ?: m.y, 46.0, true)) }
        val idx = HashMap<String, Int>(); nodes.forEachIndexed { i, n -> idx[n.id] = i }; val edges = ArrayList<Edge>(); val seen = HashSet<String>()
        for (e in base.edges) { val a = "k:" + base.nodes[e.a].c.k; val b = "k:" + base.nodes[e.b].c.k; if (a !in idx || b !in idx || ekey(a, b) in ov.unlink) continue; seen.add(ekey(a, b)); edges.add(Edge(idx[a]!!, idx[b]!!, e.w)) }
        for ((a, b) in ov.links) { if (a !in idx || b !in idx || ekey(a, b) in seen) continue; seen.add(ekey(a, b)); edges.add(Edge(idx[a]!!, idx[b]!!, 0.6, true)) }
        return nodes to edges
    }
    /** link or unlink two shown ideas, as the web's "Link to…" does */
    fun toggleLink(ov: Edits, shown: List<Shown>, edges: List<Edge>, a: String, b: String) {
        val k = ekey(a, b); val i = ov.links.indexOfFirst { ekey(it.first, it.second) == k }; val has = edges.any { ekey(shown[it.a].id, shown[it.b].id) == k }
        if (has) { if (i >= 0) ov.links.removeAt(i) else ov.unlink.add(k) } else { ov.unlink.removeAll { it == k }; ov.links.add(a to b) }
    }
    /** delete a shown idea (an added one disappears entirely) */
    fun delete(ov: Edits, s: Shown) { ov.del.add(s.id); if (s.manual) { ov.add.removeAll { it.id == s.id }; ov.del.removeAll { it == s.id } }; ov.links.removeAll { it.first == s.id || it.second == s.id } }
}
