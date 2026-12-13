package com.ahmetefe.lumen.office

import org.w3c.dom.Document
import org.w3c.dom.Element
import java.io.File
import java.math.BigDecimal
import java.math.RoundingMode

/**
 * An Excel workbook opened for editing in its own XML: cells (numbers, text, true/false, errors, dates by style) and formulas.
 * [set] writes one cell - the text or number, or a formula whose result is worked out here (SUM, AVERAGE, MIN, MAX, COUNT, IF,
 * ROUND, the four operations, comparisons, text joining, ranges, other sheets) - and [recalc] brings every formula this engine
 * understands up to date. A formula it does not understand keeps the value the file had, and the workbook is told to calculate
 * everything when Excel opens it (calcPr fullCalcOnLoad), as it is when a formula was added. Styles, widths, merged cells, other
 * sheets' parts and everything else are written back as they were. At most [MAX_ROWS] rows and [MAX_COLS] columns are shown.
 */
class SheetDoc private constructor(private val src: File) {
    /** a cell as shown: [kind] n (number), s (text), b (true/false), e (error), d (date); [value] as the reader shows it; [formula] without the "=" */
    class Cell(val kind: String, val value: String, val formula: String?)

    private class C(var kind: String, var v: Any?, var display: String, var formula: String?, val locked: Boolean)
    private class Sh(val name: String, val path: String, val doc: Document, val data: Element) {
        val cells = HashMap<Int, C>(); val rowEl = HashMap<Int, Element>(); val cellEl = HashMap<Int, Element>(); var rows = 0; var cols = 0; var touched = false
    }
    private val shs = ArrayList<Sh>(); private lateinit var wbDoc: Document; private var date1904 = false; private var dateStyle: List<Boolean> = emptyList()
    private var needFull = false; private var chainStale = false; private var wbTouched = false; private var hasUnsupported = false
    var changed = false; private set
    /** the sheets' names, in order */
    val sheets: List<String> get() = shs.map { it.name }

    companion object {
        const val MAX_ROWS = 5000; const val MAX_COLS = 80
        private const val WB = "xl/workbook.xml"; private const val CT = "[Content_Types].xml"; private const val WB_RELS = "xl/_rels/workbook.xml.rels"; private const val CHAIN = "xl/calcChain.xml"
        fun colName(c: Int) = OfficeXlsx.colName(c)
        fun ref(r: Int, c: Int) = colName(c) + (r + 1)
        fun key(r: Int, c: Int) = r * MAX_COLS + c
        fun open(file: File): SheetDoc = SheetDoc(file).also { it.read(file) }
        private fun rowOf(ref: String) = (Regex("\\d+").find(ref)?.value?.toIntOrNull() ?: 1) - 1
    }

    private fun read(file: File) = OfficeZip(file).use { z ->
        wbDoc = z.xml(WB) ?: throw IllegalStateException("no workbook"); val rl = z.rels(WB)
        date1904 = wbDoc.all(NS.X, "workbookPr").firstOrNull()?.let { Regex("^(1|true)$").matches(it.attr("date1904") ?: "") } ?: false
        dateStyle = OfficeXlsx.dateStyles(z)
        val shared = z.xml("xl/sharedStrings.xml")?.documentElement.kids(NS.X, "si").map { si -> si.all(NS.X, "t").joinToString("") { it.textContent } }
        for (s in wbDoc.all(NS.X, "sheet")) { val path = rl[s.attrNS(NS.R, "id")]?.target ?: continue; val d = z.xml(path) ?: continue
            val data = d.all(NS.X, "sheetData").firstOrNull() ?: continue; val sh = Sh(s.attr("name") ?: "Sheet", path, d, data); shs.add(sh); scan(sh, shared) }
        if (shs.isEmpty()) throw IllegalStateException("This workbook has no readable sheets.")
        sharedStrings = shared
        if (shs.any { sh -> sh.cells.values.any { it.formula != null || it.locked } }) hasFormulas = true
    }
    private var sharedStrings: List<String> = emptyList(); private var hasFormulas = false

    private fun scan(sh: Sh, shared: List<String> = sharedStrings) {
        sh.cells.clear(); sh.rowEl.clear(); sh.cellEl.clear(); sh.rows = 0; sh.cols = 0
        for (row in sh.data.kids(NS.X, "row")) { val ri = ((row.attr("r") ?: "").toIntOrNull() ?: (sh.rowEl.size + 1)) - 1; if (ri < 0) continue; sh.rowEl[ri] = row
            for (c in row.kids(NS.X, "c")) { val ref = c.attr("r") ?: continue; val ci = OfficeXlsx.colIdx(ref); if (ci < 0) continue; val k = key(ri, ci); sh.cellEl[k] = c
                if (ri >= MAX_ROWS || ci >= MAX_COLS) continue
                val t = c.attr("t") ?: "n"; val vEl = c.kid(NS.X, "v"); val raw = vEl?.textContent ?: ""; val f = c.kid(NS.X, "f"); val ftext = f?.textContent?.takeIf { it.isNotEmpty() }
                val locked = f != null && (f.attr("t") == "array" || (f.attr("t") == "shared" && f.attr("ref") != null))
                val kind: String; val v: Any?; val display: String
                when (t) {
                    "s" -> { kind = "s"; v = shared.getOrNull(raw.toIntOrNull() ?: -1) ?: ""; display = v.toString() }
                    "inlineStr" -> { kind = "s"; v = c.all(NS.X, "t").joinToString("") { it.textContent }; display = v.toString() }
                    "str" -> { kind = "s"; v = raw; display = raw }
                    "b" -> { kind = "b"; v = raw == "1"; display = if (raw == "1") "TRUE" else "FALSE" }
                    "e" -> { kind = "e"; v = Formula.Err(raw); display = raw }
                    else -> { val num = raw.trim().toDoubleOrNull()
                        if (num == null) { if (ftext == null && !locked && raw.isEmpty()) continue; kind = "s"; v = raw; display = raw }
                        else if (dateStyle.getOrElse((c.attr("s") ?: "0").toIntOrNull() ?: 0) { false }) { kind = "d"; v = num; display = OfficeXlsx.fmtSerial(num, date1904) }
                        else { kind = "n"; v = num; display = OfficeXlsx.jsNum(Math.floor(num * 1e10 + 0.5) / 1e10) } }
                }
                if (t != "n" && raw.isEmpty() && t != "inlineStr" && t != "str" && ftext == null && !locked && t != "b" && t != "e" && v == "") continue
                sh.cells[k] = C(kind, v, display, ftext, locked); sh.rows = maxOf(sh.rows, ri + 1); sh.cols = maxOf(sh.cols, ci + 1) } }
    }

    /** the cells of sheet [i] by [key], and how many rows and columns they reach */
    fun cells(i: Int): Triple<Map<Int, Cell>, Int, Int> { val sh = shs[i]; return Triple(sh.cells.mapValues { Cell(it.value.kind, it.value.display, it.value.formula) }, sh.rows, sh.cols) }
    fun cell(i: Int, r: Int, c: Int): Cell? = shs.getOrNull(i)?.cells?.get(key(r, c))?.let { Cell(it.kind, it.display, it.formula) }
    /** what the edit box shows for a cell: "=formula", or the value as it would be typed back */
    fun input(i: Int, r: Int, c: Int): String { val x = shs[i].cells[key(r, c)] ?: return ""; return if (x.formula != null) "=" + x.formula else x.display }
    /** true when the cell is the head of a shared or array formula: [set] refuses it */
    fun isLocked(i: Int, r: Int, c: Int): Boolean = shs[i].cells[key(r, c)]?.locked == true

    // ---- writing a cell
    private fun rowFor(sh: Sh, r: Int): Element = sh.rowEl.getOrPut(r) {
        val e = sh.doc.createElementNS(NS.X, sh.data.prefix?.let { "$it:row" } ?: "row"); e.setAttribute("r", (r + 1).toString())
        val after = sh.rowEl.entries.filter { it.key > r }.minByOrNull { it.key }?.value; sh.data.insertBefore(e, after); e }
    private fun cellFor(sh: Sh, r: Int, c: Int): Element = sh.cellEl.getOrPut(key(r, c)) {
        val row = rowFor(sh, r); row.removeAttribute("spans"); val e = sh.doc.createElementNS(NS.X, sh.data.prefix?.let { "$it:c" } ?: "c"); e.setAttribute("r", ref(r, c))
        var before: org.w3c.dom.Node? = null; var n = row.firstChild; while (n != null) { if (n is Element && n.localName == "c" && OfficeXlsx.colIdx(n.getAttribute("r")) > c) { before = n; break }; n = n.nextSibling }
        row.insertBefore(e, before); e }
    private fun el(sh: Sh, name: String): Element = sh.doc.createElementNS(NS.X, sh.data.prefix?.let { "$it:$name" } ?: name)
    private fun clear(c: Element) { while (c.firstChild != null) c.removeChild(c.firstChild); c.removeAttribute("t") }
    private fun writeValue(sh: Sh, c: Element, v: Any?, formula: String?) {
        clear(c)
        if (formula != null) c.appendChild(el(sh, "f").also { it.textContent = formula })
        when (v) {
            null -> {}
            is Double -> c.appendChild(el(sh, "v").also { it.textContent = OfficeXlsx.jsNum(v) })
            is Boolean -> { c.setAttribute("t", "b"); c.appendChild(el(sh, "v").also { it.textContent = if (v) "1" else "0" }) }
            is Formula.Err -> { c.setAttribute("t", "e"); c.appendChild(el(sh, "v").also { it.textContent = v.code }) }
            else -> { val s = v.toString()
                if (formula != null) { c.setAttribute("t", "str"); c.appendChild(el(sh, "v").also { it.textContent = s }) }
                else { c.setAttribute("t", "inlineStr"); val isEl = el(sh, "is"); isEl.appendChild(el(sh, "t").also { it.textContent = s; it.setAttributeNS(XML_SPACE_NS, "xml:space", "preserve") }); c.appendChild(isEl) } }
        }
    }
    private fun kindOf(v: Any?, date: Boolean) = when (v) { is Double -> if (date) "d" else "n"; is Boolean -> "b"; is Formula.Err -> "e"; else -> "s" }
    private fun displayOf(v: Any?, date: Boolean) = when (v) { is Double -> if (date) OfficeXlsx.fmtSerial(v, date1904) else OfficeXlsx.jsNum(Math.floor(v * 1e10 + 0.5) / 1e10); is Boolean -> if (v) "TRUE" else "FALSE"; is Formula.Err -> v.code; null -> ""; else -> v.toString() }

    /**
     * Sets cell ([r], [c]) of sheet [i] to what was typed: "=..." is a formula, a number is a number (a date, in a cell with a date
     * style), TRUE / FALSE a truth value, empty clears the cell, anything else is text. Then the workbook is worked out again.
     * Throws [IllegalStateException] ("shared formula") for the head of a shared or array formula, [IllegalArgumentException] outside the sheet.
     */
    fun set(i: Int, r: Int, c: Int, input: String) {
        val sh = shs[i]; if (r !in 0 until MAX_ROWS || c !in 0 until MAX_COLS) throw IllegalArgumentException("outside the sheet")
        val k = key(r, c); val old = sh.cells[k]; if (old?.locked == true) throw IllegalStateException("shared formula")
        val el = cellFor(sh, r, c); val dateCell = old?.kind == "d" || dateStyle.getOrElse((el.attr("s") ?: "0").toIntOrNull() ?: 0) { false }
        val text = input.replace("\r", ""); val hadFormula = old?.formula != null
        when {
            text.isBlank() -> { clear(el); sh.cells.remove(k) }
            text.startsWith("=") && text.trim().length > 1 -> { val f = text.trim().substring(1); writeValue(sh, el, null, f); sh.cells[k] = C("s", null, "", f, false); needFull = true; hasFormulas = true }
            else -> { val t = text.trim(); val v: Any? = when {
                    dateCell && OfficeXlsx.serialOf(t, date1904) != null -> OfficeXlsx.serialOf(t, date1904)
                    OfficeEdit.number(t) != null -> OfficeEdit.number(t)!!.toDouble()
                    t.uppercase() == "TRUE" -> true; t.uppercase() == "FALSE" -> false
                    else -> text }
                writeValue(sh, el, v, null); sh.cells[k] = C(kindOf(v, dateCell && v is Double), v, displayOf(v, dateCell && v is Double), null, false) }
        }
        if (hadFormula || sh.cells[k]?.formula != null) chainStale = true
        if (sh.cells.isNotEmpty()) { sh.rows = maxOf(sh.rows, r + 1); sh.cols = maxOf(sh.cols, c + 1) }
        sh.touched = true; changed = true; recalc()
    }

    // ---- working the formulas out
    private val busy = HashSet<Long>(); private val memo = HashMap<Long, Any?>()
    private fun valueAt(i: Int, r: Int, c: Int): Any? {
        val sh = shs[i]; val x = sh.cells[key(r, c)] ?: return null; val id = (i.toLong() shl 40) or key(r, c).toLong()
        if (x.formula == null || x.locked) return x.v
        memo[id]?.let { return it }; if (memo.containsKey(id)) return null
        if (!busy.add(id)) return Formula.Err("#REF!")
        try { val res = try { Formula(x.formula!!) { sheet, rr, cc -> val si = if (sheet == null) i else shs.indexOfFirst { it.name.equals(sheet, true) }; if (si < 0) Formula.Err("#REF!") else valueAt(si, rr, cc) }.eval() } catch (e: Formula.Unsupported) { hasUnsupported = true; x.v }
            memo[id] = res; return res } finally { busy.remove(id) }
    }
    /** works every formula this engine understands out again and writes the results into the file's cells */
    fun recalc() {
        memo.clear(); busy.clear()
        for ((i, sh) in shs.withIndex()) for ((k, x) in sh.cells) { if (x.formula == null || x.locked) continue
            val r = k / MAX_COLS; val c = k % MAX_COLS; val v = valueAt(i, r, c)
            val el = sh.cellEl[k] ?: continue; val dateCell = dateStyle.getOrElse((el.attr("s") ?: "0").toIntOrNull() ?: 0) { false }
            val same = x.v == v || (x.v is Double && v is Double && x.v == v)
            x.v = v; x.kind = kindOf(v, dateCell && v is Double); x.display = displayOf(v, dateCell && v is Double)
            if (!same || x.display.isEmpty()) { writeValue(sh, el, v, x.formula); sh.touched = true } }
        if (shs.any { sh -> sh.cells.values.any { it.locked } } || hasUnsupported) needFull = true
    }

    // ---- sorting
    /** sorts the rows below the first [from] rows by column [c] (numbers first, then text; empty cells last); not on sheets with formulas or merged cells */
    fun sort(i: Int, c: Int, asc: Boolean, from: Int = 0) {
        val sh = shs[i]; if (sh.cells.values.any { it.formula != null || it.locked }) throw IllegalStateException("formulas")
        if (sh.doc.all(NS.X, "mergeCell").isNotEmpty()) throw IllegalStateException("merged")
        val rows = sh.data.kids(NS.X, "row").filter { (((it.attr("r") ?: "0").toIntOrNull() ?: 0) - 1) >= from }
        val slots = rows.map { (it.attr("r") ?: "0").toInt() }; if (rows.size < 2) return
        fun keyOf(row: Element): Pair<Int, Any?> { val cellE = row.kids(NS.X, "c").firstOrNull { OfficeXlsx.colIdx(it.attr("r") ?: "A1") == c }; val ri = ((row.attr("r") ?: "1").toInt()) - 1
            val x = sh.cells[key(ri, c)]; return when { cellE == null || x == null -> 2 to null; x.v is Double -> 0 to x.v; else -> 1 to x.display.lowercase() } }
        val sorted = rows.sortedWith { a, b -> val ka = keyOf(a); val kb = keyOf(b)
            if (ka.first == 2 || kb.first == 2) ka.first.compareTo(kb.first)
            else { val cmp = if (ka.first != kb.first) ka.first.compareTo(kb.first) else if (ka.first == 0) (ka.second as Double).compareTo(kb.second as Double) else (ka.second as String).compareTo(kb.second as String); if (asc) cmp else -cmp } }
        for (r in rows) sh.data.removeChild(r)
        val anchor = sh.data.kids(NS.X, "row").firstOrNull { (it.attr("r") ?: "0").toInt() > slots.last() }
        for ((n, row) in sorted.withIndex()) { val nr = slots[n]; row.setAttribute("r", nr.toString()); for (ce in row.kids(NS.X, "c")) ce.setAttribute("r", colName(OfficeXlsx.colIdx(ce.attr("r") ?: "A1")) + nr); sh.data.insertBefore(row, anchor) }
        scan(sh); sh.touched = true; changed = true
    }

    // ---- saving
    /** writes the workbook to [out]; the sheets that were edited from their XML, the rest as it was */
    fun save(out: File) {
        val parts = LinkedHashMap<String, Document>(); val drop = HashSet<String>()
        for (sh in shs) if (sh.touched) { updateDimension(sh); parts[sh.path] = sh.doc }
        val full = needFull && changed
        if (full) { val cp = wbDoc.all(NS.X, "calcPr").firstOrNull() ?: wbDoc.createElementNS(NS.X, wbDoc.documentElement.prefix?.let { "$it:calcPr" } ?: "calcPr").also { e ->
            val tail = setOf("oleSize", "customWorkbookViews", "pivotCaches", "smartTagPr", "smartTagTypes", "webPublishing", "fileRecoveryPr", "webPublishObjects", "extLst")
            val before = wbDoc.documentElement.elements().firstOrNull { it.localName in tail }; wbDoc.documentElement.insertBefore(e, before) }
            cp.setAttribute("fullCalcOnLoad", "1"); parts[WB] = wbDoc }
        if (chainStale) OfficeZip(src).use { z -> if (z.has(CHAIN)) { drop.add(CHAIN)
            z.xml(CT)?.let { ct -> for (o in ct.all(CT_NS, "Override")) if (o.getAttribute("PartName") == "/$CHAIN") o.parentNode.removeChild(o); parts[CT] = ct }
            z.xml(WB_RELS)?.let { rl -> for (r in rl.all(NS.REL, "Relationship")) if (r.getAttribute("Target").endsWith("calcChain.xml")) r.parentNode.removeChild(r); parts[WB_RELS] = rl } } }
        writeZip(src, out, parts, drop = drop)
    }
    private fun updateDimension(sh: Sh) {
        val d = sh.doc.all(NS.X, "dimension").firstOrNull() ?: return; if (sh.cellEl.isEmpty()) return
        var r0 = Int.MAX_VALUE; var r1 = 0; var c0 = Int.MAX_VALUE; var c1 = 0
        for (k in sh.cellEl.keys) { val r = k / MAX_COLS; val c = k % MAX_COLS; r0 = minOf(r0, r); r1 = maxOf(r1, r); c0 = minOf(c0, c); c1 = maxOf(c1, c) }
        d.setAttribute("ref", ref(r0, c0) + ":" + ref(r1, c1))
    }
}

/**
 * A spreadsheet formula (the text after "="): numbers, "text", TRUE / FALSE, cell references (A1, $A$1), ranges (A1:B3), other
 * sheets ('My sheet'!A1), + - * / ^ %, & , = <> < > <= >=, brackets, and the functions SUM, AVERAGE, MIN, MAX, COUNT, IF, ROUND.
 * [cell] gives the value of a cell (a Double, text, Boolean, [Err] or null for an empty cell). [eval] works it out; a formula this
 * engine does not read (other functions, whole-column ranges...) throws [Unsupported], so the caller can keep the file's own value.
 */
class Formula(private val src: String, private val cell: (sheet: String?, r: Int, c: Int) -> Any?) {
    class Err(val code: String) { override fun equals(other: Any?) = other is Err && other.code == code; override fun hashCode() = code.hashCode(); override fun toString() = code }
    class Unsupported(msg: String) : Exception(msg)
    private class Rng(val sheet: String?, val r0: Int, val c0: Int, val r1: Int, val c1: Int)
    private var pos = 0

    fun eval(): Any? { pos = 0; val v = cmp(); ws(); if (pos < src.length) throw Unsupported("unexpected " + src[pos]); return scalar(v) }

    companion object {
        /** a value as a number: numbers, true/false (1/0), empty (0) and text that reads as a number; null otherwise */
        fun num(x: Any?): Double? = when (x) { null -> 0.0; is Double -> x; is Boolean -> if (x) 1.0 else 0.0; is String -> x.trim().toDoubleOrNull(); else -> null }
    }
    private fun ws() { while (pos < src.length && src[pos].isWhitespace()) pos++ }
    private fun peek(s: String): Boolean { ws(); return src.startsWith(s, pos) }
    private fun eat(s: String): Boolean { if (peek(s)) { pos += s.length; return true }; return false }

    private fun scalar(v: Any?): Any? = if (v is Rng) { if (v.r0 == v.r1 && v.c0 == v.c1) cell(v.sheet, v.r0, v.c0) else Err("#VALUE!") } else v
    private fun n(x: Any?): Any? { val v = scalar(x); if (v is Err) return v; return num(v) ?: Err("#VALUE!") }
    private fun str(x: Any?): String? { val v = scalar(x); return when (v) { null -> ""; is Double -> OfficeXlsx.jsNum(Math.floor(v * 1e10 + 0.5) / 1e10); is Boolean -> if (v) "TRUE" else "FALSE"; is Err -> null; else -> v.toString() } }

    private fun cmp(): Any? { var l = cat()
        while (true) { val op = when { peek("<>") -> "<>"; peek("<=") -> "<="; peek(">=") -> ">="; peek("=") -> "="; peek("<") -> "<"; peek(">") -> ">"; else -> break }; pos += op.length
            val r = cat(); l = compare(scalar(l), scalar(r), op) }
        return l }
    private fun rank(v: Any?) = when (v) { is Double -> 0; is String -> 1; is Boolean -> 2; null -> 0; else -> 3 }
    private fun compare(a: Any?, b: Any?, op: String): Any? {
        if (a is Err) return a; if (b is Err) return b
        val c = when { a == null && b is String -> "".compareTo(b, true); a is String && b == null -> a.compareTo("", true); a == null -> (0.0).compareTo(num(b) ?: 0.0).let { if (b is Boolean) (0.0).compareTo(1.0 * (if (b) 1 else 0)) + 0 * it else it }
            b == null -> (num(a) ?: 0.0).compareTo(0.0); rank(a) != rank(b) -> rank(a).compareTo(rank(b))
            a is Double && b is Double -> a.compareTo(b); a is String && b is String -> a.compareTo(b, true); a is Boolean && b is Boolean -> a.compareTo(b); else -> 0 }
        return when (op) { "=" -> c == 0; "<>" -> c != 0; "<" -> c < 0; ">" -> c > 0; "<=" -> c <= 0; else -> c >= 0 } }
    private fun cat(): Any? { var l = add(); while (peek("&")) { pos++; val r = add(); val a = str(l); val b = str(r); l = if (a == null) scalar(l) else if (b == null) scalar(r) else a + b }; return l }
    private fun add(): Any? { var l = mul()
        while (true) { val op = if (peek("+")) '+' else if (peek("-")) '-' else break; pos++; val r = mul(); val a = n(l); val b = n(r)
            l = if (a is Err) a else if (b is Err) b else if (op == '+') (a as Double) + (b as Double) else (a as Double) - (b as Double) }
        return l }
    private fun mul(): Any? { var l = pow()
        while (true) { val op = if (peek("*")) '*' else if (peek("/")) '/' else break; pos++; val r = pow(); val a = n(l); val b = n(r)
            l = if (a is Err) a else if (b is Err) b else if (op == '*') (a as Double) * (b as Double) else if ((b as Double) == 0.0) Err("#DIV/0!") else (a as Double) / b }
        return l }
    private fun pow(): Any? { var l = unary(); while (peek("^")) { pos++; val r = unary(); val a = n(l); val b = n(r); l = if (a is Err) a else if (b is Err) b else Math.pow(a as Double, b as Double).let { if (it.isNaN() || it.isInfinite()) Err("#NUM!") else it } }; return l }
    private fun unary(): Any? { ws(); if (eat("-")) { val v = n(unary()); return if (v is Double) -v else v }; if (eat("+")) return unary(); return postfix() }
    private fun postfix(): Any? { var v = primary(); while (peek("%")) { pos++; val a = n(v); v = if (a is Double) a / 100 else a }; return v }

    private fun primary(): Any? {
        ws(); if (pos >= src.length) throw Unsupported("end")
        val ch = src[pos]
        if (ch == '(') { pos++; val v = cmp(); if (!eat(")")) throw Unsupported("missing )"); return v }
        if (ch == '"') { val sb = StringBuilder(); pos++; while (true) { if (pos >= src.length) throw Unsupported("open string"); if (src[pos] == '"') { if (pos + 1 < src.length && src[pos + 1] == '"') { sb.append('"'); pos += 2; continue }; pos++; break }; sb.append(src[pos++]) }; return sb.toString() }
        if (ch.isDigit() || ch == '.') { val m = Regex("^(\\d+\\.?\\d*|\\.\\d+)([eE][-+]?\\d+)?").find(src.substring(pos)) ?: throw Unsupported("number"); pos += m.value.length; return m.value.toDouble() }
        var sheet: String? = null; val start = pos
        if (ch == '\'') { val e = src.indexOf('\'', pos + 1).let { var j = it; while (j >= 0 && j + 1 < src.length && src[j + 1] == '\'') j = src.indexOf('\'', j + 2); j }
            if (e < 0 || e + 1 >= src.length || src[e + 1] != '!') throw Unsupported("sheet name"); sheet = src.substring(pos + 1, e).replace("''", "'"); pos = e + 2 }
        else { val m = Regex("^[A-Za-zÀ-ɏ_][\\wÀ-ɏ.]*").find(src.substring(pos)); if (m != null) { val after = pos + m.value.length
            if (after < src.length && src[after] == '!') { sheet = m.value; pos = after + 1 }
            else if (after < src.length && src[after] == '(') { pos = after + 1; return call(m.value.uppercase()) }
            else if (m.value.uppercase() == "TRUE") { pos = after; return true } else if (m.value.uppercase() == "FALSE") { pos = after; return false } } }
        val rm = Regex("^\\$?([A-Za-z]{1,3})\\$?(\\d+)").find(src.substring(pos)) ?: throw Unsupported("unknown name at $start")
        pos += rm.value.length; val c0 = OfficeXlsx.colIdx(rm.groupValues[1].uppercase()); val r0 = rm.groupValues[2].toInt() - 1
        if (r0 < 0 || c0 >= SheetDoc.MAX_COLS || r0 >= SheetDoc.MAX_ROWS) return Err("#REF!")
        if (pos < src.length && src[pos] == ':') { val r2 = Regex("^:\\$?([A-Za-z]{1,3})\\$?(\\d+)").find(src.substring(pos)) ?: throw Unsupported("range"); pos += r2.value.length
            val c1 = OfficeXlsx.colIdx(r2.groupValues[1].uppercase()); val r1 = r2.groupValues[2].toInt() - 1; if (r1 < 0 || c1 >= SheetDoc.MAX_COLS || r1 >= SheetDoc.MAX_ROWS) return Err("#REF!")
            return Rng(sheet, minOf(r0, r1), minOf(c0, c1), maxOf(r0, r1), maxOf(c0, c1)) }
        return Rng(sheet, r0, c0, r0, c0)
    }
    private fun args(): List<() -> Any?> {
        // arguments are read with their text kept apart so IF can choose a branch without working the other one out
        val out = ArrayList<() -> Any?>(); ws(); if (eat(")")) return out
        while (true) { val from = pos; val sub = skipArg(); val text = src.substring(from, sub); out.add { Formula(text, cell).eval0() }; pos = sub; ws()
            if (eat(",") || eat(";")) continue; if (eat(")")) break; throw Unsupported("argument list") }
        return out
    }
    private fun skipArg(): Int { var depth = 0; var i = pos; var inStr = false; var q = false
        while (i < src.length) { val ch = src[i]
            if (inStr) { if (ch == '"') inStr = false } else if (q) { if (ch == '\'') q = false } else when (ch) { '"' -> inStr = true; '\'' -> q = true; '(' -> depth++; ')' -> { if (depth == 0) return i; depth-- }; ',', ';' -> if (depth == 0) return i }
            i++ }
        throw Unsupported("missing )") }
    private fun eval0(): Any? { pos = 0; val v = cmp(); ws(); if (pos < src.length) throw Unsupported("unexpected"); return v }

    private fun call(name: String): Any? {
        val a = args()
        when (name) {
            "SUM", "AVERAGE", "MIN", "MAX", "COUNT" -> {
                var sum = 0.0; var count = 0; var lo = Double.POSITIVE_INFINITY; var hi = Double.NEGATIVE_INFINITY
                fun take(x: Double) { sum += x; count++; if (x < lo) lo = x; if (x > hi) hi = x }
                for (f in a) { val v = f()
                    if (v is Rng) { for (r in v.r0..v.r1) for (c in v.c0..v.c1) { val x = cell(v.sheet, r, c); if (x is Err) return x; if (x is Double) take(x) } }
                    else { val s = scalar(v); if (s is Err) return s; if (name == "COUNT") { if (s is Double || s is Boolean && false) take(s as Double) else if (s is String && s.trim().toDoubleOrNull() != null) take(s.trim().toDouble()) } else { val x = num(s) ?: return Err("#VALUE!"); take(x) } } }
                return when (name) { "SUM" -> sum; "COUNT" -> count.toDouble(); "AVERAGE" -> if (count == 0) Err("#DIV/0!") else sum / count; "MIN" -> if (count == 0) 0.0 else lo; else -> if (count == 0) 0.0 else hi } }
            "IF" -> { if (a.size !in 2..3) throw Unsupported("IF arguments"); val c = scalar(a[0]()); if (c is Err) return c
                val truth = when (c) { is Boolean -> c; is Double -> c != 0.0; null -> false; else -> return Err("#VALUE!") }
                return if (truth) scalar(a[1]()) else if (a.size == 3) scalar(a[2]()) else false }
            "ROUND" -> { if (a.size != 2) throw Unsupported("ROUND arguments"); val x = n(a[0]()); val d = n(a[1]()); if (x is Err) return x; if (d is Err) return d
                val digits = (d as Double).toInt(); val xv = x as Double; if (xv.isNaN() || xv.isInfinite()) return Err("#NUM!"); return BigDecimal(xv.toString()).setScale(digits, RoundingMode.HALF_UP).toDouble() }
            else -> throw Unsupported("function $name")
        }
    }
}
