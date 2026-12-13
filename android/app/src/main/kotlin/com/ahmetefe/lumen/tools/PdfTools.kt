package com.ahmetefe.lumen.tools

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import com.ahmetefe.lumen.text.PdfBoxText
import com.tom_roush.pdfbox.cos.COSName
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDDocumentInformation
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.PDResources
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.pdmodel.common.filespecification.PDComplexFileSpecification
import com.tom_roush.pdfbox.pdmodel.font.PDType0Font
import com.tom_roush.pdfbox.pdmodel.graphics.image.JPEGFactory
import com.tom_roush.pdfbox.pdmodel.graphics.image.LosslessFactory
import com.tom_roush.pdfbox.pdmodel.graphics.image.PDImageXObject
import com.tom_roush.pdfbox.pdmodel.graphics.state.PDExtendedGraphicsState
import com.tom_roush.pdfbox.pdmodel.interactive.documentnavigation.destination.PDPageFitDestination
import com.tom_roush.pdfbox.pdmodel.interactive.documentnavigation.outline.PDDocumentOutline
import com.tom_roush.pdfbox.pdmodel.interactive.documentnavigation.outline.PDOutlineItem
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDCheckBox
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDChoice
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDRadioButton
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDTextField
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Calendar
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.math.max
import kotlin.math.min

/**
 * The PDF tools, written with PdfBox. The book is never changed: every result is a new file - a new book for the library, or a
 * file to share (pictures, text, attachments). Errors that the reader can fix are thrown as [Problem] with a kind the screen
 * words in the reader's language; anything else is a damaged or unusual PDF.
 *
 * [render] draws a page of the source as the platform does (for redaction and pictures): page index, width, height -> bitmap.
 */
class PdfTools(private val ctx: Context, private val src: File, private val outDir: File, private val base: String, private val render: (Int, Int, Int) -> Bitmap?) {
    class Problem(val kind: Kind, val arg: String = "") : Exception(kind.name) {
        enum class Kind { NO_PAGES, ALL_PAGES, SPLIT_SIZE, CUTS, LOCKED, NOTHING_TO_EXPORT, NOTHING_FOUND, NO_FORM, NO_PHOTOS, NO_TEXT, NO_TERMS, BAD_PDF }
    }
    /** a result: a new book ([book] true) or a file to share; [open] the one book to open afterwards */
    class Out(val file: File, val name: String, val book: Boolean, val open: Boolean = false)
    /** [message] tells the screen how far it is ("page 3 of 40"); [cancelled] stops between pages */
    var progress: (Int, Int) -> Unit = { _, _ -> }
    var cancelled: () -> Boolean = { false }

    private fun load(f: File = src): PDDocument = try { PDDocument.load(f, MemoryUsageSetting.setupTempFileOnly()) } catch (e: com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException) { throw Problem(Problem.Kind.LOCKED) } catch (e: Problem) { throw e } catch (e: Throwable) { throw Problem(Problem.Kind.BAD_PDF) }
    private inline fun <T> open(f: File = src, block: (PDDocument) -> T): T { val d = load(f); try { if (d.isEncrypted) throw Problem(Problem.Kind.LOCKED); return block(d) } finally { d.close() } }
    private fun file(name: String): File { val safe = name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_").take(150); var f = File(outDir, safe); var k = 2; while (f.exists()) { f = File(outDir, safe.substringBeforeLast('.') + " ($k)." + safe.substringAfterLast('.', "pdf")); k++ }; return f }
    /** written to a ".part" file and renamed only when complete and not empty, so a failed save never leaves a 0 KB PDF behind */
    private fun save(d: PDDocument, name: String, open: Boolean = true): Out { val f = file(name); val part = File(f.path + ".part")
        try { d.save(part); if (part.length() <= 0L || !part.renameTo(f)) throw java.io.IOException("not saved") } catch (e: Exception) { part.delete(); throw e }
        return Out(f, name, true, open) }
    private fun check() { if (cancelled()) throw InterruptedException() }

    /** the chosen pages, in this order, as a new document (pages are copied with their rotation and resources) */
    private fun pick(d: PDDocument, idx: List<Int>): PDDocument { val out = PDDocument(); for ((k, i) in idx.withIndex()) { check(); progress(k + 1, idx.size); out.importPage(d.getPage(i)) }; return out }

    fun pageCount(): Int = open { it.numberOfPages }

    fun extract(spec: String): Out = open { d -> val sel = PageRanges.parse(spec, d.numberOfPages); if (sel.isEmpty()) throw Problem(Problem.Kind.NO_PAGES)
        pick(d, sel).use { save(it, "$base (pages ${spec.trim()}).pdf") } }
    fun delete(spec: String): Out = open { d -> val n = d.numberOfPages; val sel = PageRanges.parse(spec, n).toSet(); if (sel.isEmpty()) throw Problem(Problem.Kind.NO_PAGES)
        val keep = (0 until n).filter { it !in sel }; if (keep.isEmpty()) throw Problem(Problem.Kind.ALL_PAGES)
        pick(d, keep).use { save(it, "$base (without ${spec.trim()}).pdf") } }
    fun rotate(spec: String): Out = open { d -> val n = d.numberOfPages; val sel = if (spec.isBlank()) (0 until n).toList() else PageRanges.parse(spec, n)
        for (i in sel) { val p = d.getPage(i); p.rotation = (p.rotation + 90) % 360 }; save(d, "$base (rotated).pdf") }
    fun blank(after: String): Out = open { d -> val n = d.numberOfPages; val k = if (after.isBlank()) n else min(n, max(0, after.trim().toIntOrNull() ?: 0))
        val ref = d.getPage(max(0, min(n - 1, k - 1))); val page = PDPage(PDRectangle(ref.mediaBox.width, ref.mediaBox.height))
        if (k >= n) d.addPage(page) else d.pages.insertBefore(page, d.getPage(k)); save(d, "$base (blank page).pdf") }
    fun move(spec: String): Out = open { d -> pick(d, PageRanges.move(spec, d.numberOfPages)).use { save(it, "$base (reordered).pdf") } }
    fun split(per: String): List<Out> = open { d -> val n = d.numberOfPages; val k = per.trim().toIntOrNull() ?: 0; if (k < 1 || k >= n) throw Problem(Problem.Kind.SPLIT_SIZE, n.toString())
        PageRanges.parts(k, n).mapIndexed { j, r -> pick(d, r.toList()).use { save(it, "$base - part ${j + 1}.pdf", false) } } }
    fun splitAt(spec: String): List<Out> = open { d -> val n = d.numberOfPages; val parts = PageRanges.cuts(PageRanges.parse(spec, n), n); if (parts.isEmpty()) throw Problem(Problem.Kind.CUTS, (n - 1).toString())
        parts.map { r -> pick(d, r.toList()).use { save(it, "$base - ${r.first + 1}-${r.last + 1}.pdf", false) } } }

    /** this book followed by [other], with one bookmark for each */
    fun merge(other: File, otherName: String): Out = open { a -> open(other) { b ->
        val n0 = a.numberOfPages; for (i in 0 until b.numberOfPages) { check(); a.importPage(b.getPage(i)) }
        if (a.documentCatalog.documentOutline == null) { val o = PDDocumentOutline(); fun item(t: String, p: Int) { val it = PDOutlineItem(); it.title = t; it.destination = PDPageFitDestination().apply { page = a.getPage(p) }; o.addLast(it) }
            item(base, 0); item(otherName, n0); a.documentCatalog.documentOutline = o }
        save(a, "$base + $otherName.pdf") } }
    /** pages of [other] ([spec] empty: all) put after page [after] of this book (0: at the start, empty: at the end) */
    fun insert(other: File, after: String, spec: String): Out = open { a -> open(other) { b ->
        val n = a.numberOfPages; val pos = if (after.isBlank()) n else min(n, max(0, after.trim().toIntOrNull() ?: 0))
        val idx = if (spec.isBlank()) (0 until b.numberOfPages).toList() else PageRanges.parse(spec, b.numberOfPages)
        val anchor = if (pos < n) a.getPage(pos) else null
        for (i in idx) { check(); val p = a.importPage(b.getPage(i)); if (anchor != null) { a.pages.remove(p); a.pages.insertBefore(p, anchor) } }
        save(a, "$base (+${idx.size} pages).pdf") } }

    // ---- properties --------------------------------------------------------------------------------------------------
    class Props(val title: String, val author: String, val subject: String, val keywords: String, val creator: String, val producer: String, val pages: Int, val attachments: Int, val fonts: List<String>)
    fun props(): Props = open { d -> val i = d.documentInformation
        val fonts = sortedSetOf<String>(); for ((k, p) in d.pages.withIndex()) { if (k >= 60) break; val r = p.resources ?: continue; for (n in r.fontNames) try { r.getFont(n)?.name?.let { fonts.add(it.replace(Regex("^[A-Z]{6}\\+"), "")) } } catch (_: Throwable) { } }
        Props(i.title ?: "", i.author ?: "", i.subject ?: "", i.keywords ?: "", i.creator ?: "", i.producer ?: "", d.numberOfPages, attachments(d).size, fonts.toList()) }
    fun saveProps(title: String, author: String, subject: String, keywords: String): Out = open { d -> val i = d.documentInformation
        i.title = title; i.author = author; i.subject = subject; i.keywords = keywords.split(Regex("[,;]")).map { it.trim() }.filter { it.isNotEmpty() }.joinToString(", "); i.modificationDate = Calendar.getInstance()
        save(d, "$base (properties).pdf") }

    // ---- clean -------------------------------------------------------------------------------------------------------
    class Clean(val meta: Boolean = true, val att: Boolean = true, val js: Boolean = true, val comments: Boolean = false, val links: Boolean = false, val bookmarks: Boolean = false)
    /** removes hidden data; returns how many things went (pdfplus.js sanitize, item for item) */
    private fun sanitize(d: PDDocument, o: Clean): Int {
        var n = 0; val cat = d.documentCatalog; val cc = cat.cosObject
        if (o.meta) { n += d.documentInformation.cosObject.size(); d.documentInformation = PDDocumentInformation(); if (cc.containsKey(COSName.METADATA)) { cc.removeItem(COSName.METADATA); n++ } }
        if (o.js) for (k in listOf(COSName.OPEN_ACTION, COSName.AA)) if (cc.containsKey(k)) { cc.removeItem(k); n++ }
        cat.names?.let { names -> val nc = names.cosObject
            if (o.att && nc.containsKey(COSName.EMBEDDED_FILES)) { nc.removeItem(COSName.EMBEDDED_FILES); n++ }
            val js = COSName.getPDFName("JavaScript"); if (o.js && nc.containsKey(js)) { nc.removeItem(js); n++ } }
        if (o.bookmarks && cc.containsKey(COSName.OUTLINES)) { cc.removeItem(COSName.OUTLINES); n++ }
        if (o.att || o.comments || o.links || o.js) for (p in d.pages) {
            val list = try { p.annotations } catch (_: Throwable) { continue }; if (list.isEmpty()) continue; val keep = ArrayList(list)
            for (a in list) { val s = a.subtype ?: ""
                val drop = when { s == "FileAttachment" -> o.att; s == "Link" -> o.links; s == "Widget" -> false; else -> o.comments }
                if (o.js && a.cosObject.containsKey(COSName.AA)) { a.cosObject.removeItem(COSName.AA); n++ }
                if (drop) { keep.remove(a); n++ } }
            if (keep.size != list.size) p.annotations = keep
        }
        return n
    }
    fun clean(o: Clean): Pair<Out, Int> = open { d -> val n = sanitize(d, o); save(d, "$base (clean).pdf") to n }

    // ---- redaction ---------------------------------------------------------------------------------------------------
    /** the patterns the web tool offers (pdfplus.js PATTERNS) */
    val patterns = mapOf("mail" to "[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+", "phone" to "\\+?\\d[\\d\\s().-]{8,}\\d", "tc" to "\\b\\d{11}\\b", "iban" to "\\b[A-Z]{2}\\d{2}(?:\\s?[A-Z0-9]{4}){3,7}(?:\\s?[A-Z0-9]{1,4})?\\b")
    /**
     * Blacks out every match of [terms] (plain words, any case) and the chosen [kinds] of patterns, on [spec] pages (empty: all).
     * Pages with a match are drawn as pictures with black boxes and replace the originals, so the text is gone; returns the
     * result and how many places on how many pages.
     */
    fun redact(terms: List<String>, kinds: Set<String>, spec: String, alsoClean: Boolean): Triple<Out, Int, Int> = open { d ->
        // words are found the way the reader's search finds them (case, accents and the Turkish İ/ı do not matter); kinds by pattern
        val words = terms.map { it.trim() }.filter { it.isNotEmpty() }; val res = kinds.mapNotNull { patterns[it] }.map { Regex(it, RegexOption.IGNORE_CASE) }
        if (words.isEmpty() && res.isEmpty()) throw Problem(Problem.Kind.NO_TERMS)
        val n = d.numberOfPages; val scope = if (spec.isBlank()) (0 until n).toList() else PageRanges.parse(spec, n)
        val text = PdfBoxText.open(src, null) ?: throw Problem(Problem.Kind.BAD_PDF); var total = 0; val hits = LinkedHashMap<Int, List<FloatArray>>()
        try {
            for ((k, i) in scope.withIndex()) { check(); progress(k + 1, scope.size); val p = text.page(i); val boxes = ArrayList<FloatArray>()
                for (w in words) for (m in p.search(w)) if (m.boxes.isNotEmpty()) { boxes.addAll(m.boxes); total++ }
                for (re in res) for (m in re.findAll(p.text)) { if (m.value.isEmpty()) continue; val b = p.boxesFor(m.range.first, m.range.last + 1); if (b.isNotEmpty()) { boxes.addAll(b); total++ } }
                if (boxes.isNotEmpty()) hits[i] = boxes }
        } finally { text.close() }
        if (hits.isEmpty()) throw Problem(Problem.Kind.NOTHING_FOUND)
        for ((i, boxes) in hits) {
            check(); val old = d.getPage(i); val rot = old.rotation % 180 != 0; val cb = old.cropBox; val w = if (rot) cb.height else cb.width; val h = if (rot) cb.width else cb.height
            val sc = 2f; val bw = max(8, (w * sc).toInt()); val bh = max(8, (h * sc).toInt())
            val bmp = render(i, bw, bh) ?: throw Problem(Problem.Kind.BAD_PDF)
            val c = Canvas(bmp); val black = Paint().apply { color = 0xFF000000.toInt() }
            for (b in boxes) { val padX = 2f / bw; val gh = b[3] - b[1]; c.drawRect((b[0] - padX) * bw, (b[1] - gh * 0.12f) * bh, (b[2] + padX) * bw, (b[3] + gh * 0.08f) * bh, black) }
            val page = PDPage(PDRectangle(w, h)); val img = JPEGFactory.createFromImage(d, bmp, 0.88f); bmp.recycle()
            PDPageContentStream(d, page).use { cs -> cs.drawImage(img, 0f, 0f, w, h) }
            d.pages.insertBefore(page, old); d.removePage(old)
        }
        sanitize(d, Clean(meta = alsoClean, att = true, js = true, bookmarks = alsoClean))
        Triple(save(d, "$base (redacted).pdf"), total, hits.size)
    }

    // ---- forms -------------------------------------------------------------------------------------------------------
    class Field(val name: String, val kind: String, val value: String, val options: List<String>)
    fun fields(): List<Field> = open { d -> val f = d.documentCatalog.acroForm ?: return@open emptyList()
        f.fieldTree.mapNotNull { x -> when (x) {
            is PDTextField -> Field(x.fullyQualifiedName, "text", x.value ?: "", emptyList())
            is PDCheckBox -> Field(x.fullyQualifiedName, "check", if (x.isChecked) "1" else "", emptyList())
            is PDRadioButton -> Field(x.fullyQualifiedName, "radio", x.value ?: "", x.exportValues ?: emptyList())
            is PDChoice -> Field(x.fullyQualifiedName, "choice", x.value?.firstOrNull() ?: "", x.optionsDisplayValues ?: emptyList())
            else -> if (x.fullyQualifiedName != null && x !is com.tom_roush.pdfbox.pdmodel.interactive.form.PDNonTerminalField) Field(x.fullyQualifiedName, "other", "", emptyList()) else null } } }
    /** fills the fields by name; text in any language (a Unicode font is embedded for the answers); [flatten] locks them into the page */
    fun fill(values: Map<String, String>, flatten: Boolean): Out = open { d -> val f = d.documentCatalog.acroForm ?: throw Problem(Problem.Kind.NO_FORM)
        val font = ctx.assets.open("vendor/fonts/LiberationSans-Regular.ttf").use { PDType0Font.load(d, it, false) }
        val res = f.defaultResources ?: PDResources().also { f.defaultResources = it }; val fname = res.add(font).name
        for (x in f.fieldTree) { val v = values[x.fullyQualifiedName ?: continue] ?: continue
            try { when (x) {
                is PDTextField -> { x.defaultAppearance = "/$fname 0 Tf 0 g"; x.value = v }
                is PDCheckBox -> if (v.isNotEmpty() && v != "0") x.check() else x.unCheck()
                is PDRadioButton -> if (v.isNotEmpty()) x.setValue(v)
                is PDChoice -> if (v.isNotEmpty()) x.setValue(v)
            } } catch (_: Throwable) { } }
        if (flatten) f.flatten() else f.needAppearances = false
        save(d, "$base (filled).pdf") }

    // ---- attachments -------------------------------------------------------------------------------------------------
    private fun attachments(d: PDDocument): List<PDComplexFileSpecification> {
        val tree = d.documentCatalog.names?.embeddedFiles ?: return emptyList(); val out = ArrayList<PDComplexFileSpecification>()
        fun walk(n: com.tom_roush.pdfbox.pdmodel.common.PDNameTreeNode<PDComplexFileSpecification>) { n.names?.values?.let { out.addAll(it) }; n.kids?.forEach { walk(it) } }
        try { walk(tree) } catch (_: Throwable) { }; return out
    }
    /** every attached file, written out to share */
    fun attachedFiles(): List<Out> = open { d -> attachments(d).mapNotNull { s -> val ef = s.embeddedFile ?: s.embeddedFileUnicode ?: return@mapNotNull null
        val name = (s.fileUnicode ?: s.filename ?: "attachment").substringAfterLast('/'); val f = file(name); f.writeBytes(ef.toByteArray()); Out(f, name, false) } }

    // ---- conversions -------------------------------------------------------------------------------------------------
    /** plain JPEG photos inside the PDF saved again smaller (pdfplus.js compress: same sizes and qualities per strength) */
    fun compress(level: Int): Triple<Out, Int, Pair<Long, Long>> = open { d ->
        val maxSide = intArrayOf(0, 2400, 1600, 1100)[level.coerceIn(1, 3)]; val q = floatArrayOf(0f, 0.82f, 0.70f, 0.55f)[level.coerceIn(1, 3)]
        val done = HashMap<com.tom_roush.pdfbox.cos.COSBase, PDImageXObject>(); var n = 0
        for ((k, p) in d.pages.withIndex()) { check(); progress(k + 1, d.numberOfPages); val r = p.resources ?: continue
            for (name in r.xObjectNames.toList()) { val x = try { r.getXObject(name) } catch (_: Throwable) { null } as? PDImageXObject ?: continue
                val again = done[x.cosObject]; if (again != null) { r.put(name, again); continue }
                if (x.suffix != "jpg" || x.cosObject.containsKey(COSName.SMASK) || x.cosObject.containsKey(COSName.MASK)) continue
                val cs = try { x.colorSpace?.name } catch (_: Throwable) { null }; if (cs != "DeviceRGB" && cs != "DeviceGray") continue
                try {
                    val old = x.cosObject.length; val bm = x.image ?: continue; val s = min(1f, maxSide.toFloat() / max(bm.width, bm.height))
                    val sb = if (s < 1f) Bitmap.createScaledBitmap(bm, max(1, (bm.width * s).toInt()), max(1, (bm.height * s).toInt()), true) else bm
                    val ni = JPEGFactory.createFromImage(d, sb, q); if (sb !== bm) sb.recycle()
                    if (ni.cosObject.length >= old * 0.95) continue
                    r.put(name, ni); done[x.cosObject] = ni; n++
                } catch (_: Throwable) { }
            } }
        if (n == 0) throw Problem(Problem.Kind.NO_PHOTOS)
        val o = save(d, "$base (smaller).pdf"); Triple(o, n, src.length() to o.file.length()) }
    /** the pages as JPEG pictures in one zip; [scale] 1.5 normal, 2.5 high (points to pixels, as the web tool) */
    fun toImages(spec: String, scale: Float): Out = open { d -> val n = d.numberOfPages; val idx = if (spec.isBlank()) (0 until n).toList() else PageRanges.parse(spec, n)
        val f = file("$base (pictures).zip")
        ZipOutputStream(f.outputStream().buffered()).use { z -> for ((k, i) in idx.withIndex()) { check(); progress(k + 1, idx.size); val p = d.getPage(i); val rot = p.rotation % 180 != 0
            val w = (if (rot) p.cropBox.height else p.cropBox.width) * scale; val h = (if (rot) p.cropBox.width else p.cropBox.height) * scale
            val b = render(i, w.toInt().coerceAtLeast(8), h.toInt().coerceAtLeast(8)) ?: continue
            z.putNextEntry(ZipEntry("$base-${(i + 1).toString().padStart(3, '0')}.jpg")); b.compress(Bitmap.CompressFormat.JPEG, 90, z); z.closeEntry(); b.recycle() } }
        Out(f, f.name, false) }
    /** all text as a .txt (UTF-8 with a byte-order mark), page by page; [marks] adds "--- Page n ---" lines ([pageWord] in the reader's language) */
    fun toText(marks: Boolean, pageWord: String, pageText: (Int) -> String?): Out {
        val n = pageCount(); val sb = StringBuilder("\uFEFF"); var chars = 0
        for (i in 0 until n) { check(); progress(i + 1, n); val t = (pageText(i) ?: "").trim(); chars += t.length; if (i > 0) sb.append("\n\n"); if (marks) sb.append("--- $pageWord ${i + 1} ---\n"); sb.append(t) }
        if (chars == 0) throw Problem(Problem.Kind.NO_TEXT)
        val f = file("$base.txt"); f.writeText(sb.toString()); return Out(f, f.name, false)
    }

    // ---- the reader's marks burned into the pages ----------------------------------------------------------------------
    /**
     * [marks]: the web app's short form (nativeshell.js marks(): hl/ul/st boxes, "path" strokes, "pin" notes) plus whole text
     * boxes and pictures ({k:"text"|"img", ...the annotation}). Rotated pages are skipped (as the web tool does); returns the
     * result and how many were skipped.
     */
    fun flatten(marks: JSONArray, colors: Map<String, String>): Pair<Out, Int> = open { d ->
        if (marks.length() == 0) throw Problem(Problem.Kind.NOTHING_TO_EXPORT)
        val n = d.numberOfPages; var skipped = 0; val fonts = HashMap<String, PDType0Font>()
        fun rgb(h: String?): FloatArray { val m = Regex("#?([0-9a-fA-F]{6})").matchEntire(h ?: "") ?: return floatArrayOf(0.99f, 0.88f, 0.28f); val v = m.groupValues[1].toInt(16); return floatArrayOf(((v shr 16) and 255) / 255f, ((v shr 8) and 255) / 255f, (v and 255) / 255f) }
        fun gs(alpha: Float, stroke: Boolean): PDExtendedGraphicsState = PDExtendedGraphicsState().apply { if (stroke) strokingAlphaConstant = alpha else nonStrokingAlphaConstant = alpha }
        fun font(o: JSONObject): PDType0Font { val fam = when (o.optString("font")) { "serif" -> "LiberationSerif"; "mono" -> "LiberationMono"; else -> "LiberationSans" }
            val st = (if (o.optBoolean("b")) "B" else "") + (if (o.optBoolean("i")) "I" else ""); val file = "$fam-" + when (st) { "BI" -> "BoldItalic"; "B" -> "Bold"; "I" -> "Italic"; else -> "Regular" } + ".ttf"
            return fonts.getOrPut(file) { ctx.assets.open("vendor/fonts/$file").use { PDType0Font.load(d, it, true) } } }
        val byPage = (0 until marks.length()).mapNotNull { marks.optJSONObject(it) }.groupBy { it.optInt("p", -1) }
        for ((pi, list) in byPage) {
            if (pi !in 0 until n) continue; check(); val pg = d.getPage(pi); if (pg.rotation % 360 != 0) { skipped += list.size; continue }
            val box = pg.cropBox; val W = box.width; val H = box.height; val X0 = box.lowerLeftX; val Y0 = box.lowerLeftY
            PDPageContentStream(d, pg, PDPageContentStream.AppendMode.APPEND, true, true).use { cs ->
                for (o in list) try {
                    val c = rgb(o.optString("c").ifEmpty { colors[o.optString("color")] })
                    when (o.optString("k")) {
                        "hl", "ul", "st" -> { val rs = o.optJSONArray("r") ?: continue; cs.saveGraphicsState(); cs.setNonStrokingColor(c[0], c[1], c[2]); if (o.optString("k") == "hl") cs.setGraphicsStateParameters(gs(0.38f, false))
                            for (j in 0 until rs.length()) { val r = rs.getJSONArray(j); val x = r.getDouble(0).toFloat(); val y = r.getDouble(1).toFloat(); val w = r.getDouble(2).toFloat(); val h = r.getDouble(3).toFloat(); val line = max(1f, H * 0.0025f)
                                when (o.optString("k")) { "ul" -> cs.addRect(X0 + x * W, Y0 + H - (y + h) * H, w * W, line); "st" -> cs.addRect(X0 + x * W, Y0 + H - (y + h * 0.55f) * H, w * W, line); else -> cs.addRect(X0 + x * W, Y0 + H - (y + h) * H, w * W, h * H) } }
                            cs.fill(); cs.restoreGraphicsState() }
                        "path" -> { val sc = W / 1000f; val cmds = SvgPath.parse(o.optString("d")); cs.saveGraphicsState(); cs.setStrokingColor(c[0], c[1], c[2]); cs.setLineWidth(o.optDouble("w", 4.0).toFloat() * sc)
                            val op = o.optDouble("op", 1.0).toFloat(); if (op < 0.999f) cs.setGraphicsStateParameters(gs(op, true)); cs.setLineCapStyle(if (o.optString("cap") == "butt") 0 else 1); cs.setLineJoinStyle(1)
                            val dash = o.optString("dash").trim().split(Regex("[ ,]+")).mapNotNull { it.toFloatOrNull() }.filter { it > 0 }; if (dash.size >= 2) cs.setLineDashPattern(floatArrayOf(dash[0] * sc, dash[1] * sc), 0f)
                            val X = { v: Float -> X0 + v * sc }; val Y = { v: Float -> Y0 + H - v * sc }
                            for (m in cmds) when (m) { is SvgPath.Cmd.M -> cs.moveTo(X(m.x), Y(m.y)); is SvgPath.Cmd.L -> cs.lineTo(X(m.x), Y(m.y)); is SvgPath.Cmd.C -> cs.curveTo(X(m.x1), Y(m.y1), X(m.x2), Y(m.y2), X(m.x), Y(m.y)); SvgPath.Cmd.Z -> cs.closePath() }
                            cs.stroke(); cs.restoreGraphicsState() }
                        "pin" -> { val r = W * 0.017f / 2; val cx = X0 + o.getDouble("x").toFloat() * W; val cy = Y0 + H - o.getDouble("y").toFloat() * H; cs.saveGraphicsState(); cs.setNonStrokingColor(c[0], c[1], c[2]); cs.setStrokingColor(0.1f, 0.1f, 0.1f); cs.setLineWidth(1f)
                            val k = 0.5523f * r; cs.moveTo(cx + r, cy); cs.curveTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r); cs.curveTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy); cs.curveTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r); cs.curveTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy); cs.fillAndStroke(); cs.restoreGraphicsState() }
                        "text" -> textBox(cs, o, font(o), rgb(o.optString("color")), W, H, X0, Y0)
                        "img" -> image(d, cs, o, W, H, X0, Y0)
                        else -> skipped++
                    }
                } catch (e: InterruptedException) { throw e } catch (_: Throwable) { skipped++ }
            }
        }
        save(d, "$base (annotated).pdf") to skipped }

    private val LH = 1.25f
    /** a text box (textbox.js toPdf): wrapped to its width, aligned, turned around its middle; size is in the page's 1000-unit space */
    private fun textBox(cs: PDPageContentStream, a: JSONObject, font: PDType0Font, col: FloatArray, W: Float, H: Float, X0: Float, Y0: Float) {
        val sz = a.optDouble("size", 16.0).toFloat() * W / 1000f; val w = a.optDouble("w", 0.3).toFloat() * W
        fun width(s: String) = try { font.getStringWidth(s) / 1000f * sz } catch (_: Throwable) { s.length * sz * 0.5f }
        val lines = TextWrap.wrap(a.optString("txt"), ::width, w); val h = lines.size * sz * LH
        val cx = a.optDouble("x").toFloat() * W + w / 2; val cy = a.optDouble("y").toFloat() * H + h / 2; val th = Math.toRadians(-a.optDouble("rot", 0.0))
        val co = Math.cos(th).toFloat(); val si = Math.sin(th).toFloat()
        cs.saveGraphicsState(); cs.setNonStrokingColor(col[0], col[1], col[2])
        // a frame at the box's middle (y up), turned; the lines are written in it
        cs.transform(com.tom_roush.pdfbox.util.Matrix(co, si, -si, co, X0 + cx, Y0 + H - cy))
        for ((k, ln) in lines.withIndex()) {
            if (ln.isEmpty()) continue; val lw = width(ln); val lx = when (a.optString("align")) { "center" -> (w - lw) / 2; "right" -> w - lw; else -> 0f }
            val base = k * sz * LH + sz * (LH + 0.8f) / 2 - sz * 0.12f; val x = lx - w / 2; val y = -(base - h / 2)
            cs.beginText(); cs.setFont(font, sz); cs.newLineAtOffset(x, y); cs.showText(ln); cs.endText()
            if (a.optBoolean("u")) { cs.setStrokingColor(col[0], col[1], col[2]); cs.setLineWidth(max(0.5f, sz * 0.06f)); cs.moveTo(x, y - sz * 0.1f); cs.lineTo(x + lw, y - sz * 0.1f); cs.stroke() }
        }
        cs.restoreGraphicsState()
    }
    private fun image(d: PDDocument, cs: PDPageContentStream, a: JSONObject, W: Float, H: Float, X0: Float, Y0: Float) {
        val m = Regex("^data:image/(png|jpe?g);base64,(.*)$", RegexOption.DOT_MATCHES_ALL).find(a.optString("src")) ?: throw IllegalArgumentException("image")
        val bytes = android.util.Base64.decode(m.groupValues[2], android.util.Base64.DEFAULT); val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: throw IllegalArgumentException("image")
        val img = if (m.groupValues[1] == "png") LosslessFactory.createFromImage(d, bmp) else JPEGFactory.createFromImage(d, bmp, 0.9f); bmp.recycle()
        val w = a.optDouble("w", 0.3).toFloat() * W; val h = w * a.optDouble("asp", 1.0).toFloat(); val cx = a.optDouble("x").toFloat() * W + w / 2; val cy = a.optDouble("y").toFloat() * H + h / 2
        val th = Math.toRadians(-a.optDouble("rot", 0.0)); val co = Math.cos(th).toFloat(); val si = Math.sin(th).toFloat()
        cs.saveGraphicsState(); cs.transform(com.tom_roush.pdfbox.util.Matrix(co, si, -si, co, X0 + cx, Y0 + H - cy)); cs.drawImage(img, -w / 2, -h / 2, w, h); cs.restoreGraphicsState()
    }

    companion object {
        /** what the reader's screen needs to know about a tool run, as JSON for the result list */
        fun outJson(o: List<Out>): JSONArray = JSONArray().also { a -> for (x in o) a.put(JSONObject().put("path", x.file.name).put("name", x.name).put("book", x.book).put("open", x.open)) }
    }
}
