package com.ahmetefe.lumen.office

import org.w3c.dom.Document
import org.w3c.dom.Element
import java.io.File
import java.util.zip.ZipFile

/**
 * A PowerPoint presentation opened for editing in its own XML: the text of the boxes ([boxes], [setLines]) and the order of the
 * slides ([move], [duplicate], [delete]). Everything else - pictures, layouts, themes, notes of the slides that stay, shapes the
 * editor does not show - is written back as it was. A paragraph is rewritten only when its text changed, and then keeps the look
 * of its first run. Duplicating refuses slides that point to parts that must not be shared (charts, diagrams, embedded objects).
 */
class SlideDoc private constructor(private val src: File) {
    /** a text box: [body] is its number among the slide's text shapes (what [setLines] takes), its place on the slide in EMU, one line per paragraph */
    class TBox(val body: Int, val x: Double, val y: Double, val w: Double, val h: Double, val lines: List<String>, val title: Boolean)
    private class S(var path: String, val doc: Document, val sldId: Element, var touched: Boolean = false, var added: Boolean = false)

    private lateinit var pres: Document; private lateinit var presRels: Document; private lateinit var types: Document; private var lst: Element? = null
    private val list = ArrayList<S>(); private val dropped = LinkedHashSet<String>(); private val newRels = LinkedHashMap<String, Document>()
    private val names = HashSet<String>(); private var structure = false
    var W = 12192000L; private set
    var H = 6858000L; private set
    var changed = false; private set
    val slides: Int get() = list.size

    private class Ph(val type: String, val idx: String)
    private class PhMap(val list: ArrayList<Pair<Ph, DoubleArray>> = ArrayList(), var up: PhMap? = null)
    private val phCache = HashMap<String, PhMap>(); private val layoutOf = HashMap<String, String?>()

    companion object {
        private const val PRES = "ppt/presentation.xml"; private const val PRES_RELS = "ppt/_rels/presentation.xml.rels"; private const val CT = "[Content_Types].xml"
        private const val P14 = "http://schemas.microsoft.com/office/powerpoint/2010/main"
        fun open(file: File): SlideDoc = SlideDoc(file).also { it.read() }
        private fun relsPath(part: String) = part.substringBeforeLast('/') + "/_rels/" + part.substringAfterLast('/') + ".rels"
        private val SHAREABLE = Regex("/(slideLayout|image|hyperlink)$")
    }

    private fun read() { OfficeZip(src).use { z ->
        pres = z.xml(PRES) ?: throw IllegalStateException("no presentation"); presRels = z.xml(PRES_RELS) ?: throw IllegalStateException("no presentation"); types = z.xml(CT) ?: throw IllegalStateException("no content types")
        pres.all(NS.P, "sldSz").firstOrNull()?.let { s -> (s.attr("cx") ?: "").toLongOrNull()?.takeIf { it != 0L }?.let { W = it }; (s.attr("cy") ?: "").toLongOrNull()?.takeIf { it != 0L }?.let { H = it } }
        val rl = z.rels(PRES); lst = pres.all(NS.P, "sldIdLst").firstOrNull()
        for (e in lst.kids(NS.P, "sldId")) { val path = rl[e.attrNS(NS.R, "id")]?.target ?: continue; val d = z.xml(path) ?: continue; list.add(S(path, d, e)) }
        if (list.isEmpty()) throw IllegalStateException("This presentation has no readable slides.")
        for (s in list) layoutOf[s.path] = z.rels(s.path).values.firstOrNull { it.type.endsWith("/slideLayout") }?.target
        fun load(path: String): PhMap { phCache[path]?.let { return it }; val map = PhMap(); phCache[path] = map; val d = z.xml(path) ?: return map
            for (sp in d.all(NS.P, "sp")) { val ph = phOf(sp); val x = xfrm(sp); if (ph != null && x != null) map.list.add(ph to x) }
            val up = z.rels(path).values.firstOrNull { it.type.endsWith("/slideMaster") || it.type.endsWith("/slideLayout") }; if (up != null && up.target != path) map.up = load(up.target); return map }
        for (t in layoutOf.values.filterNotNull().distinct()) load(t)
    }
        ZipFile(src).use { zf -> for (e in zf.entries()) names.add(e.name) } }

    private fun phOf(el: Element): Ph? { val ph = el.kid(NS.P, "nvSpPr").kid(NS.P, "nvPr").kid(NS.P, "ph") ?: return null; return Ph(ph.attr("type") ?: "body", ph.attr("idx") ?: "") }
    private fun xfrm(el: Element): DoubleArray? { val sp = el.kid(NS.P, "spPr") ?: el.kid(NS.P, "grpSpPr"); val x = sp.kid(NS.A, "xfrm"); val off = x.kid(NS.A, "off"); val ext = x.kid(NS.A, "ext"); if (off == null || ext == null) return null
        fun n(e: Element, a: String) = (e.attr(a) ?: "").toDoubleOrNull() ?: Double.NaN
        return doubleArrayOf(n(off, "x"), n(off, "y"), n(ext, "cx"), n(ext, "cy")) }
    private fun findPh(map: PhMap, ph: Ph): DoubleArray? { var m: PhMap? = map
        while (m != null) { val hit = m.list.firstOrNull { (ph.idx.isNotEmpty() && it.first.idx == ph.idx) || it.first.type == ph.type }
                ?: m.list.firstOrNull { (ph.type == "ctrTitle" && it.first.type == "title") || (ph.type == "subTitle" && it.first.type == "body") }
            if (hit != null) return hit.second; m = m.up }; return null }

    /** the text shapes of a slide, in document order (shapes inside groups too, their group's move ignored as the reader does) */
    private fun textShapes(i: Int): List<Element> { val out = ArrayList<Element>()
        fun walk(parent: Element) { for (el in parent.elements()) { if (el.namespaceURI != NS.P) continue; if (el.localName == "grpSp") walk(el) else if (el.localName == "sp" && el.kid(NS.P, "txBody") != null) out.add(el) } }
        list[i].doc.all(NS.P, "spTree").firstOrNull()?.let { walk(it) }; return out }
    private fun paraText(p: Element): String { val sb = StringBuilder()
        for (r in p.elements()) when (r.localName) { "r", "fld" -> sb.append(r.kid(NS.A, "t")?.textContent ?: ""); "br" -> sb.append('\n') }; return sb.toString() }

    /** the text boxes of slide [i] */
    fun boxes(i: Int): List<TBox> {
        val s = list[i]; val phs = layoutOf[s.path]?.let { phCache[it] } ?: PhMap(); var auto = 0; val out = ArrayList<TBox>()
        for ((k, sp) in textShapes(i).withIndex()) { val ph = phOf(sp); val g = xfrm(sp) ?: ph?.let { findPh(phs, it) } ?: doubleArrayOf(W * 0.06, H * (0.08 + 0.18 * auto++), W * 0.88, H * 0.16)
            val lines = sp.kid(NS.P, "txBody").kids(NS.A, "p").map { paraText(it) }
            out.add(TBox(k, g[0], g[1], g[2], g[3], lines, ph != null && Regex("^(title|ctrTitle)$").matches(ph.type))) }
        return out
    }

    /** gives text box [body] of slide [i] the paragraphs [lines]; paragraphs whose text did not change are left exactly as they were */
    fun setLines(i: Int, body: Int, lines: List<String>) {
        val sp = textShapes(i).getOrNull(body) ?: throw IllegalArgumentException("no such text box"); val tb = sp.kid(NS.P, "txBody")!!; val old = tb.kids(NS.A, "p"); val want = if (lines.isEmpty()) listOf("") else lines
        if (old.map { paraText(it) } == want) return
        val doc = list[i].doc
        for (k in want.indices) {
            val p = if (k < old.size) old[k] else (old.last().cloneNode(true) as Element).also { c -> for (e in c.elements()) if (e.localName in setOf("r", "fld", "br")) c.removeChild(e); tb.insertBefore(c, null) }
            if (k < old.size && paraText(p) == want[k]) continue
            val first = p.kids(NS.A, "r").firstOrNull()?.kid(NS.A, "rPr"); val look = first?.cloneNode(true) as Element?
            val end = p.kid(NS.A, "endParaRPr")
            for (e in p.elements()) if (e.localName in setOf("r", "fld", "br")) p.removeChild(e)
            val parts = want[k].split('\n')
            for ((n, t) in parts.withIndex()) {
                if (n > 0) p.insertBefore(doc.createElementNS(NS.A, prefix(p, "br")).also { br -> look?.let { br.appendChild(it.cloneNode(true)) } }, end)
                if (t.isEmpty() && parts.size == 1) continue
                val r = doc.createElementNS(NS.A, prefix(p, "r")); look?.let { r.appendChild(it.cloneNode(true)) }
                val te = doc.createElementNS(NS.A, prefix(p, "t")); te.textContent = t; r.appendChild(te); p.insertBefore(r, end) }
        }
        for (k in want.size until old.size) tb.removeChild(old[k])
        list[i].touched = true; changed = true
    }
    private fun prefix(p: Element, local: String) = p.prefix?.let { "$it:$local" } ?: local

    // ---- the order of the slides
    /** moves slide [from] so that it ends up at position [to] (counted in the list as it is after the slide was taken out) */
    fun move(from: Int, to: Int) {
        if (from !in list.indices || to !in list.indices) throw IllegalArgumentException("no such slide"); if (from == to) return
        val s = list.removeAt(from); list.add(to, s); reorder(); structure = true; changed = true }
    private fun reorder() { val l = lst ?: return; for (s in list) l.removeChild(s.sldId); for (s in list) l.appendChild(s.sldId) }

    /** removes slide [i] with its notes; the last slide cannot be removed */
    fun delete(i: Int) {
        if (list.size <= 1) throw IllegalStateException("last"); val s = list.removeAt(i)
        s.sldId.parentNode?.removeChild(s.sldId); val rid = s.sldId.attrNS(NS.R, "id"); val id = s.sldId.attr("id")
        for (r in presRels.all(NS.REL, "Relationship")) if (r.getAttribute("Id") == rid) r.parentNode.removeChild(r)
        if (id != null) for (e in pres.all(P14, "sldId")) if (e.attr("id") == id) e.parentNode.removeChild(e)
        val gone = ArrayList<String>(); gone.add(s.path); gone.add(relsPath(s.path))
        if (!s.added) OfficeZip(src).use { z -> for (r in z.rels(s.path).values) if (r.type.endsWith("/notesSlide") && !r.ext) { gone.add(r.target); gone.add(relsPath(r.target)) } }
        for (g in gone) { dropped.add(g); newRels.remove(g) }
        for (o in types.all(CT_NS, "Override")) if (o.getAttribute("PartName").removePrefix("/") in gone) o.parentNode.removeChild(o)
        structure = true; changed = true }

    /** a copy of slide [i] placed right after it; returns the copy's position. Notes are not copied. */
    fun duplicate(i: Int): Int {
        val s = list[i]; val rel = relDoc(s)
        for (r in rel.all(NS.REL, "Relationship")) { val t = r.getAttribute("Type"); if (!t.endsWith("/notesSlide") && r.getAttribute("TargetMode") != "External" && !SHAREABLE.containsMatchIn(t)) throw IllegalStateException("shared parts") }
        var n = 1; while (names.contains("ppt/slides/slide$n.xml") || list.any { it.path == "ppt/slides/slide$n.xml" } || dropped.contains("ppt/slides/slide$n.xml")) n++
        val path = "ppt/slides/slide$n.xml"; val doc = s.doc.cloneNode(true) as Document; val rc = rel.cloneNode(true) as Document
        for (r in rc.all(NS.REL, "Relationship")) if (r.getAttribute("Type").endsWith("/notesSlide")) r.parentNode.removeChild(r)
        newRels[relsPath(path)] = rc; names.add(path)
        val ct = types.all(CT_NS, "Override").firstOrNull { it.getAttribute("PartName") == "/" + s.path }
        types.documentElement.appendChild(types.createElementNS(CT_NS, types.documentElement.prefix?.let { "$it:Override" } ?: "Override").also { it.setAttribute("PartName", "/$path"); it.setAttribute("ContentType", ct?.getAttribute("ContentType") ?: "application/vnd.openxmlformats-officedocument.presentationml.slide+xml") })
        var rn = 1; val ids = presRels.all(NS.REL, "Relationship").map { it.getAttribute("Id") }.toSet(); while ("rIdPg$rn" in ids) rn++; val rid = "rIdPg$rn"
        val srcRel = presRels.all(NS.REL, "Relationship").firstOrNull { it.getAttribute("Id") == s.sldId.attrNS(NS.R, "id") }
        presRels.documentElement.appendChild(presRels.createElementNS(NS.REL, presRels.documentElement.prefix?.let { "$it:Relationship" } ?: "Relationship").also { it.setAttribute("Id", rid); it.setAttribute("Type", srcRel?.getAttribute("Type") ?: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"); it.setAttribute("Target", "slides/slide$n.xml") })
        val maxId = pres.all(NS.P, "sldId").mapNotNull { (it.attr("id") ?: "").toLongOrNull() }.maxOrNull() ?: 255L; val newId = maxOf(maxId, 255L) + 1
        val e = s.sldId.cloneNode(false) as Element; e.setAttribute("id", newId.toString()); e.getAttributeNodeNS(NS.R, "id")?.let { it.value = rid } ?: e.setAttributeNS(NS.R, (pres.lookupPrefix(NS.R) ?: "r") + ":id", rid)
        s.sldId.parentNode.insertBefore(e, s.sldId.nextSibling)
        s.sldId.attr("id")?.let { oid -> for (x in pres.all(P14, "sldId")) if (x.attr("id") == oid) { val c = x.cloneNode(true) as Element; c.setAttribute("id", newId.toString()); x.parentNode.insertBefore(c, x.nextSibling); break } }
        val ns = S(path, doc, e, touched = true, added = true); list.add(i + 1, ns); layoutOf[path] = layoutOf[s.path]; structure = true; changed = true; return i + 1 }
    private fun relDoc(s: S): Document = newRels[relsPath(s.path)] ?: OfficeZip(src).use { z -> z.xml(relsPath(s.path)) } ?: emptyDoc().also { d -> d.removeChild(d.documentElement); d.appendChild(d.createElementNS(NS.REL, "Relationships")) }

    /** writes the presentation to [out]; slides that were not touched, and every other part, are copied as they were */
    fun save(out: File) {
        val parts = LinkedHashMap<String, Document>()
        for (s in list) if (s.touched) parts[s.path] = s.doc
        for ((p, d) in newRels) parts[p] = d
        if (structure) { parts[PRES] = pres; parts[PRES_RELS] = presRels; parts[CT] = types }
        // a deleted slide's other relationships are no longer reachable; their parts stay in the file (harmless, and shared parts such as pictures may be used elsewhere)
        for (d in dropped) parts.remove(d)
        writeZip(src, out, parts, drop = dropped)
    }
}
