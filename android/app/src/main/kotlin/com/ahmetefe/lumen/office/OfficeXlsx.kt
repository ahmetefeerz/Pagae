package com.ahmetefe.lumen.office

import java.math.BigDecimal
import kotlin.math.abs
import kotlin.math.floor

/**
 * Excel workbooks, values only, the same way the web reader does it (web/js/office.js openXlsx; tested against it): shared
 * strings, inline strings, booleans, errors, numbers (rounded to 10 decimals, written as JavaScript writes numbers), dates by
 * cell style (built-in date formats or custom codes with d/y), the 1904 date system. Formulas show their last saved value.
 * At most 5000 rows and 80 columns per sheet.
 */
class OfficeXlsx(val sheets: List<Sheet>) {
    class Sheet(val name: String, val rows: List<List<String?>?>, val cols: Int, val truncated: Boolean) {
        fun cell(r: Int, c: Int): String = rows.getOrNull(r)?.getOrNull(c) ?: ""
    }
    /** the text of a sheet for search and Efai: a header line, then each row's cells separated by tabs */
    fun text(i: Int): String {
        val sh = sheets.getOrNull(i) ?: return ""; val out = ArrayList<String>(); var n = 0
        for (r in sh.rows.indices) { if (n >= 60000) break; val row = sh.rows[r] ?: continue
            val line = (0 until sh.cols).joinToString("\t") { row.getOrNull(it) ?: "" }.replace(Regex("\\t+$"), ""); if (line.isNotEmpty()) { out.add(line); n += line.length } }
        return "Sheet \"${sh.name}\"\n" + out.joinToString("\n")
    }
    /** a sheet as CSV (RFC 4180: quotes where needed) */
    fun csv(i: Int): String { val sh = sheets.getOrNull(i) ?: return ""; val sb = StringBuilder()
        fun q(v: String) = if (v.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) "\"" + v.replace("\"", "\"\"") + "\"" else v
        val last = sh.rows.indexOfLast { it != null && it.any { v -> !v.isNullOrEmpty() } }
        for (r in 0..last) { val row = sh.rows[r]; sb.append((0 until sh.cols).joinToString(",") { q(row?.getOrNull(it) ?: "") }).append("\r\n") }
        return sb.toString() }

    companion object {
        private val DATE_FMT = setOf(14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57)
        fun colName(n0: Int): String { var s = ""; var n = n0 + 1; while (n > 0) { val m = (n - 1) % 26; s = ('A' + m) + s; n = (n - 1) / 26 }; return s }
        fun colIdx(ref: String): Int { var n = 0; for (ch in ref.replace(Regex("\\d+"), "")) n = n * 26 + (ch.code - 64); return n - 1 }
        /** a number written the way JavaScript's String(number) writes it */
        fun jsNum(x: Double): String {
            if (x.isNaN()) return "NaN"; if (x.isInfinite()) return if (x > 0) "Infinity" else "-Infinity"; if (x == 0.0) return "0"
            val a = abs(x)
            if (a >= 1e-6 && a < 1e21) { if (x == floor(x)) return BigDecimal(x).toPlainString(); return BigDecimal(x.toString()).stripTrailingZeros().toPlainString() }
            val s = x.toString().lowercase(); val (m, e) = s.split('e').let { it[0] to it[1].toInt() }
            val mm = BigDecimal(m).stripTrailingZeros().toPlainString(); return mm + "e" + (if (e >= 0) "+" else "") + e
        }
        private fun jsRound(x: Double) = floor(x + 0.5)
        private data class Ymdhm(val y: Long, val m: Int, val d: Int, val h: Int, val mi: Int)
        /** a UTC time (milliseconds since 1970) as year, month, day, hour, minute - Howard Hinnant's civil-from-days (java.time needs Android 8) */
        private fun utc(ms: Long): Ymdhm {
            val days = Math.floorDiv(ms, 86_400_000L); val rem = Math.floorMod(ms, 86_400_000L); val z = days + 719468
            val era = Math.floorDiv(z, 146097L); val doe = z - era * 146097; val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
            val doy = doe - (365 * yoe + yoe / 4 - yoe / 100); val mp = (5 * doy + 2) / 153; val d = (doy - (153 * mp + 2) / 5 + 1).toInt(); val m = (if (mp < 10) mp + 3 else mp - 9).toInt()
            val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
            return Ymdhm(y, m, d, (rem / 3_600_000L).toInt(), ((rem / 60_000L) % 60).toInt())
        }

        /** a date serial as the reader shows it: yyyy-MM-dd, with " HH:mm" when it has a time of day */
        fun fmtSerial(v: Double, date1904: Boolean): String {
            val ms = jsRound((v - (if (date1904) -1462 else 0) - 25569) * 864e5); if (ms.isNaN() || abs(ms) > 8.64e15) return jsNum(v)
            val (y, mo, dd, hh, mi) = utc(ms.toLong())
            val d = String.format(java.util.Locale.US, "%04d-%02d-%02d", y, mo, dd)
            return if (v % 1 != 0.0) d + String.format(java.util.Locale.US, " %02d:%02d", hh, mi) else d
        }
        /** the other way: "yyyy-MM-dd" or "yyyy-MM-dd HH:mm" as a date serial, or null when the text is not a date */
        fun serialOf(s: String, date1904: Boolean): Double? {
            val m = Regex("^(\\d{4})-(\\d{1,2})-(\\d{1,2})(?:[ T](\\d{1,2}):(\\d{2}))?$").find(s.trim()) ?: return null
            val y = m.groupValues[1].toLong(); val mo = m.groupValues[2].toInt(); val d = m.groupValues[3].toInt(); if (mo !in 1..12 || d !in 1..31) return null
            val yy = if (mo <= 2) y - 1 else y; val era = Math.floorDiv(yy, 400L); val yoe = yy - era * 400; val doy = (153 * (if (mo > 2) mo - 3 else mo + 9) + 2) / 5 + d - 1; val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
            val days = era * 146097 + doe - 719468; val frac = if (m.groupValues[4].isEmpty()) 0.0 else (m.groupValues[4].toInt() * 60 + m.groupValues[5].toInt()) / 1440.0
            return days + 25569.0 + (if (date1904) -1462.0 else 0.0) + frac
        }
        /** which cell styles (by index) are date formats: the built-in date formats and custom codes with d or y */
        fun dateStyles(z: OfficeZip): List<Boolean> {
            val out = ArrayList<Boolean>()
            z.xml("xl/styles.xml")?.let { st -> val custom = HashMap<String, String>(); for (f in st.all(NS.X, "numFmt")) custom[f.getAttribute("numFmtId")] = f.attr("formatCode") ?: ""
                for (xf in st.documentElement.kid(NS.X, "cellXfs").kids(NS.X, "xf")) { val id = (xf.attr("numFmtId") ?: "").toIntOrNull() ?: -1; val code = custom[id.toString()] ?: ""
                    out.add(id in DATE_FMT || (Regex("[dy]", RegexOption.IGNORE_CASE).containsMatchIn(code.replace(Regex("\"[^\"]*\"|\\[[^\\]]*\\]"), "")) && !Regex("^[#0.,%\\s]*$").matches(code))) } }
            return out
        }

        fun read(z: OfficeZip): OfficeXlsx {
            val wbPath = "xl/workbook.xml"; val wb = z.xml(wbPath) ?: throw IllegalStateException("no workbook"); val rl = z.rels(wbPath)
            val shared = z.xml("xl/sharedStrings.xml")?.documentElement.kids(NS.X, "si").map { si -> si.all(NS.X, "t").joinToString("") { it.textContent } }
            var date1904 = false; wb.all(NS.X, "workbookPr").firstOrNull()?.let { if (Regex("^(1|true)$").matches(it.attr("date1904") ?: "")) date1904 = true }
            val dateStyle = ArrayList<Boolean>()
            z.xml("xl/styles.xml")?.let { st -> val custom = HashMap<String, String>(); for (f in st.all(NS.X, "numFmt")) custom[f.getAttribute("numFmtId")] = f.attr("formatCode") ?: ""
                val xfs = st.documentElement.kid(NS.X, "cellXfs")
                for (xf in xfs.kids(NS.X, "xf")) { val id = (xf.attr("numFmtId") ?: "").toIntOrNull() ?: -1; val code = custom[id.toString()] ?: ""
                    dateStyle.add(id in DATE_FMT || (Regex("[dy]", RegexOption.IGNORE_CASE).containsMatchIn(code.replace(Regex("\"[^\"]*\"|\\[[^\\]]*\\]"), "")) && !Regex("^[#0.,%\\s]*$").matches(code))) } }
            fun fmtDate(v: Double): String = fmtSerial(v, date1904)
            val sheets = ArrayList<Sheet>()
            for (s in wb.all(NS.X, "sheet")) {
                val rid = s.attrNS(NS.R, "id"); val path = rl[rid]?.target ?: continue; val doc = z.xml(path) ?: continue
                val rows = ArrayList<List<String?>?>(); var maxC = 0; var truncated = false
                for (r in doc.all(NS.X, "row")) {
                    val ri = ((r.attr("r") ?: "").toIntOrNull()?.takeIf { it != 0 } ?: (rows.size + 1)) - 1; if (ri >= 5000) { truncated = true; break }
                    val row = ArrayList<String?>()
                    for (c in r.kids(NS.X, "c")) {
                        val ref = c.attr("r") ?: ""; val ci = if (ref.isNotEmpty()) colIdx(ref) else row.size; if (ci >= 80) { truncated = true; continue }; if (ci < 0) continue
                        val t = c.attr("t") ?: "n"; val v = c.kid(NS.X, "v"); val raw = v?.textContent ?: ""
                        val value = when (t) {
                            "s" -> shared.getOrNull(raw.toIntOrNull() ?: -1) ?: ""; "inlineStr" -> c.all(NS.X, "t").joinToString("") { it.textContent }
                            "b" -> if (raw == "1") "TRUE" else "FALSE"; "str", "e" -> raw
                            else -> if (raw.isEmpty()) "" else { val num = raw.trim().toDoubleOrNull()
                                if (num != null && dateStyle.getOrElse((c.attr("s") ?: "0").toIntOrNull() ?: 0) { false }) fmtDate(num) else if (num != null) jsNum(jsRound(num * 1e10) / 1e10) else raw }
                        }
                        while (row.size <= ci) row.add(null); row[ci] = value; maxC = maxOf(maxC, ci + 1)
                    }
                    while (rows.size <= ri) rows.add(null); rows[ri] = row
                }
                sheets.add(Sheet(s.attr("name") ?: "Sheet", rows, maxC, truncated))
            }
            if (sheets.isEmpty()) throw IllegalStateException("This workbook has no readable sheets.")
            return OfficeXlsx(sheets)
        }
    }
}
