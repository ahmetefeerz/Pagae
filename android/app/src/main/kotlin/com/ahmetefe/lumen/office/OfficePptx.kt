package com.ahmetefe.lumen.office

import org.w3c.dom.Element

/**
 * PowerPoint presentations, approximately, the same way the web reader does it (web/js/office.js openPptx; tested against it):
 * text boxes and pictures at their positions (EMU), boxes of placeholders without their own position taken from the slide
 * layout or master, runs with size, bold, italic and colour, bullets and levels, shape fills and the slide background colour.
 */
class OfficePptx(val W: Long, val H: Long, val slides: List<Slide>) {
    class Box(val x: Double, val y: Double, val w: Double, val h: Double, val rot: Double)
    class Run(val t: String, val sz: Double, val b: Boolean?, val i: Boolean?, val c: String)
    class Para(val runs: List<Run>, val lvl: Int, val bul: Boolean, val algn: String?, val noBul: Boolean = false) { val text get() = runs.joinToString("") { it.t } }
    sealed class Item(val box: Box)
    class Pic(box: Box, val path: String, val mime: String) : Item(box)
    class TextBox(box: Box, val paras: List<Para>, val title: Boolean, val fill: String, val def: Int, val body: Boolean = false) : Item(box)
    class Slide(val items: List<Item>, val text: String, val bg: String)
    fun text(i: Int) = slides.getOrNull(i)?.let { "Slide ${i + 1}\n" + it.text } ?: ""

    companion object {
        private class Ph(val type: String, val idx: String)
        private class PhMap(val list: ArrayList<Pair<Ph, Box>> = ArrayList(), var up: PhMap? = null)

        fun read(z: OfficeZip): OfficePptx {
            val presPath = "ppt/presentation.xml"; val pres = z.xml(presPath) ?: throw IllegalStateException("no presentation"); val rl = z.rels(presPath)
            val sz = pres.all(NS.P, "sldSz").firstOrNull()
            val W = (sz.attr("cx") ?: "").toLongOrNull()?.takeIf { it != 0L } ?: 12192000L; val H = (sz.attr("cy") ?: "").toLongOrNull()?.takeIf { it != 0L } ?: 6858000L
            val cache = HashMap<String, PhMap>(); val slides = ArrayList<Slide>()
            fun num(e: Element?, a: String) = (e.attr(a) ?: "").toDoubleOrNull() ?: Double.NaN
            fun xfrmOf(el: Element): Box? { val sp = el.kid(NS.P, "spPr") ?: el.kid(NS.P, "grpSpPr"); val x = sp.kid(NS.A, "xfrm"); val off = x.kid(NS.A, "off"); val ext = x.kid(NS.A, "ext")
                return if (off != null && ext != null) Box(num(off, "x"), num(off, "y"), num(ext, "cx"), num(ext, "cy"), ((x.attr("rot") ?: "0").toDoubleOrNull() ?: 0.0) / 60000) else null }
            fun phOf(el: Element): Ph? { val ph = el.kid(NS.P, "nvSpPr").kid(NS.P, "nvPr").kid(NS.P, "ph") ?: return null; return Ph(ph.attr("type") ?: "body", ph.attr("idx") ?: "") }
            fun placeholders(path: String): PhMap {
                cache[path]?.let { return it }; val map = PhMap(); cache[path] = map; val d = z.xml(path) ?: return map
                for (sp in d.all(NS.P, "sp")) { val ph = phOf(sp); val x = xfrmOf(sp); if (ph != null && x != null) map.list.add(ph to x) }
                val up = z.rels(path).values.firstOrNull { Regex("slideMaster$|slideLayout$").containsMatchIn(it.type) && it.target != path }
                if (up != null) map.up = placeholders(up.target); return map
            }
            fun findPh(map: PhMap, ph: Ph): Box? { var m: PhMap? = map
                while (m != null) { val hit = m.list.firstOrNull { (ph.idx.isNotEmpty() && it.first.idx == ph.idx) || it.first.type == ph.type } ?: m.list.firstOrNull { (ph.type == "ctrTitle" && it.first.type == "title") || (ph.type == "subTitle" && it.first.type == "body") }
                    if (hit != null) return hit.second; m = m.up }; return null }
            fun color(el: Element?): String { val c = el.kid(NS.A, "solidFill").kid(NS.A, "srgbClr"); return if (c != null) "#" + c.getAttribute("val") else "" }
            val order = pres.all(NS.P, "sldId").mapNotNull { rl[it.attrNS(NS.R, "id")] }
            for (ref in order) {
                val doc = z.xml(ref.target) ?: continue; val srl = z.rels(ref.target)
                val layout = srl.values.firstOrNull { Regex("slideLayout$").containsMatchIn(it.type) }; val phs = if (layout != null) placeholders(layout.target) else PhMap()
                val items = ArrayList<Item>(); val texts = ArrayList<String>(); var auto = 0
                val bgEl = doc.all(NS.P, "bg").firstOrNull(); val bg = if (bgEl != null) color(bgEl.all(NS.P, "bgPr").firstOrNull() ?: bgEl) else ""
                fun walk(parent: Element) {
                    for (el in parent.elements()) {
                        if (el.namespaceURI != NS.P) continue
                        if (el.localName == "grpSp") { walk(el); continue }
                        var box = xfrmOf(el); if (box == null && el.localName == "sp") phOf(el)?.let { box = findPh(phs, it) }
                        if (el.localName == "pic") {
                            val bl = el.all(NS.A, "blip").firstOrNull(); val rid = bl.attrNS(NS.R, "embed"); val tgt = rid?.let { srl[it]?.target }
                            val b = box
                            if (tgt != null && z.has(tgt) && b != null && Regex("\\.(png|jpe?g|gif|webp|bmp)$", RegexOption.IGNORE_CASE).containsMatchIn(tgt))
                                items.add(Pic(b, tgt, when { Regex("png$", RegexOption.IGNORE_CASE).containsMatchIn(tgt) -> "image/png"; Regex("gif$", RegexOption.IGNORE_CASE).containsMatchIn(tgt) -> "image/gif"; Regex("webp$", RegexOption.IGNORE_CASE).containsMatchIn(tgt) -> "image/webp"; else -> "image/jpeg" }))
                            continue
                        }
                        if (el.localName != "sp") continue
                        val tb = el.kid(NS.P, "txBody"); val fill = color(el.kid(NS.P, "spPr")); if (tb == null && fill.isEmpty()) continue
                        val paras = ArrayList<Para>()
                        for (p in tb.kids(NS.A, "p")) {
                            val runs = ArrayList<Run>(); val ppr = p.kid(NS.A, "pPr"); val lvl = if (ppr != null) (ppr.attr("lvl") ?: "0").toIntOrNull() ?: 0 else 0
                            for (r in p.elements().filter { it.localName == "r" || it.localName == "fld" || it.localName == "br" }) {
                                if (r.localName == "br") { runs.add(Run("\n", 0.0, null, null, "")); continue }
                                val rp = r.kid(NS.A, "rPr"); val t = r.kid(NS.A, "t")?.textContent ?: ""
                                runs.add(Run(t, rp.attr("sz")?.takeIf { it.isNotEmpty() }?.let { (it.toDoubleOrNull() ?: Double.NaN) / 100 } ?: 0.0, rp?.let { it.attr("b") == "1" }, rp?.let { it.attr("i") == "1" }, color(rp)))
                            }
                            val bul = ppr != null && (ppr.kid(NS.A, "buChar") != null || ppr.kid(NS.A, "buAutoNum") != null)
                            paras.add(Para(runs, lvl, bul, if (ppr != null) ppr.attr("algn") else "", ppr?.kid(NS.A, "buNone") != null))
                        }
                        val ph = phOf(el); val isTitle = ph != null && Regex("^(title|ctrTitle)$").matches(ph.type)
                        val b = box ?: Box(W * 0.06, H * (0.08 + 0.18 * auto++), W * 0.88, H * 0.16, 0.0)
                        val txt = com.ahmetefe.lumen.reading.ReflowCore.jsTrim(paras.joinToString("\n") { it.text }); if (txt.isNotEmpty()) texts.add(if (isTitle) "# $txt" else txt)
                        items.add(TextBox(b, paras, isTitle, fill, if (isTitle) 32 else 18, ph != null && (ph.type == "body" || ph.type == "obj")))
                    }
                }
                doc.all(NS.P, "spTree").firstOrNull()?.let { walk(it) }
                slides.add(Slide(items, texts.joinToString("\n"), bg))
            }
            if (slides.isEmpty()) throw IllegalStateException("This presentation has no readable slides.")
            return OfficePptx(W, H, slides)
        }
    }
}
