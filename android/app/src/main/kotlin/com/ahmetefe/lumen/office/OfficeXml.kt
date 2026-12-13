package com.ahmetefe.lumen.office

import org.w3c.dom.Document
import org.w3c.dom.Element
import java.io.File
import java.util.zip.ZipFile
import javax.xml.parsers.DocumentBuilderFactory

/** namespaces of Office Open XML */
object NS {
    const val A = "http://schemas.openxmlformats.org/drawingml/2006/main"
    const val P = "http://schemas.openxmlformats.org/presentationml/2006/main"
    const val R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    const val X = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    const val W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    const val WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
    const val REL = "http://schemas.openxmlformats.org/package/2006/relationships"
}

/** an Office file opened as the zip it is: parts read as XML (no DTDs, no outside entities) or as bytes; sizes are capped */
class OfficeZip(file: File) : AutoCloseable {
    private val zip = ZipFile(file)
    class TooBig : Exception("part too large")
    fun has(path: String) = zip.getEntry(path) != null
    fun bytes(path: String, max: Long = 64L shl 20): ByteArray? { val e = zip.getEntry(path) ?: return null; if (e.size > max) throw TooBig()
        return zip.getInputStream(e).use { s -> val out = java.io.ByteArrayOutputStream(); val b = ByteArray(65536); var n = 0L; while (true) { val k = s.read(b); if (k < 0) break; n += k; if (n > max) throw TooBig(); out.write(b, 0, k) }; out.toByteArray() } }
    fun xml(path: String): Document? = bytes(path)?.let { parse(it) }
    /** a part's relationships: id -> (type, target path inside the zip or the outside address, external) */
    fun rels(path: String): LinkedHashMap<String, Rel> {
        val dir = path.substringBeforeLast('/', "").let { if (it.isEmpty()) "" else "$it/" }; val out = LinkedHashMap<String, Rel>()
        val d = xml(dir + "_rels/" + path.substring(dir.length) + ".rels") ?: return out
        val list = d.getElementsByTagName("Relationship")
        for (k in 0 until list.length) { val r = list.item(k) as Element; val t = r.getAttribute("Target"); val ext = r.getAttribute("TargetMode") == "External"
            out[r.getAttribute("Id")] = Rel(r.getAttribute("Type"), if (ext) t else norm(if (t.startsWith("/")) t.substring(1) else dir + t), ext) }
        return out
    }
    class Rel(val type: String, val target: String, val ext: Boolean)
    override fun close() { try { zip.close() } catch (_: Exception) { } }

    companion object {
        fun norm(p: String): String { val out = ArrayList<String>(); for (s in p.split('/')) { if (s == "..") { if (out.isNotEmpty()) out.removeAt(out.size - 1) } else if (s.isNotEmpty() && s != ".") out.add(s) }; return out.joinToString("/") }
        private val factory by lazy { DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware = true; isExpandEntityReferences = false
            for ((f, v) in listOf("http://apache.org/xml/features/disallow-doctype-decl" to true, "http://xml.org/sax/features/external-general-entities" to false, "http://xml.org/sax/features/external-parameter-entities" to false))
                try { setFeature(f, v) } catch (_: Exception) { }
        } }
        fun parse(b: ByteArray): Document? = try { synchronized(factory) { factory.newDocumentBuilder() }.parse(java.io.ByteArrayInputStream(b)) } catch (_: Exception) { null }
    }
}

// the DOM walking the web readers do (kids / kid / all), so the ports read like the originals
internal fun Element?.kids(ns: String, name: String): List<Element> { val e = this ?: return emptyList(); val out = ArrayList<Element>(); var n = e.firstChild
    while (n != null) { if (n is Element && n.namespaceURI == ns && n.localName == name) out.add(n); n = n.nextSibling }; return out }
internal fun Element?.kid(ns: String, name: String): Element? = kids(ns, name).firstOrNull()
internal fun Element?.elements(): List<Element> { val e = this ?: return emptyList(); val out = ArrayList<Element>(); var n = e.firstChild; while (n != null) { if (n is Element) out.add(n); n = n.nextSibling }; return out }
internal fun org.w3c.dom.Node?.all(ns: String, name: String): List<Element> { val list = when (this) { is Document -> getElementsByTagNameNS(ns, name); is Element -> getElementsByTagNameNS(ns, name); else -> return emptyList() }
    return List(list.length) { list.item(it) as Element } }
/** the attribute or null when it is missing (as getAttribute in a browser) */
internal fun Element?.attr(name: String): String? = this?.takeIf { it.hasAttribute(name) }?.getAttribute(name)
internal fun Element?.attrNS(ns: String, name: String): String? = this?.takeIf { it.hasAttributeNS(ns, name) }?.getAttributeNS(ns, name)
