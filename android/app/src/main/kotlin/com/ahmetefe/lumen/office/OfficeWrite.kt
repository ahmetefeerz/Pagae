package com.ahmetefe.lumen.office

import org.w3c.dom.Document
import org.w3c.dom.Element
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream
import javax.xml.transform.OutputKeys
import javax.xml.transform.TransformerFactory
import javax.xml.transform.dom.DOMSource
import javax.xml.transform.stream.StreamResult

/** the XML of a document part as bytes (UTF-8, standalone, no indentation: text nodes are never padded) */
internal fun Document.toBytes(): ByteArray {
    xmlStandalone = true; val out = ByteArrayOutputStream()
    TransformerFactory.newInstance().newTransformer().apply { setOutputProperty(OutputKeys.ENCODING, "UTF-8"); setOutputProperty(OutputKeys.INDENT, "no") }.transform(DOMSource(this), StreamResult(out))
    return out.toByteArray()
}
internal fun emptyDoc(): Document = OfficeZip.parse("<x/>".toByteArray())!!

/**
 * The one writer of the 1.7 editors: the Office file [src] copied to [out] part by part. Parts in [parts] are written from their
 * XML (replacing the file's part, or added when the file has none), parts in [extra] from bytes, parts in [drop] left out; every
 * other part is copied unchanged (the same bytes, so pictures, styles, layout and everything not touched stay exactly as they were).
 * The file is written beside [out] first and renamed, so a failed save never leaves half a file.
 */
internal fun writeZip(src: File, out: File, parts: Map<String, Document>, extra: Map<String, ByteArray> = emptyMap(), drop: Set<String> = emptySet()) {
    val tmp = File(out.path + ".part"); val written = HashSet<String>()
    try {
        ZipFile(src).use { zin -> ZipOutputStream(tmp.outputStream().buffered()).use { zout ->
            for (e in zin.entries()) {
                val name = e.name; if (name in drop) continue
                zout.putNextEntry(ZipEntry(name)); written.add(name)
                val d = parts[name]; val x = extra[name]
                when { d != null -> zout.write(d.toBytes()); x != null -> zout.write(x); else -> zin.getInputStream(e).use { it.copyTo(zout, 1 shl 16) } }
                zout.closeEntry()
            }
            for ((name, d) in parts) if (name !in written && name !in drop) { zout.putNextEntry(ZipEntry(name)); zout.write(d.toBytes()); zout.closeEntry(); written.add(name) }
            for ((name, b) in extra) if (name !in written && name !in drop) { zout.putNextEntry(ZipEntry(name)); zout.write(b); zout.closeEntry() }
        } }
        if (out.exists() && !out.delete()) throw java.io.IOException("could not replace the file")
        if (!tmp.renameTo(out)) throw java.io.IOException("could not write")
    } finally { tmp.delete() }
}

internal const val XML_SPACE_NS = "http://www.w3.org/XML/1998/namespace"
internal const val CT_NS = "http://schemas.openxmlformats.org/package/2006/content-types"

/** a new element in the namespace [ns], with the prefix the document already uses for it (or [fallback]) */
internal fun Document.make(ns: String, local: String, fallback: String): Element {
    val p = documentElement?.lookupPrefix(ns) ?: fallback
    return createElementNS(ns, if (p.isEmpty()) local else "$p:$local")
}
/** [child] put into [parent] where the schema's order [order] (child local names) says, after every child that must come before it */
internal fun insertOrdered(parent: Element, child: Element, order: List<String>) {
    val at = order.indexOf(child.localName); if (at < 0) { parent.appendChild(child); return }
    var n = parent.firstChild; var before: org.w3c.dom.Node? = null
    while (n != null) { if (n is Element) { val k = order.indexOf(n.localName); if (k > at) { before = n; break } }; n = n.nextSibling }
    if (before != null) parent.insertBefore(child, before) else parent.appendChild(child)
}
internal fun Element.removeKids(ns: String, name: String) { for (k in kids(ns, name)) removeChild(k) }
