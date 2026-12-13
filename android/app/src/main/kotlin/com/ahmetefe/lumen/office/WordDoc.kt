package com.ahmetefe.lumen.office

import org.w3c.dom.Document
import org.w3c.dom.Element
import org.w3c.dom.Node
import java.io.File

/**
 * A Word file opened for editing in the file's own XML (word/document.xml): the paragraphs, their runs (text with bold, italic,
 * underline, strike, colour, highlight, size, font), alignment, style and list, and the tables as grids of paragraphs. Edits
 * change those paragraphs in the DOM; everything else - pictures, headers, footers, settings, the paragraphs you did not touch -
 * is written back unchanged, parts you did not touch byte for byte (see [writeZip]).
 *
 * A paragraph that holds something this editor does not model - a picture, a link, a field, a note, a tracked change, a page
 * break, a formula - is **locked**: it is listed and shown, with its [Para.lockReason], and no edit changes it (so nothing in it
 * can be lost). Bookmarks are kept. Unmodelled run properties (character styles, small caps, raised/lowered text...) travel with the
 * run, and properties are written in the order the schema asks, so Word opens the result without complaint.
 * Paragraphs are addressed by their position in [paragraphs], which counts body paragraphs and table-cell paragraphs in order.
 */
class WordDoc private constructor(private val src: File) {
    /** a stretch of text with one look; [size] in points, [color] as RRGGBB, [mark] a highlight name (yellow, green...) */
    class Run(val text: String, val b: Boolean = false, val i: Boolean = false, val u: Boolean = false, val s: Boolean = false,
              val color: String? = null, val mark: String? = null, val size: Double? = null, val font: String? = null, internal val keep: List<Element> = emptyList()) {
        fun copy(text: String = this.text, b: Boolean = this.b, i: Boolean = this.i, u: Boolean = this.u, s: Boolean = this.s, color: String? = this.color, mark: String? = this.mark, size: Double? = this.size, font: String? = this.font) =
            Run(text, b, i, u, s, color, mark, size, font, keep)
        /** the same look (text aside) */
        fun sameLook(o: Run) = b == o.b && i == o.i && u == o.u && s == o.s && color == o.color && mark == o.mark && size == o.size && font == o.font && keep === o.keep
    }
    /** a paragraph's list: numbered or bulleted, its level (0-8) and the numbering definition it belongs to */
    class ListRef(val ordered: Boolean, val level: Int, val numId: Int)
    class Para(val index: Int, val runs: List<Run>, val align: String, val style: String, val list: ListRef?, val indent: Int, val locked: Boolean, val lockReason: String, val inTable: Boolean) {
        val text get() = runs.joinToString("") { it.text }
    }
    sealed class Block
    class PBlock(val p: Int) : Block()
    class Table(val rows: List<List<List<Int>>>) : Block()
    class Other(val kind: String) : Block()

    private val docs = LinkedHashMap<String, Document>(); private val mod = LinkedHashSet<String>()
    private val ps = ArrayList<Element>(); private val inTbl = ArrayList<Boolean>(); private var blockList: List<Block> = emptyList()
    private lateinit var body: Element
    private var base = ByteArray(0); private var bulletNum = -1
    /** true once anything differs from the file as it was opened */
    var changed = false; private set

    companion object {
        const val W = NS.W
        private const val DOC = "word/document.xml"; private const val STYLES = "word/styles.xml"; private const val NUMBERING = "word/numbering.xml"; private const val CT = "[Content_Types].xml"; private const val DOC_RELS = "word/_rels/document.xml.rels"
        private val PPR = listOf("pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl", "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens", "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange")
        private val RPR = listOf("rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike", "dstrike", "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid", "vanish", "webHidden", "color", "spacing", "w", "kern", "position", "sz", "szCs", "highlight", "u", "effect", "bdr", "shd", "fitText", "vertAlign", "rtl", "cs", "em", "lang", "eastAsianLayout", "specVanish", "oMath")
        private val MODELLED = setOf("b", "bCs", "i", "iCs", "strike", "dstrike", "color", "sz", "szCs", "highlight", "u")
        private val IGNORED_RUN = setOf("lastRenderedPageBreak", "rPr")
        const val MAX_PARAGRAPHS = 20000
        /** how a paragraph's style is named here: normal, title, h1-h3, or the file's own style id */
        val STYLES_BASIC = listOf("normal", "title", "h1", "h2", "h3")

        fun open(file: File): WordDoc = WordDoc(file).also { w -> OfficeZip(file).use { z ->
            val d = z.xml(DOC) ?: throw IllegalStateException("no document"); w.docs[DOC] = d
            w.body = d.documentElement.kid(W, "body") ?: throw IllegalStateException("no body"); w.scan(); w.base = d.toBytes() } }
        private fun on(e: Element?): Boolean { if (e == null) return false; val v = e.attrNS(W, "val") ?: return true; return v !in setOf("0", "false", "off", "none") }
        private fun headingKey(name: String): String? { val n = name.lowercase().trim()
            Regex("^(heading|başlık)\\s*([1-3])$").find(n)?.let { return "h" + it.groupValues[2] }
            return when (n) { "title", "başlık", "konu başlığı" -> "title"; "normal", "" -> "normal"; else -> null } }
    }

    // ---- reading
    private fun part(name: String): Document? = docs[name] ?: OfficeZip(src).use { z -> z.xml(name) }?.also { docs[name] = it }
    private fun scan() {
        ps.clear(); inTbl.clear(); val bl = ArrayList<Block>()
        fun cell(tc: Element, out: ArrayList<Int>) { for (c in tc.elements()) { if (c.namespaceURI != W) continue
            when (c.localName) { "p" -> { out.add(ps.size); ps.add(c); inTbl.add(true) }; "tbl" -> for (tr in c.kids(W, "tr")) for (tc2 in tr.kids(W, "tc")) cell(tc2, out) } } }
        for (c in body.elements()) { if (c.namespaceURI != W) continue
            when (c.localName) {
                "p" -> { if (ps.size < MAX_PARAGRAPHS) { bl.add(PBlock(ps.size)); ps.add(c); inTbl.add(false) } }
                "tbl" -> { val rows = ArrayList<List<List<Int>>>(); for (tr in c.kids(W, "tr")) { val cells = ArrayList<List<Int>>(); for (tc in tr.kids(W, "tc")) { val l = ArrayList<Int>(); cell(tc, l); cells.add(l) }; rows.add(cells) }; bl.add(Table(rows)) }
                "sectPr" -> {}
                else -> bl.add(Other(c.localName)) } }
        blockList = bl
    }
    /** the document in order: paragraphs, tables (as grids of paragraph numbers) and anything else (shown as a note) */
    fun blocks(): List<Block> = blockList
    val count get() = ps.size

    private fun styleNames(): Map<String, String> { val m = HashMap<String, String>(); part(STYLES)?.let { st -> for (s in st.all(W, "style")) m[s.attrNS(W, "styleId") ?: continue] = s.kid(W, "name").attrNS(W, "val") ?: "" }; return m }
    private var names: Map<String, String>? = null
    private fun styleKey(id: String): String { if (id.isEmpty()) return "normal"; val n = names ?: styleNames().also { names = it }; return headingKey(n[id] ?: id) ?: id }
    private fun orderedNum(numId: Int, lvl: Int): Boolean {
        val nb = part(NUMBERING) ?: return false; val num = nb.all(W, "num").firstOrNull { it.attrNS(W, "numId") == numId.toString() } ?: return false
        val abs = nb.all(W, "abstractNum").firstOrNull { it.attrNS(W, "abstractNumId") == num.kid(W, "abstractNumId").attrNS(W, "val") } ?: return false
        val l = abs.kids(W, "lvl").firstOrNull { (it.attrNS(W, "ilvl") ?: "0").toIntOrNull() == lvl } ?: return false
        return (l.kid(W, "numFmt").attrNS(W, "val") ?: "decimal") !in setOf("bullet", "none")
    }

    private class Lock(val reason: String)
    private fun runOf(r: Element, sink: StringBuilder, lock: Array<String?>): Run {
        val rp = r.kid(W, "rPr"); val font = rp.kid(W, "rFonts").let { it.attrNS(W, "ascii") ?: it.attrNS(W, "hAnsi") }
        sink.setLength(0)
        for (x in r.elements()) { if (x.namespaceURI != W || x.localName in IGNORED_RUN) continue
            when (x.localName) {
                "t" -> sink.append(x.textContent); "tab" -> sink.append('\t')
                "br", "cr" -> if ((x.attrNS(W, "type") ?: "textWrapping") == "textWrapping") sink.append('\n') else lock[0] = lock[0] ?: "break"
                "drawing", "pict", "object" -> lock[0] = lock[0] ?: "image"
                "fldChar", "instrText", "fldSimple" -> lock[0] = lock[0] ?: "field"
                "footnoteReference", "endnoteReference", "commentReference", "annotationRef", "footnoteRef", "endnoteRef" -> lock[0] = lock[0] ?: "note"
                else -> lock[0] = lock[0] ?: "other" } }
        val col = rp.kid(W, "color").attrNS(W, "val")?.takeIf { it.isNotEmpty() && !it.equals("auto", true) }
        val sz = rp.kid(W, "sz").attrNS(W, "val")?.toDoubleOrNull()?.let { it / 2 }
        val keep = rp.elements().filter { it.namespaceURI != W || it.localName !in MODELLED }
        return Run(sink.toString(), on(rp.kid(W, "b")), on(rp.kid(W, "i")), rp.kid(W, "u")?.let { (it.attrNS(W, "val") ?: "single") != "none" } ?: false, on(rp.kid(W, "strike")) || on(rp.kid(W, "dstrike")), col, rp.kid(W, "highlight").attrNS(W, "val")?.takeIf { it != "none" }, sz, font, keep)
    }
    private fun describe(i: Int): Para {
        val p = ps[i]; val ppr = p.kid(W, "pPr"); val lock = arrayOfNulls<String>(1); val runs = ArrayList<Run>(); val sb = StringBuilder()
        for (c in p.elements()) { if (c.namespaceURI != W) { lock[0] = lock[0] ?: "other"; continue }
            when (c.localName) {
                "pPr", "bookmarkStart", "bookmarkEnd", "proofErr", "permStart", "permEnd" -> {}
                "r" -> { val before = lock[0]; val r = runOf(c, sb, lock); if (r.text.isNotEmpty() || lock[0] == before) runs.add(r) }
                "hyperlink" -> lock[0] = lock[0] ?: "link"
                "fldSimple" -> lock[0] = lock[0] ?: "field"
                "ins", "del", "moveFrom", "moveTo" -> lock[0] = lock[0] ?: "revision"
                "oMath", "oMathPara" -> lock[0] = lock[0] ?: "math"
                else -> lock[0] = lock[0] ?: "other" } }
        if (ppr.kid(W, "sectPr") != null) lock[0] = lock[0] ?: "section"
        if (ppr.kid(W, "pPrChange") != null || ppr.kid(W, "rPr").let { it.kid(W, "ins") != null || it.kid(W, "del") != null }) lock[0] = lock[0] ?: "revision"
        val sid = ppr.kid(W, "pStyle").attrNS(W, "val") ?: ""
        val np = ppr.kid(W, "numPr"); val numId = np.kid(W, "numId").attrNS(W, "val")?.toIntOrNull(); val lvl = (np.kid(W, "ilvl").attrNS(W, "val")?.toIntOrNull() ?: 0).coerceIn(0, 8)
        val list = if (numId != null && numId != 0) ListRef(orderedNum(numId, lvl), lvl, numId) else null
        val merged = ArrayList<Run>(); for (r in runs) { val l = merged.lastOrNull(); if (l != null && l.sameLook(r)) merged[merged.size - 1] = l.copy(text = l.text + r.text) else merged.add(r) }
        return Para(i, merged, ppr.kid(W, "jc").attrNS(W, "val") ?: "", styleKey(sid), list, (ppr.kid(W, "ind").let { it.attrNS(W, "left") ?: it.attrNS(W, "start") })?.toIntOrNull() ?: 0, lock[0] != null, lock[0] ?: "", inTbl[i])
    }
    /** every paragraph in order (body paragraphs and those in table cells) */
    fun paragraphs(): List<Para> = List(ps.size) { describe(it) }
    fun paragraph(i: Int): Para = describe(i)

    // ---- writing
    private fun touch(name: String) { mod.add(name); changed = true }
    private fun rprOf(r: Run): Element? {
        val d = docs[DOC]!!; val rp = d.make(W, "rPr", "w"); fun el(n: String) = d.make(W, n, "w").also { insertOrdered(rp, it, RPR) }
        val fonts = r.keep.firstOrNull { it.localName == "rFonts" }?.let { d.importNode(it, true) as Element }
        if (fonts != null) { if (r.font != null && r.font != (fonts.attrNS(W, "ascii") ?: fonts.attrNS(W, "hAnsi"))) { for (a in listOf("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme")) fonts.removeAttributeNS(W, a); for (a in listOf("ascii", "hAnsi", "cs")) fonts.setAttributeNS(W, fonts.prefix?.let { "$it:$a" } ?: a, r.font) }; insertOrdered(rp, fonts, RPR) }
        else if (r.font != null) { val f = el("rFonts"); for (a in listOf("ascii", "hAnsi", "cs")) f.setAttributeNS(W, "w:$a", r.font) }
        if (r.b) { el("b"); el("bCs") }; if (r.i) { el("i"); el("iCs") }; if (r.s) el("strike")
        r.color?.let { el("color").setAttributeNS(W, "w:val", it.removePrefix("#").uppercase()) }
        r.size?.let { val v = Math.round(it * 2).toInt().coerceIn(2, 3276).toString(); el("sz").setAttributeNS(W, "w:val", v); el("szCs").setAttributeNS(W, "w:val", v) }
        r.mark?.let { el("highlight").setAttributeNS(W, "w:val", it) }
        if (r.u) el("u").setAttributeNS(W, "w:val", "single")
        for (k in r.keep) if (k.localName != "rFonts") insertOrdered(rp, d.importNode(k, true) as Element, RPR)
        return if (rp.hasChildNodes()) rp else null
    }
    private fun runEls(r: Run): List<Element> {
        val d = docs[DOC]!!; val out = ArrayList<Element>(); val rp = rprOf(r); val parts = Regex("\t|\n|[^\t\n]+").findAll(r.text).map { it.value }.toList()
        // one w:r per run, the pieces inside it in order
        val el = d.make(W, "r", "w"); if (rp != null) el.appendChild(rp)
        for (s in parts) when (s) { "\t" -> el.appendChild(d.make(W, "tab", "w")); "\n" -> el.appendChild(d.make(W, "br", "w"))
            else -> el.appendChild(d.make(W, "t", "w").also { it.textContent = s; it.setAttributeNS(XML_SPACE_NS, "xml:space", "preserve") }) }
        if (el.hasChildNodes() && (parts.isNotEmpty())) out.add(el); return out
    }
    private fun ppr(p: Element): Element { p.kid(W, "pPr")?.let { return it }; val e = docs[DOC]!!.make(W, "pPr", "w"); p.insertBefore(e, p.firstChild); return e }
    private fun setPpr(p: Element, name: String, attrs: Map<String, String>?) {
        val pp = ppr(p); pp.removeKids(W, name); if (attrs == null) return
        val e = docs[DOC]!!.make(W, name, "w"); for ((k, v) in attrs) e.setAttributeNS(W, "w:$k", v); insertOrdered(pp, e, PPR)
    }
    private fun requireFree(i: Int) { if (describe(i).locked) throw IllegalStateException("locked") }

    /**
     * Changes paragraph [p]. Only what is given changes: [runs] replaces the text and looks (alignment, style and list stay),
     * [align] is left/center/right/both ("" clears it), [style] a key of [STYLES_BASIC] or a style id of the file ("normal" or ""
     * clears it), [list] puts the paragraph in a list, [noList] takes it out, [indent] is the left indent in twentieths of a point.
     * Throws [IllegalStateException] ("locked") for a locked paragraph.
     */
    fun set(p: Int, runs: List<Run>? = null, align: String? = null, style: String? = null, list: ListRef? = null, noList: Boolean = false, indent: Int? = null) {
        requireFree(p); val el = ps[p]; val d = docs[DOC]!!
        if (runs != null) {
            val keepStart = el.elements().filter { it.namespaceURI == W && it.localName in setOf("bookmarkStart", "permStart") }; val keepEnd = el.elements().filter { it.namespaceURI == W && it.localName in setOf("bookmarkEnd", "permEnd") }
            for (c in el.elements()) if (!(c.namespaceURI == W && c.localName == "pPr")) el.removeChild(c)
            for (b in keepStart) el.appendChild(b); for (r in runs) for (e in runEls(r)) el.appendChild(e); for (b in keepEnd) el.appendChild(b)
        }
        if (align != null) setPpr(el, "jc", if (align.isEmpty()) null else mapOf("val" to align))
        if (style != null) setPpr(el, "pStyle", if (style.isEmpty() || style == "normal") null else mapOf("val" to styleId(style)))
        if (noList) { ppr(el).removeKids(W, "numPr") }
        if (list != null) { val pp = ppr(el); pp.removeKids(W, "numPr"); val np = d.make(W, "numPr", "w"); np.appendChild(d.make(W, "ilvl", "w").also { it.setAttributeNS(W, "w:val", list.level.coerceIn(0, 8).toString()) }); np.appendChild(d.make(W, "numId", "w").also { it.setAttributeNS(W, "w:val", list.numId.toString()) }); insertOrdered(pp, np, PPR) }
        if (indent != null) { val pp = ppr(el); pp.removeKids(W, "ind")
            if (indent > 0) { val e = d.make(W, "ind", "w"); e.setAttributeNS(W, "w:left", indent.toString()); insertOrdered(pp, e, PPR) } }
        if (ppr(el).let { !it.hasChildNodes() }) el.removeChild(ppr(el)); touch(DOC)
    }

    /** a new empty paragraph after [p] with [p]'s alignment, style and list (as pressing Enter makes one); returns its number */
    fun insertAfter(p: Int, runs: List<Run> = emptyList()): Int {
        val src = ps[p]; val d = docs[DOC]!!; val n = d.make(W, "p", "w")
        src.kid(W, "pPr")?.let { old -> val c = old.cloneNode(true) as Element; c.removeKids(W, "sectPr"); c.removeKids(W, "pPrChange"); c.kid(W, "rPr")?.let { c.removeChild(it) }; if (c.hasChildNodes()) n.appendChild(c) }
        src.parentNode.insertBefore(n, src.nextSibling); scan(); val at = ps.indexOf(n); if (runs.isNotEmpty()) set(at, runs = runs); touch(DOC); return at
    }
    /** removes paragraph [p] (the last paragraph of a cell or of the document is emptied instead); false when it is locked */
    fun remove(p: Int): Boolean {
        if (describe(p).locked) return false; val el = ps[p]
        val siblings = el.parentNode.childNodes; var others = 0; for (k in 0 until siblings.length) { val c = siblings.item(k); if (c !== el && c is Element && c.namespaceURI == W && c.localName == "p") others++ }
        val inCell = inTbl[p]; if ((inCell && others == 0) || ps.size == 1) { set(p, runs = emptyList()); return true }
        el.parentNode.removeChild(el); scan(); touch(DOC); return true
    }
    /** paragraph [p] joined to the one before it (Backspace at its start); returns where the join is in the text, or -1 when they cannot join */
    fun mergeUp(p: Int): Int {
        if (p <= 0 || p >= ps.size || ps[p].parentNode !== ps[p - 1].parentNode) return -1
        val a = describe(p - 1); val b = describe(p); if (a.locked || b.locked) return -1
        val moved = ps[p].elements().filter { it.namespaceURI == W && it.localName in setOf("bookmarkStart", "bookmarkEnd") }
        for (m in moved) { ps[p].removeChild(m); ps[p - 1].appendChild(m) }
        val offset = a.text.length; set(p - 1, runs = a.runs + b.runs); ps[p].parentNode.removeChild(ps[p]); scan(); touch(DOC); return offset
    }
    /** paragraph [p] cut in two at character [at] (Enter in the middle of text); returns the number of the second one */
    fun split(p: Int, at: Int): Int {
        requireFree(p); val para = describe(p); val first = ArrayList<Run>(); val second = ArrayList<Run>(); var pos = 0
        for (r in para.runs) { val e = pos + r.text.length; when { e <= at -> first.add(r); pos >= at -> second.add(r)
            else -> { first.add(r.copy(text = r.text.substring(0, at - pos))); second.add(r.copy(text = r.text.substring(at - pos))) } }; pos = e }
        val n = insertAfter(p); set(p, runs = first); set(n, runs = second); return n
    }

    // ---- styles and lists the file may not have yet
    /** the style id for a key of [STYLES_BASIC] (found by name in the file's styles, or added); other ids are used as they are */
    private fun styleId(key: String): String {
        if (key !in STYLES_BASIC) return key; names = null
        val st = part(STYLES) ?: newPart(STYLES, "<w:styles xmlns:w=\"$W\"/>", "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles", "styles.xml")
        for (s in st.all(W, "style")) { val id = s.attrNS(W, "styleId") ?: continue; if (s.attrNS(W, "type") == "paragraph" && headingKey(s.kid(W, "name").attrNS(W, "val") ?: id) == key) return id }
        val (id, name, size, lvl) = when (key) { "title" -> Quad("Title", "Title", 52, -1); "h1" -> Quad("Heading1", "heading 1", 32, 0); "h2" -> Quad("Heading2", "heading 2", 26, 1); "h3" -> Quad("Heading3", "heading 3", 24, 2); else -> Quad("Normal", "Normal", 0, -1) }
        val xml = "<w:style xmlns:w=\"$W\" w:type=\"paragraph\" w:styleId=\"$id\"><w:name w:val=\"$name\"/>" + (if (key != "normal") "<w:basedOn w:val=\"Normal\"/><w:next w:val=\"Normal\"/><w:qFormat/><w:pPr>" + (if (lvl >= 0) "<w:keepNext/><w:keepLines/>" else "") + "<w:spacing w:before=\"${if (key == "title") 0 else 240}\" w:after=\"120\"/>" + (if (lvl >= 0) "<w:outlineLvl w:val=\"$lvl\"/>" else "") + "</w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val=\"$size\"/><w:szCs w:val=\"$size\"/></w:rPr>" else "") + "</w:style>"
        st.documentElement.appendChild(st.importNode(OfficeZip.parse(xml.toByteArray())!!.documentElement, true)); touch(STYLES); names = null; return id
    }
    private data class Quad(val a: String, val b: String, val c: Int, val d: Int)
    private fun newPart(name: String, xml: String, contentType: String, relType: String, target: String): Document {
        val d = OfficeZip.parse(xml.toByteArray())!!; docs[name] = d; touch(name)
        val ct = part(CT); if (ct != null) { val o = ct.createElementNS(CT_NS, "Override"); o.setAttribute("PartName", "/$name"); o.setAttribute("ContentType", contentType); ct.documentElement.appendChild(o); touch(CT) }
        val rl = part(DOC_RELS); if (rl != null) { val ids = rl.getElementsByTagName("Relationship"); val used = HashSet<String>(); for (k in 0 until ids.length) used.add((ids.item(k) as Element).getAttribute("Id"))
            var n = 1; while ("rIdPg$n" in used) n++; val r = rl.createElementNS(NS.REL, "Relationship"); r.setAttribute("Id", "rIdPg$n"); r.setAttribute("Type", relType); r.setAttribute("Target", target); rl.documentElement.appendChild(r); touch(DOC_RELS) }
        return d
    }
    /**
     * A list definition for the paragraphs to join: bulleted, or numbered from 1. Returns the reference to give [set]. The numbering
     * part is made when the file has none (with its content type and relationship); the file's own definitions are never changed.
     */
    fun listRef(ordered: Boolean, level: Int = 0): ListRef {
        if (!ordered && bulletNum > 0) return ListRef(false, level, bulletNum)
        val nb = part(NUMBERING) ?: newPart(NUMBERING, "<w:numbering xmlns:w=\"$W\"/>", "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering", "numbering.xml")
        val root = nb.documentElement; val absId = (nb.all(W, "abstractNum").maxOfOrNull { (it.attrNS(W, "abstractNumId") ?: "0").toIntOrNull() ?: 0 } ?: -1) + 1
        val numId = (nb.all(W, "num").maxOfOrNull { (it.attrNS(W, "numId") ?: "0").toIntOrNull() ?: 0 } ?: 0) + 1
        val fmts = listOf("decimal", "lowerLetter", "lowerRoman")
        val lv = StringBuilder(); for (k in 0 until 9) lv.append("<w:lvl w:ilvl=\"$k\"><w:start w:val=\"1\"/><w:numFmt w:val=\"${if (ordered) fmts[k % 3] else "bullet"}\"/><w:lvlText w:val=\"${if (ordered) "%${k + 1}." else if (k % 2 == 0) "•" else "◦"}\"/><w:lvlJc w:val=\"left\"/><w:pPr><w:ind w:left=\"${720 * (k + 1)}\" w:hanging=\"360\"/></w:pPr></w:lvl>")
        val abs = OfficeZip.parse("<w:abstractNum xmlns:w=\"$W\" w:abstractNumId=\"$absId\"><w:multiLevelType w:val=\"hybridMultilevel\"/>$lv</w:abstractNum>".toByteArray())!!.documentElement
        val num = OfficeZip.parse("<w:num xmlns:w=\"$W\" w:numId=\"$numId\"><w:abstractNumId w:val=\"$absId\"/></w:num>".toByteArray())!!.documentElement
        val firstNum = root.kids(W, "num").firstOrNull(); val a = nb.importNode(abs, true); if (firstNum != null) root.insertBefore(a, firstNum) else root.appendChild(a)
        val n = nb.importNode(num, true); val tail = root.kid(W, "numIdMacAtCleanup"); if (tail != null) root.insertBefore(n, tail) else root.appendChild(n)
        touch(NUMBERING); if (!ordered) bulletNum = numId; return ListRef(ordered, level, numId)
    }

    // ---- find and replace
    /** every [find] in the unlocked paragraphs replaced by [with] (the replacement takes the look of the first letter it replaces); returns how many */
    fun replaceAll(find: String, with: String, matchCase: Boolean = false): Int {
        if (find.isEmpty()) return 0; var total = 0
        for (i in ps.indices) { val p = describe(i); if (p.locked || p.runs.isEmpty()) continue
            val text = p.text; if (!text.contains(find, !matchCase)) continue
            val look = ArrayList<Int>(text.length); p.runs.forEachIndexed { k, r -> repeat(r.text.length) { look.add(k) } }
            val out = ArrayList<Pair<Char, Int>>(); var pos = 0; var n = 0
            while (pos < text.length) { val at = text.indexOf(find, pos, !matchCase); if (at < 0) break
                for (k in pos until at) out.add(text[k] to look[k]); for (ch in with) out.add(ch to look[at]); pos = at + find.length; n++ }
            for (k in pos until text.length) out.add(text[k] to look[k])
            val runs = ArrayList<Run>(); var cur = -1; val sb = StringBuilder()
            fun flush() { if (cur >= 0 && sb.isNotEmpty()) runs.add(p.runs[cur].copy(text = sb.toString())); sb.setLength(0) }
            for ((ch, k) in out) { if (k != cur) { flush(); cur = k }; sb.append(ch) }; flush()
            set(i, runs = runs); total += n }
        return total
    }

    // ---- undo, saving
    /** the whole editing state, to come back to with [restore] */
    class Snapshot internal constructor(internal val parts: Map<String, ByteArray>, internal val mod: Set<String>, internal val bullet: Int)
    fun snapshot() = Snapshot(docs.mapValues { it.value.toBytes() }, mod.toSet(), bulletNum)
    fun restore(s: Snapshot) {
        docs.clear(); for ((k, v) in s.parts) docs[k] = OfficeZip.parse(v)!!; mod.clear(); mod.addAll(s.mod); bulletNum = s.bullet; names = null
        body = docs[DOC]!!.documentElement.kid(W, "body")!!; scan(); changed = !docs[DOC]!!.toBytes().contentEquals(base) || mod.size > 1 || mod.any { it != DOC }
    }
    /** writes the document to [out]: the parts that were edited from their XML, everything else as it was */
    fun save(out: File) { writeZip(src, out, mod.associateWith { docs[it]!! }.ifEmpty { mapOf(DOC to docs[DOC]!!) }) }
}
