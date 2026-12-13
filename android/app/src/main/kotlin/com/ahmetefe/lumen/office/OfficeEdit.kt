package com.ahmetefe.lumen.office

import org.w3c.dom.Document
import org.w3c.dom.Element
import org.w3c.dom.Node
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream
import javax.xml.transform.OutputKeys
import javax.xml.transform.TransformerFactory
import javax.xml.transform.dom.DOMSource
import javax.xml.transform.stream.StreamResult

/**
 * Correcting the text of a Word, PowerPoint or Excel file in place of its own XML: every Word paragraph (also in tables), every
 * paragraph of a slide's text boxes and every Excel cell with a value is one [Item]. A changed paragraph keeps the look of its
 * first run (the text of the others is emptied); a changed cell is written as a number when it reads as one, otherwise as text.
 * Cells with formulas, errors or dates stay as they are. Everything else in the file - pictures, styles, layout, other parts -
 * is copied byte for byte. The result is a new file; the original is never changed.
 */
class OfficeEdit private constructor(private val src: File, val kind: String) {
    /** one correctable piece of text; [group] is where it is (a heading, "Slide 3", a sheet name), [place] a cell reference */
    class Item(val id: Int, val group: String, val place: String, val text: String, val editable: Boolean, val heading: Boolean = false)
    val items = ArrayList<Item>()

    private class Ref(val part: String, val texts: List<Element>, val cell: Element? = null)
    private val refs = ArrayList<Ref>()
    private val docs = LinkedHashMap<String, Document>()

    companion object {
        const val MAX_ITEMS = 20000
        private const val XML_NS = "http://www.w3.org/XML/1998/namespace"
        fun open(file: File, kind: String): OfficeEdit = OfficeEdit(file, kind).also { e -> OfficeZip(file).use { z -> when (kind) {
            "docx" -> e.readDocx(z); "pptx" -> e.readPptx(z); "xlsx" -> e.readXlsx(z); else -> throw IllegalArgumentException("not an Office file") } } }
        /** a number as Excel stores it, or null ("1.234,5", "1.234.567" and "1,5" read as a Turkish reader means them; "1.234" stays a decimal) */
        fun number(s: String): String? { val t = s.trim(); if (t.isEmpty() || t.length > 40) return null
            val grouped = Regex("^-?[1-9]\\d{0,2}(\\.\\d{3})+(,\\d+)?$").matches(t) && (t.contains(',') || t.count { it == '.' } >= 2)
            val norm = when { grouped -> t.replace(".", "").replace(',', '.'); Regex("^-?\\d+,\\d+$").matches(t) -> t.replace(',', '.'); else -> t }
            return if (Regex("^-?\\d+(\\.\\d+)?([eE][-+]?\\d+)?$").matches(norm)) norm.toBigDecimalOrNull()?.stripTrailingZeros()?.toPlainString() else null }
    }

    private fun doc(z: OfficeZip, part: String): Document? = docs[part] ?: z.xml(part)?.also { docs[part] = it }
    private fun add(group: String, place: String, text: String, ref: Ref, editable: Boolean, heading: Boolean = false) {
        if (items.size >= MAX_ITEMS) return; items.add(Item(items.size, group, place, text, editable, heading)); refs.add(ref) }
    /** the text holders of [p] that belong to it (not to a paragraph inside a text box within it) */
    private fun ownTexts(p: Element, pNs: String, tNs: String): List<Element> = p.all(tNs, "t").filter { t ->
        var n: Node? = t.parentNode; while (n != null && !(n is Element && n.namespaceURI == pNs && n.localName == "p")) n = n.parentNode; n === p }

    // ---- Word
    private fun readDocx(z: OfficeZip) {
        val part = "word/document.xml"; val d = doc(z, part) ?: throw IllegalStateException("no document")
        val names = HashMap<String, String>(); z.xml("word/styles.xml")?.let { st -> for (s in st.all(NS.W, "style")) names[s.attrNS(NS.W, "styleId") ?: continue] = s.kid(NS.W, "name").attrNS(NS.W, "val") ?: "" }
        val head = Regex("^(heading|başlık|title|subtitle|alt başlık)\\s*\\d*$", RegexOption.IGNORE_CASE)
        var group = ""
        for (p in d.all(NS.W, "p")) {
            val ts = ownTexts(p, NS.W, NS.W); if (ts.isEmpty()) continue
            val text = ts.joinToString("") { it.textContent }; if (text.isBlank()) continue
            val sid = p.kid(NS.W, "pPr").kid(NS.W, "pStyle").attrNS(NS.W, "val"); val isHead = sid != null && (head.matches(names[sid] ?: "") || head.matches(sid))
            if (isHead) group = text.trim().take(60)
            add(group, "", text, Ref(part, ts), true, isHead)
        }
    }

    // ---- PowerPoint
    private fun readPptx(z: OfficeZip) {
        val presPath = "ppt/presentation.xml"; val pres = z.xml(presPath) ?: throw IllegalStateException("no presentation"); val rl = z.rels(presPath)
        for ((n, ref) in pres.all(NS.P, "sldId").mapNotNull { rl[it.attrNS(NS.R, "id")] }.withIndex()) {
            val d = doc(z, ref.target) ?: continue
            for (body in d.all(NS.P, "txBody")) for (p in body.kids(NS.A, "p")) {
                val ts = ownTexts(p, NS.A, NS.A); val text = ts.joinToString("") { it.textContent }; if (text.isBlank()) continue
                add("#${n + 1}", "", text, Ref(ref.target, ts), true)
            }
        }
    }

    // ---- Excel
    private fun readXlsx(z: OfficeZip) {
        val wbPath = "xl/workbook.xml"; val wb = z.xml(wbPath) ?: throw IllegalStateException("no workbook"); val rl = z.rels(wbPath)
        val shared = z.xml("xl/sharedStrings.xml")?.documentElement.kids(NS.X, "si").map { si -> si.all(NS.X, "t").joinToString("") { it.textContent } }
        val dateStyle = ArrayList<Boolean>()
        z.xml("xl/styles.xml")?.let { st -> val custom = HashMap<String, String>(); for (f in st.all(NS.X, "numFmt")) custom[f.getAttribute("numFmtId")] = f.attr("formatCode") ?: ""
            for (xf in st.documentElement.kid(NS.X, "cellXfs").kids(NS.X, "xf")) { val id = (xf.attr("numFmtId") ?: "").toIntOrNull() ?: -1; val code = custom[id.toString()] ?: ""
                dateStyle.add(id in setOf(14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57) || (Regex("[dy]", RegexOption.IGNORE_CASE).containsMatchIn(code.replace(Regex("\"[^\"]*\"|\\[[^\\]]*\\]"), "")) && !Regex("^[#0.,%\\s]*$").matches(code))) } }
        for (s in wb.all(NS.X, "sheet")) {
            val path = rl[s.attrNS(NS.R, "id")]?.target ?: continue; val d = doc(z, path) ?: continue; val name = s.attr("name") ?: "Sheet"; var count = 0
            for (c in d.all(NS.X, "c")) { if (count >= 5000) break
                val t = c.attr("t") ?: "n"; val v = c.kid(NS.X, "v"); val raw = v?.textContent ?: ""
                val text = when (t) { "s" -> shared.getOrNull(raw.toIntOrNull() ?: -1) ?: ""; "inlineStr" -> c.all(NS.X, "t").joinToString("") { it.textContent }; "b" -> if (raw == "1") "TRUE" else "FALSE"; else -> raw }
                if (text.isEmpty()) continue
                val isDate = t == "n" && dateStyle.getOrElse((c.attr("s") ?: "0").toIntOrNull() ?: 0) { false }
                val editable = c.kid(NS.X, "f") == null && t != "e" && !isDate
                add(name, c.attr("r") ?: "", text, Ref(path, emptyList(), c), editable); count++
            }
        }
    }

    /** writes the file with [changes] (item id -> new text) to [out]; returns how many items changed */
    fun save(changes: Map<Int, String>, out: File): Int {
        val touched = HashSet<String>(); var n = 0
        for ((id, text0) in changes) {
            val it = items.getOrNull(id) ?: continue; if (!it.editable || text0 == it.text) continue
            val text = text0.replace("\r", "").let { t -> if (kind == "xlsx") t else t.replace('\n', ' ') }
            val r = refs[id]; val cell = r.cell
            if (cell != null) writeCell(cell, text)
            else { val first = r.texts.first(); first.textContent = text; if (text.trim() != text || text.contains("  ")) first.setAttributeNS(XML_NS, "xml:space", "preserve"); for (t in r.texts.drop(1)) t.textContent = "" }
            touched.add(r.part); n++
        }
        val tmp = File(out.path + ".part")
        try {
            ZipFile(src).use { zin -> ZipOutputStream(tmp.outputStream().buffered()).use { zout ->
                for (e in zin.entries()) {
                    val name = e.name; zout.putNextEntry(ZipEntry(name))
                    val d = if (name in touched) docs[name] else null
                    if (d != null) { d.xmlStandalone = true; val tf = TransformerFactory.newInstance().newTransformer().apply { setOutputProperty(OutputKeys.ENCODING, "UTF-8"); setOutputProperty(OutputKeys.INDENT, "no") }
                        tf.transform(DOMSource(d), StreamResult(zout)) }
                    else zin.getInputStream(e).use { it.copyTo(zout, 1 shl 16) }
                    zout.closeEntry()
                }
            } }
            // rename replaces the target on Android (Linux); where it cannot (a desktop JVM on Windows), copy over it instead
            if (!tmp.renameTo(out)) { try { tmp.copyTo(out, overwrite = true) } catch (e: Exception) { throw java.io.IOException("could not write", e) } }
        } finally { tmp.delete() }
        return n
    }

    private fun writeCell(c: Element, text: String) {
        val d = c.ownerDocument; val wasBool = c.attr("t") == "b"; while (c.firstChild != null) c.removeChild(c.firstChild)
        val num = number(text); val bool = text.trim().uppercase()
        if (wasBool && (bool == "TRUE" || bool == "FALSE")) c.appendChild(d.createElementNS(NS.X, c.prefixed("v")).apply { textContent = if (bool == "TRUE") "1" else "0" })
        else if (num != null) { c.removeAttribute("t"); c.appendChild(d.createElementNS(NS.X, c.prefixed("v")).apply { textContent = num }) }
        else { c.setAttribute("t", "inlineStr"); val isEl = d.createElementNS(NS.X, c.prefixed("is")); val t = d.createElementNS(NS.X, c.prefixed("t"))
            t.textContent = text; t.setAttributeNS(XML_NS, "xml:space", "preserve"); isEl.appendChild(t); c.appendChild(isEl) }
    }
    private fun Element.prefixed(local: String) = if (prefix.isNullOrEmpty()) local else "$prefix:$local"
}
