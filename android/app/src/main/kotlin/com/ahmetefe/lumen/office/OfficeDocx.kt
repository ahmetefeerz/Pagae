package com.ahmetefe.lumen.office

import org.w3c.dom.Element

/**
 * Word documents as a list of blocks: headings (from the style names: Heading 1-6, Title, Subtitle and their Turkish names),
 * paragraphs with bold / italic / underline / strike / raised / lowered runs and outside links, list items (bullets and
 * numbers from the numbering definitions, also when a style carries them), tables (cells hold blocks), pictures and page
 * breaks. The web app uses mammoth.js; the blocks are compared with mammoth's output in the tests.
 */
class OfficeDocx(val blocks: List<Block>) {
    class Run(val t: String, val b: Boolean = false, val i: Boolean = false, val u: Boolean = false, val s: Boolean = false, val sup: Boolean = false, val sub: Boolean = false, val link: String? = null)
    sealed class Block
    class Heading(val level: Int, val runs: List<Run>) : Block() { val text get() = runs.joinToString("") { it.t } }
    class Para(val runs: List<Run>, val align: String) : Block() { val text get() = runs.joinToString("") { it.t } }
    class Item(val level: Int, val ordered: Boolean, val label: String, val runs: List<Run>) : Block() { val text get() = runs.joinToString("") { it.t } }
    class Table(val rows: List<List<List<Block>>>) : Block()
    class Picture(val path: String, val w: Long, val h: Long) : Block()
    object PageBreak : Block()

    /** sections for search and Efai, as the web app cuts them: at level 1 and 2 headings, long ones every ~6000 characters */
    class Section(val title: String, val text: String)
    fun sections(): List<Section> {
        val secs = ArrayList<Pair<String, ArrayList<Block>>>(); var cur = "" to ArrayList<Block>()
        for (b in blocks) { if (b is Heading && b.level <= 2) { if (cur.second.isNotEmpty()) { secs.add(cur); cur = b.text.trim() to ArrayList() } else cur = b.text.trim() to cur.second }; cur.second.add(b) }
        if (cur.second.isNotEmpty()) secs.add(cur)
        val out = ArrayList<Section>()
        for ((title, list) in secs) { var part = StringBuilder(); for (b in list) { part.append(textOf(b)).append('\n'); if (part.length > 6000) { out.add(Section(title, part.toString().trim())); part = StringBuilder() } }; if (part.isNotBlank()) out.add(Section(title, part.toString().trim())) }
        if (out.isEmpty()) out.add(Section("", "")); return out
    }

    companion object {
        fun textOf(b: Block): String = when (b) { is Heading -> b.text; is Para -> b.text; is Item -> (if (b.label.isNotEmpty()) b.label + " " else "") + b.text
            is Table -> b.rows.joinToString("\n") { r -> r.joinToString("\t") { c -> c.joinToString(" ") { textOf(it) }.trim() } }; else -> "" }

        private class Style(val name: String, val basedOn: String?, val numId: String?, val ilvl: Int?)
        private class Lvl(val fmt: String, val text: String, val start: Int)

        fun read(z: OfficeZip): OfficeDocx {
            val docPath = "word/document.xml"; val doc = z.xml(docPath) ?: throw IllegalStateException("no document"); val rels = z.rels(docPath)
            // styles: id -> name, parent, numbering
            val styles = HashMap<String, Style>()
            z.xml("word/styles.xml")?.let { st -> for (s in st.all(NS.W, "style")) { val id = s.attrNS(NS.W, "styleId") ?: continue; val ppr = s.kid(NS.W, "pPr"); val np = ppr.kid(NS.W, "numPr")
                styles[id] = Style(s.kid(NS.W, "name").attrNS(NS.W, "val") ?: id, s.kid(NS.W, "basedOn").attrNS(NS.W, "val"), np.kid(NS.W, "numId").attrNS(NS.W, "val"), np.kid(NS.W, "ilvl").attrNS(NS.W, "val")?.toIntOrNull()) } }
            fun styleChain(id: String?): List<Style> { val out = ArrayList<Style>(); var cur = id; var n = 0; while (cur != null && n++ < 20) { val s = styles[cur] ?: break; out.add(s); cur = s.basedOn }; return out }
            fun headingLevel(id: String?): Int { val name = (styles[id ?: ""]?.name ?: id ?: "").lowercase()
                Regex("^(heading|başlık)\\s*([1-9])$").find(name)?.let { return minOf(6, it.groupValues[2].toInt()) }
                return when (name) { "title", "başlık" -> 1; "subtitle", "alt başlık" -> 2; else -> 0 } }
            // numbering: numId -> abstract levels
            val absLv = HashMap<String, HashMap<Int, Lvl>>(); val numAbs = HashMap<String, String>()
            z.xml("word/numbering.xml")?.let { nb ->
                for (a in nb.all(NS.W, "abstractNum")) { val m = HashMap<Int, Lvl>(); for (l in a.kids(NS.W, "lvl")) m[(l.attrNS(NS.W, "ilvl") ?: "0").toIntOrNull() ?: 0] = Lvl(l.kid(NS.W, "numFmt").attrNS(NS.W, "val") ?: "decimal", l.kid(NS.W, "lvlText").attrNS(NS.W, "val") ?: "%1.", (l.kid(NS.W, "start").attrNS(NS.W, "val") ?: "1").toIntOrNull() ?: 1); absLv[a.attrNS(NS.W, "abstractNumId") ?: ""] = m }
                for (n in nb.all(NS.W, "num")) numAbs[n.attrNS(NS.W, "numId") ?: ""] = n.kid(NS.W, "abstractNumId").attrNS(NS.W, "val") ?: "" }
            val counters = HashMap<String, IntArray>()
            fun fmt(n: Int, f: String): String = when (f) {
                "lowerLetter" -> ('a' + ((n - 1) % 26)).toString(); "upperLetter" -> ('A' + ((n - 1) % 26)).toString()
                "lowerRoman" -> roman(n).lowercase(); "upperRoman" -> roman(n); else -> n.toString() }
            fun label(numId: String, ilvl: Int): Pair<String, Boolean> {
                val lv = absLv[numAbs[numId]]; val l = lv?.get(ilvl) ?: return "•" to false
                if (l.fmt == "bullet" || l.fmt == "none") return (if (l.fmt == "none") "" else "•") to false
                val c = counters.getOrPut(numId) { IntArray(10) { -1 } }; for (k in 0 until 10) if (c[k] < 0) c[k] = (lv[k]?.start ?: 1) - 1
                c[ilvl]++; for (k in ilvl + 1 until 10) c[k] = (lv[k]?.start ?: 1) - 1
                var t = l.text; for (k in 0..ilvl) t = t.replace("%${k + 1}", fmt(c[k].coerceAtLeast(1), lv[k]?.fmt ?: "decimal")); return t to true
            }
            fun on(e: Element?): Boolean { if (e == null) return false; val v = e.attrNS(NS.W, "val") ?: return true; return v !in setOf("0", "false", "off", "none") }
            fun runsOf(p: Element, out: ArrayList<Run>, link: String?, pics: ArrayList<Block>, breaks: IntArray) {
                for (c in p.elements()) {
                    if (c.namespaceURI != NS.W) continue
                    when (c.localName) {
                        "r" -> { val rp = c.kid(NS.W, "rPr"); val va = rp.kid(NS.W, "vertAlign").attrNS(NS.W, "val")
                            val b = on(rp.kid(NS.W, "b")); val i = on(rp.kid(NS.W, "i")); val u = rp.kid(NS.W, "u")?.let { (it.attrNS(NS.W, "val") ?: "single") != "none" } ?: false; val s = on(rp.kid(NS.W, "strike")) || on(rp.kid(NS.W, "dstrike"))
                            for (x in c.elements()) when (x.localName) {
                                "t" -> if (x.namespaceURI == NS.W) out.add(Run(x.textContent, b, i, u, s, va == "superscript", va == "subscript", link))
                                "tab" -> out.add(Run("\t", b, i, u, s, link = link)); "noBreakHyphen" -> out.add(Run("‑")); "softHyphen" -> {}
                                "br", "cr" -> if (x.attrNS(NS.W, "type") == "page") breaks[0]++ else out.add(Run("\n"))
                                "drawing", "pict" -> for (bl in x.all(NS.A, "blip")) { val tgt = bl.attrNS(NS.R, "embed")?.let { rels[it]?.target } ?: continue
                                    val ext = x.all(NS.WP, "extent").firstOrNull(); pics.add(Picture(tgt, (ext.attr("cx") ?: "0").toLongOrNull() ?: 0, (ext.attr("cy") ?: "0").toLongOrNull() ?: 0)) }
                                "sym" -> x.attrNS(NS.W, "char")?.toIntOrNull(16)?.let { cp -> out.add(Run(String(Character.toChars(if (cp in 0xF000..0xF0FF) cp - 0xF000 else cp)), b, i, u, s, link = link)) }
                            } }
                        "hyperlink" -> { val r = c.attrNS(NS.R, "id")?.let { rels[it] }; val href = r?.takeIf { it.ext }?.target?.takeIf { Regex("^(https?:|mailto:)", RegexOption.IGNORE_CASE).containsMatchIn(it) }; runsOf(c, out, href ?: link, pics, breaks) }
                        "ins", "smartTag", "fldSimple", "customXml", "dir", "bdo" -> runsOf(c, out, link, pics, breaks)
                        "sdt" -> c.kid(NS.W, "sdtContent")?.let { runsOf(it, out, link, pics, breaks) }
                        // "del" (deleted text), "proofErr", bookmarks, comments: nothing to show
                    }
                }
            }
            /** merges neighbouring runs with the same look, so styling comes out as whole words and phrases */
            fun merge(rs: List<Run>): List<Run> { val out = ArrayList<Run>()
                for (r in rs) { val l = out.lastOrNull(); if (l != null && l.b == r.b && l.i == r.i && l.u == r.u && l.s == r.s && l.sup == r.sup && l.sub == r.sub && l.link == r.link) out[out.size - 1] = Run(l.t + r.t, l.b, l.i, l.u, l.s, l.sup, l.sub, l.link) else out.add(r) }
                return out }
            fun body(parent: Element, out: ArrayList<Block>, depth: Int) {
                for (c in parent.elements()) {
                    if (c.namespaceURI != NS.W) continue
                    when (c.localName) {
                        "p" -> {
                            val ppr = c.kid(NS.W, "pPr"); val sid = ppr.kid(NS.W, "pStyle").attrNS(NS.W, "val"); val np = ppr.kid(NS.W, "numPr")
                            val runs = ArrayList<Run>(); val pics = ArrayList<Block>(); val brk = IntArray(1); runsOf(c, runs, null, pics, brk)
                            if (ppr.kid(NS.W, "pageBreakBefore") != null && on(ppr.kid(NS.W, "pageBreakBefore"))) out.add(PageBreak)
                            out.addAll(pics); val rs = merge(runs); val text = rs.joinToString("") { it.t }
                            val h = headingLevel(sid)
                            var numId = np.kid(NS.W, "numId").attrNS(NS.W, "val"); var ilvl = np.kid(NS.W, "ilvl").attrNS(NS.W, "val")?.toIntOrNull()
                            if (numId == null) styleChain(sid).firstOrNull { it.numId != null }?.let { numId = it.numId; ilvl = ilvl ?: it.ilvl }
                            val listed = numId != null && numId != "0" && h == 0
                            if (text.isNotBlank() || listed) when {
                                h > 0 -> out.add(Heading(h, rs))
                                listed -> { val (lab, ordered) = label(numId!!, (ilvl ?: 0).coerceIn(0, 8)); if (text.isNotBlank()) out.add(Item(ilvl ?: 0, ordered, lab, rs)) }
                                else -> out.add(Para(rs, ppr.kid(NS.W, "jc").attrNS(NS.W, "val") ?: ""))
                            }
                            repeat(brk[0]) { out.add(PageBreak) }
                        }
                        "tbl" -> if (depth < 6) { val rows = ArrayList<List<List<Block>>>()
                            for (tr in c.kids(NS.W, "tr")) { val cells = ArrayList<List<Block>>(); for (tc in tr.elements().filter { it.localName == "tc" || it.localName == "sdt" }) { val cb = ArrayList<Block>(); body(if (tc.localName == "sdt") tc.kid(NS.W, "sdtContent") ?: tc else tc, cb, depth + 1); cells.add(cb) }; rows.add(cells) }
                            out.add(Table(rows)) }
                        "sdt" -> c.kid(NS.W, "sdtContent")?.let { body(it, out, depth) }
                        "customXml", "ins" -> body(c, out, depth)
                    }
                }
            }
            val out = ArrayList<Block>(); doc.documentElement.kid(NS.W, "body")?.let { body(it, out, 0) }
            return OfficeDocx(out)
        }
        private fun roman(n0: Int): String { var n = n0.coerceIn(1, 3999); val v = intArrayOf(1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1); val s = arrayOf("M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"); val sb = StringBuilder()
            for (k in v.indices) while (n >= v[k]) { sb.append(s[k]); n -= v[k] }; return sb.toString() }
    }
}
