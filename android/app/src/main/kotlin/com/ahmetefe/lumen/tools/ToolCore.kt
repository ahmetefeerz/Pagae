package com.ahmetefe.lumen.tools

/**
 * The plain parts of the PDF tools (no PDF library, tested on the JVM against the web app's own functions): reading page
 * ranges the way the web tools read them, the order of pages for "move", the parts of a split, wrapping text for text boxes,
 * and SVG paths of pen strokes and shapes turned into drawing commands.
 */
object PageRanges {
    /** why a page list could not be read: [part] that could not be read, or pages outside 1..[n] */
    class Bad(val kind: Kind, val part: String = "", val n: Int = 0) : Exception(kind.name) { enum class Kind { UNREADABLE, RANGE, MOVE } }
    private val SEP = Regex("[,;\\s]+"); private val SPAN = Regex("^(\\d+)?\\s*[-–]\\s*(\\d+)?$"); private val NUM = Regex("^\\d+$")

    /** "1-3, 7, 10-" / "odd" / "even" (also Turkish "tek", "çift") -> sorted unique 0-based pages inside 1..n (pdftools.js ranges) */
    fun parse(s: String, n: Int): List<Int> {
        val t = s.trim().lowercase(); if (t.isEmpty()) return emptyList()
        if (t == "odd" || t == "tek") return (0 until n step 2).toList()
        if (t == "even" || t == "çift" || t == "cift") return (1 until n step 2).toList()
        val set = sortedSetOf<Int>()
        for (part in t.split(SEP).filter { it.isNotEmpty() }) {
            val m = SPAN.find(part); var a: Int; var b: Int
            if (m != null) { a = m.groupValues[1].toIntOrNull() ?: 1; b = m.groupValues[2].toIntOrNull() ?: n }
            else if (NUM.matches(part)) { a = part.toIntOrNull() ?: Int.MAX_VALUE; b = a } else throw Bad(Bad.Kind.UNREADABLE, part)
            if (a > b) { val x = a; a = b; b = x }
            if (a < 1 || b > n) throw Bad(Bad.Kind.RANGE, n = n)
            for (i in a..b) set.add(i - 1)
        }
        return set.toList()
    }
    private val MOVE = Regex("^\\s*(\\d+)\\s*(?:to|->|→|-|,|\\s)\\s*(\\d+)\\s*$", RegexOption.IGNORE_CASE)
    /** "5 2" (page 5 becomes the second) -> the new order of 0-based pages */
    fun move(s: String, n: Int): List<Int> {
        val m = MOVE.find(s) ?: throw Bad(Bad.Kind.MOVE); val from = m.groupValues[1].toInt(); val to = m.groupValues[2].toInt()
        if (from < 1 || from > n || to < 1 || to > n) throw Bad(Bad.Kind.RANGE, n = n)
        val order = (0 until n).toMutableList(); order.removeAt(from - 1); order.add(to - 1, from - 1); return order
    }
    /** equal parts of [k] pages */
    fun parts(k: Int, n: Int): List<IntRange> = (0 until n step k).map { it until minOf(n, it + k) }
    /** cut after the given (0-based) pages: 5, 12 -> 1-5, 6-12 and the rest */
    fun cuts(after: List<Int>, n: Int): List<IntRange> {
        val c = after.map { it + 1 }.filter { it < n }; if (c.isEmpty()) return emptyList()
        val b = listOf(0) + c + n; return (0 until b.size - 1).map { b[it] until b[it + 1] }
    }
}

object TextWrap {
    private val WS = Regex("(\\s+)")
    /** textbox.js wrap: lines that fit [maxW] by [measure]; words longer than a line are cut; '\n' starts a new line */
    fun wrap(txt: String, measure: (String) -> Float, maxW: Float): List<String> {
        val out = ArrayList<String>()
        for (para in txt.split("\n")) {
            var line = ""
            for (w in splitKeep(para)) {
                if (w.isEmpty()) continue; val t = line + w
                if (measure(t.trimEnd()) <= maxW || line.isBlank()) {
                    line = t
                    while (measure(line) > maxW && line.length > 1) { var k = line.length - 1; while (k > 1 && measure(line.substring(0, k)) > maxW) k--; out.add(line.substring(0, k)); line = line.substring(k) }
                } else { out.add(line.trimEnd()); line = w.trimStart() }
            }
            out.add(line.trimEnd())
        }
        return out
    }
    /** JavaScript's split(/(\s+)/): the pieces and the whitespace runs between them */
    private fun splitKeep(s: String): List<String> { val out = ArrayList<String>(); var last = 0; for (m in WS.findAll(s)) { out.add(s.substring(last, m.range.first)); out.add(m.value); last = m.range.last + 1 }; out.add(s.substring(last)); return out }
}

/** an SVG path as absolute drawing commands: M x y, L x y, C x1 y1 x2 y2 x y, Z */
object SvgPath {
    sealed class Cmd { data class M(val x: Float, val y: Float) : Cmd(); data class L(val x: Float, val y: Float) : Cmd(); data class C(val x1: Float, val y1: Float, val x2: Float, val y2: Float, val x: Float, val y: Float) : Cmd(); object Z : Cmd() }
    private val TOKEN = Regex("[MmLlHhVvCcSsQqTtZzAa]|[-+]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][-+]?\\d+)?")

    /** parses M L H V C S Q T Z (relative and absolute); Q/T become cubic curves; arcs (A) become straight lines to their end */
    fun parse(d: String): List<Cmd> {
        val tk = TOKEN.findAll(d).map { it.value }.toList(); val out = ArrayList<Cmd>()
        var i = 0; var cmd = 'M'; var x = 0f; var y = 0f; var sx = 0f; var sy = 0f; var lcx = 0f; var lcy = 0f; var lqx = 0f; var lqy = 0f; var prev = ' '
        fun num(): Float = tk.getOrNull(i++)?.toFloatOrNull() ?: throw IllegalArgumentException("path")
        fun isNum() = i < tk.size && tk[i][0].let { !it.isLetter() }
        while (i < tk.size) {
            if (!isNum()) { cmd = tk[i++][0] } else if (cmd == 'M') cmd = 'L' else if (cmd == 'm') cmd = 'l'
            val rel = cmd.isLowerCase(); val ox = if (rel) x else 0f; val oy = if (rel) y else 0f
            when (cmd.uppercaseChar()) {
                'M' -> { x = ox + num(); y = oy + num(); sx = x; sy = y; out.add(Cmd.M(x, y)) }
                'L' -> { x = ox + num(); y = oy + num(); out.add(Cmd.L(x, y)) }
                'H' -> { x = (if (rel) x else 0f) + num(); out.add(Cmd.L(x, y)) }
                'V' -> { y = (if (rel) y else 0f) + num(); out.add(Cmd.L(x, y)) }
                'C' -> { val x1 = ox + num(); val y1 = oy + num(); val x2 = ox + num(); val y2 = oy + num(); x = ox + num(); y = oy + num(); out.add(Cmd.C(x1, y1, x2, y2, x, y)); lcx = x2; lcy = y2 }
                'S' -> { val (x1, y1) = if (prev.uppercaseChar() == 'C' || prev.uppercaseChar() == 'S') (2 * x - lcx) to (2 * y - lcy) else x to y
                    val x2 = ox + num(); val y2 = oy + num(); x = ox + num(); y = oy + num(); out.add(Cmd.C(x1, y1, x2, y2, x, y)); lcx = x2; lcy = y2 }
                'Q' -> { val qx = ox + num(); val qy = oy + num(); val ex = ox + num(); val ey = oy + num(); out.add(quad(x, y, qx, qy, ex, ey)); x = ex; y = ey; lqx = qx; lqy = qy }
                'T' -> { val (qx, qy) = if (prev.uppercaseChar() == 'Q' || prev.uppercaseChar() == 'T') (2 * x - lqx) to (2 * y - lqy) else x to y
                    val ex = ox + num(); val ey = oy + num(); out.add(quad(x, y, qx, qy, ex, ey)); x = ex; y = ey; lqx = qx; lqy = qy }
                'A' -> { num(); num(); num(); num(); num(); x = ox + num(); y = oy + num(); out.add(Cmd.L(x, y)) }
                'Z' -> { out.add(Cmd.Z); x = sx; y = sy }
                else -> throw IllegalArgumentException("path")
            }
            prev = cmd
            if (cmd.uppercaseChar() == 'Z' && isNum()) throw IllegalArgumentException("path")
        }
        return out
    }
    private fun quad(x0: Float, y0: Float, qx: Float, qy: Float, x: Float, y: Float) = Cmd.C(x0 + 2f / 3 * (qx - x0), y0 + 2f / 3 * (qy - y0), x + 2f / 3 * (qx - x), y + 2f / 3 * (qy - y), x, y)
}
