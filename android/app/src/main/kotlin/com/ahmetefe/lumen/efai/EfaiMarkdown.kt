package com.ahmetefe.lumen.efai

/**
 * Efai 2.0: answers are shown as a student reads them, never as raw markup. Models write Markdown (tables with "|", "#"
 * headings, "- " lists, ``` code), LaTeX ($x^2$, \frac{a}{b}) and sometimes HTML (<br>, <sub>). Before 2.0 all of it reached
 * the screen as typed, which users reported as confusing "|" and "<>" characters. Here an answer becomes blocks (heading,
 * paragraph, list item, quote, code, table, formula, rule); inline text keeps bold / italic / code / formulas / page citations
 * (see [EfaiFormat]). Formulas become readable Unicode (x², a⁄b → (a)/(b), √x, α, ≤ ...), HTML tags are dropped or turned into
 * what they mean, entities are decoded. web/js/efaimd.js follows the same rules for the web screen.
 */
sealed class MdBlock {
    data class Heading(val level: Int, val text: String) : MdBlock()
    data class Para(val text: String) : MdBlock()
    data class Item(val text: String, val marker: String, val depth: Int) : MdBlock()
    data class Quote(val text: String) : MdBlock()
    data class Code(val lang: String, val text: String) : MdBlock()
    data class Table(val head: List<String>, val rows: List<List<String>>) : MdBlock()
    data class Math(val text: String) : MdBlock()
    object Rule : MdBlock()
}

object EfaiMarkdown {
    private val FENCE = Regex("^\\s*(```|~~~)\\s*([\\w+#.-]*)\\s*$")
    private val HEAD = Regex("^\\s{0,3}(#{1,6})\\s+(.*?)\\s*#*\\s*$")
    private val BULLET = Regex("^(\\s*)([-*+•])\\s+(.*)$")
    private val ORDERED = Regex("^(\\s*)(\\d{1,3})[.)]\\s+(.*)$")
    private val QUOTE = Regex("^\\s*>\\s?(.*)$")
    private val RULE = Regex("^\\s*([-*_])(\\s*\\1){2,}\\s*$")
    private val TABLE_SEP = Regex("^\\s*\\|?\\s*:?-{2,}:?\\s*(\\|\\s*:?-{2,}:?\\s*)*\\|?\\s*$")
    private val DISPLAY_ONE = Regex("^\\s*(\\$\\$|\\\\\\[)(.+?)(\\$\\$|\\\\\\])\\s*$")

    /** the answer as blocks; [text] is the model's reply as it came (a half-streamed reply works too) */
    fun blocks(text: String): List<MdBlock> {
        val lines = html(text).replace("\r\n", "\n").split('\n'); val out = ArrayList<MdBlock>(); val para = StringBuilder()
        fun flush() { val t = para.toString().trim(); if (t.isNotEmpty()) out.add(MdBlock.Para(t)); para.setLength(0) }
        var i = 0
        while (i < lines.size) {
            val ln = lines[i]
            val fence = FENCE.matchEntire(ln)
            if (fence != null) {
                flush(); val close = fence.groupValues[1]; val body = StringBuilder(); i++
                while (i < lines.size && lines[i].trim() != close) { if (body.isNotEmpty()) body.append('\n'); body.append(lines[i]); i++ }
                out.add(MdBlock.Code(fence.groupValues[2], body.toString())); i++; continue
            }
            if (ln.isBlank()) { flush(); i++; continue }
            // display formula: $$ ... $$ or \[ ... \] on one line, or opened alone and closed later
            val one = DISPLAY_ONE.matchEntire(ln)
            if (one != null) { flush(); out.add(MdBlock.Math(TexText.plain(one.groupValues[2]))); i++; continue }
            run {
                val t = ln.trim()
                if (t == "$$" || t == "\\[") {
                    flush(); val close = if (t == "$$") "$$" else "\\]"; val body = StringBuilder(); i++
                    while (i < lines.size && lines[i].trim() != close) { body.append(' ').append(lines[i].trim()); i++ }
                    out.add(MdBlock.Math(TexText.plain(body.toString().trim()))); i++
                } else if (isRow(ln) && i + 1 < lines.size && TABLE_SEP.matches(lines[i + 1])) {
                    flush(); val head = cells(ln); val rows = ArrayList<List<String>>(); i += 2
                    while (i < lines.size && isRow(lines[i])) { rows.add(cells(lines[i]).let { r -> if (r.size < head.size) r + List(head.size - r.size) { "" } else r.take(head.size) }); i++ }
                    out.add(MdBlock.Table(head, rows))
                } else if (RULE.matches(ln) && para.isEmpty()) { out.add(MdBlock.Rule); i++ }
                else if (HEAD.matchEntire(ln) != null) { flush(); val m = HEAD.matchEntire(ln)!!; out.add(MdBlock.Heading(m.groupValues[1].length, m.groupValues[2])); i++ }
                else if (BULLET.matchEntire(ln) != null) { flush(); val m = BULLET.matchEntire(ln)!!; out.add(MdBlock.Item(m.groupValues[3], "•", m.groupValues[1].length / 2)); i++ }
                else if (ORDERED.matchEntire(ln) != null) { flush(); val m = ORDERED.matchEntire(ln)!!; out.add(MdBlock.Item(m.groupValues[3], m.groupValues[2] + ".", m.groupValues[1].length / 2)); i++ }
                else if (QUOTE.matchEntire(ln) != null) { flush(); out.add(MdBlock.Quote(QUOTE.matchEntire(ln)!!.groupValues[1])); i++ }
                else { if (para.isNotEmpty()) para.append('\n'); para.append(ln.trim()); i++ }
            }
        }
        flush(); return out
    }

    /** a line of a table: it has a "|" between cells (a lone "|" in a sentence is not enough: it needs two) */
    private fun isRow(s: String): Boolean { val t = s.trim(); return t.count { it == '|' } >= 2 || (t.startsWith("|") && t.length > 1) }
    private fun cells(s: String): List<String> { var t = s.trim(); if (t.startsWith("|")) t = t.drop(1); if (t.endsWith("|") && !t.endsWith("\\|")) t = t.dropLast(1)
        return t.split(Regex("(?<!\\\\)\\|")).map { it.replace("\\|", "|").trim() } }

    private val BR = Regex("<br\\s*/?>", RegexOption.IGNORE_CASE)
    private val SUP = Regex("<sup>(.*?)</sup>", RegexOption.IGNORE_CASE); private val SUB = Regex("<sub>(.*?)</sub>", RegexOption.IGNORE_CASE)
    private val BOLD_TAG = Regex("<(b|strong)>(.*?)</\\1>", RegexOption.IGNORE_CASE); private val IT_TAG = Regex("<(i|em)>(.*?)</\\1>", RegexOption.IGNORE_CASE)
    private val CODE_TAG = Regex("<code>(.*?)</code>", RegexOption.IGNORE_CASE)
    private val LI = Regex("<li>", RegexOption.IGNORE_CASE); private val BLOCK_END = Regex("</(p|div|li|tr|h[1-6])>", RegexOption.IGNORE_CASE)
    /** real HTML tags only (a letter right after "<"): "a < b" and "x<>y" in maths stay */
    private val TAG = Regex("</?[a-zA-Z][a-zA-Z0-9]*(\\s[^<>]*)?/?>")
    /** HTML the model wrote, turned into what it means; entities decoded */
    fun html(s: String): String {
        var t = BR.replace(s, "\n"); t = SUP.replace(t) { TexText.plain("^{" + it.groupValues[1] + "}") }; t = SUB.replace(t) { TexText.plain("_{" + it.groupValues[1] + "}") }
        t = BOLD_TAG.replace(t) { "**" + it.groupValues[2] + "**" }; t = IT_TAG.replace(t) { "*" + it.groupValues[2] + "*" }; t = CODE_TAG.replace(t) { "`" + it.groupValues[1] + "`" }
        t = LI.replace(t, "\n- "); t = BLOCK_END.replace(t, "\n"); t = TAG.replace(t, "")
        return t.replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ").replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&")
    }

    /** the whole answer as plain readable text (for copying): no markup, tables as lines, formulas as Unicode */
    fun plain(text: String): String = blocks(text).joinToString("\n\n") { b -> when (b) {
        is MdBlock.Heading -> inlinePlain(b.text); is MdBlock.Para -> inlinePlain(b.text); is MdBlock.Item -> "  ".repeat(b.depth) + b.marker + " " + inlinePlain(b.text)
        is MdBlock.Quote -> "“" + inlinePlain(b.text) + "”"; is MdBlock.Code -> b.text; is MdBlock.Math -> b.text; MdBlock.Rule -> "—"
        is MdBlock.Table -> (listOf(b.head) + b.rows).joinToString("\n") { r -> r.joinToString(" · ") { inlinePlain(it) } }
    } }.replace(Regex("\n{3,}(?=[•\\d ])"), "\n")
    private val INLINE_MARK = Regex("\\*\\*(.+?)\\*\\*|(?<![*\\w])\\*(?!\\s)(.+?)(?<!\\s)\\*(?![*\\w])|`([^`]+)`")
    fun inlinePlain(s: String): String = INLINE_MARK.replace(TexText.inline(s)) { it.groupValues[1].ifEmpty { it.groupValues[2].ifEmpty { it.groupValues[3] } } }
}

/** LaTeX a model writes, as readable Unicode text. Not a typesetter: it makes formulas legible without any "\" or "{}" left. */
object TexText {
    private val INLINE = Regex("\\$\\$(.+?)\\$\\$|(?<![\\\\$\\w])\\$(?!\\s)([^$\\n]+?)(?<!\\s)\\$(?!\\w)|\\\\\\((.+?)\\\\\\)|\\\\\\[(.+?)\\\\\\]")
    /** inline formulas inside a sentence ($x^2$, \(a+b\)) replaced by their readable form; money like "$5 and $10" stays */
    fun inline(s: String): String = INLINE.replace(s) { m -> val body = (1..4).map { m.groupValues[it] }.first { it.isNotEmpty() }
        if (Regex("^\\d+([.,]\\d+)?$").matches(body.trim())) m.value else plain(body) }

    private val SYM = linkedMapOf(
        "alpha" to "α", "beta" to "β", "gamma" to "γ", "delta" to "δ", "epsilon" to "ε", "varepsilon" to "ε", "zeta" to "ζ", "eta" to "η", "theta" to "θ", "vartheta" to "ϑ", "iota" to "ι", "kappa" to "κ",
        "lambda" to "λ", "mu" to "μ", "nu" to "ν", "xi" to "ξ", "pi" to "π", "rho" to "ρ", "sigma" to "σ", "tau" to "τ", "upsilon" to "υ", "phi" to "φ", "varphi" to "φ", "chi" to "χ", "psi" to "ψ", "omega" to "ω",
        "Gamma" to "Γ", "Delta" to "Δ", "Theta" to "Θ", "Lambda" to "Λ", "Xi" to "Ξ", "Pi" to "Π", "Sigma" to "Σ", "Phi" to "Φ", "Psi" to "Ψ", "Omega" to "Ω",
        "times" to "×", "cdot" to "·", "div" to "÷", "pm" to "±", "mp" to "∓", "le" to "≤", "leq" to "≤", "ge" to "≥", "geq" to "≥", "neq" to "≠", "ne" to "≠", "approx" to "≈", "sim" to "∼", "equiv" to "≡",
        "propto" to "∝", "infty" to "∞", "to" to "→", "rightarrow" to "→", "Rightarrow" to "⇒", "leftarrow" to "←", "Leftarrow" to "⇐", "leftrightarrow" to "↔", "Leftrightarrow" to "⇔", "implies" to "⇒", "iff" to "⇔",
        "sum" to "Σ", "prod" to "∏", "int" to "∫", "oint" to "∮", "partial" to "∂", "nabla" to "∇", "in" to "∈", "notin" to "∉", "subset" to "⊂", "subseteq" to "⊆", "cup" to "∪", "cap" to "∩", "emptyset" to "∅",
        "forall" to "∀", "exists" to "∃", "neg" to "¬", "land" to "∧", "lor" to "∨", "angle" to "∠", "perp" to "⊥", "parallel" to "∥", "degree" to "°", "circ" to "°", "ldots" to "…", "cdots" to "⋯", "dots" to "…",
        "hbar" to "ħ", "ell" to "ℓ", "Re" to "ℜ", "Im" to "ℑ", "prime" to "′", "langle" to "⟨", "rangle" to "⟩", "lvert" to "|", "rvert" to "|", "mid" to "|", "quad" to " ", "qquad" to "  ",
        "sin" to "sin", "cos" to "cos", "tan" to "tan", "cot" to "cot", "sec" to "sec", "csc" to "csc", "log" to "log", "ln" to "ln", "exp" to "exp", "lim" to "lim", "max" to "max", "min" to "min", "det" to "det")
    private const val SUPS = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱᵃᵇᶜᵈᵉᶠᵍʰʲᵏˡᵐᵒᵖʳˢᵗᵘᵛʷˣʸᶻ°"; private const val SUP_FROM = "0123456789+-=()niabcdefghjklmoprstuvwxyz°"
    private const val SUBS = "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ"; private const val SUB_FROM = "0123456789+-=()aehijklmnoprstuvx"
    private fun script(s: String, from: String, to: String, mark: Char): String =
        if (s.isNotEmpty() && s.all { from.indexOf(it) >= 0 }) s.map { to[from.indexOf(it)] }.joinToString("") else if (s.length == 1) "$mark$s" else "$mark($s)"

    /** the body of a formula (without $ or \[ \]) as readable text */
    fun plain(tex: String): String {
        var s = tex.trim()
        // a group {…} as written: the closing brace that matches (nested groups kept for the next pass)
        fun group(at: Int): Pair<String, Int>? { if (at >= s.length || s[at] != '{') return null; var d = 0; for (k in at until s.length) { if (s[k] == '{') d++ else if (s[k] == '}') { d--; if (d == 0) return s.substring(at + 1, k) to k + 1 } }; return null }
        fun arg(at: Int): Pair<String, Int>? { var a = at; while (a < s.length && s[a] == ' ') a++; if (a >= s.length) return null; return group(a) ?: (if (s[a] == '\\') { var e = a + 1; while (e < s.length && s[e].isLetter()) e++; if (e == a + 1 && e < s.length) e++; s.substring(a, e) to e } else s[a].toString() to a + 1) }
        val simple = Regex("^[\\p{L}\\p{N}.]+$|^[^\\s+\\-*/=]$")
        fun wrap(x: String) = if (simple.matches(x)) x else "($x)"
        repeat(8) {   // inner first: a few passes undo nesting
            val b = StringBuilder(); var k = 0; var changed = false
            while (k < s.length) {
                val c = s[k]
                if (c == '\\' && k + 1 < s.length) {
                    var e = k + 1; while (e < s.length && s[e].isLetter()) e++
                    val name = if (e == k + 1) s[k + 1].toString().also { e = k + 2 } else s.substring(k + 1, e)
                    when (name) {
                        "frac", "dfrac", "tfrac" -> { val a = arg(e); val bb = a?.let { arg(it.second) }; if (a != null && bb != null) { b.append(wrap(plain(a.first))).append('/').append(wrap(plain(bb.first))); k = bb.second; changed = true; continue } }
                        "sqrt" -> { var at = e; var n = ""; if (at < s.length && s[at] == '[') { val close = s.indexOf(']', at); if (close > 0) { n = s.substring(at + 1, close); at = close + 1 } }
                            val a = arg(at); if (a != null) { b.append(if (n.isEmpty()) "" else script(n, SUP_FROM, SUPS, '^')).append('√').append(wrap(plain(a.first))); k = a.second; changed = true; continue } }
                        "text", "mathrm", "mathbf", "mathit", "textbf", "textit", "operatorname", "mathcal", "mathbb", "boldsymbol", "vec", "hat", "bar", "overline", "underline", "mbox" -> {
                            val a = arg(e); if (a != null) { val inner = plain(a.first); b.append(when (name) { "vec" -> inner + "⃗"; "hat" -> inner + "̂"; "bar", "overline" -> inner + "̅"; else -> inner }); k = a.second; changed = true; continue } }
                        "left", "right", "big", "Big", "bigg", "Bigg", "displaystyle", "limits", "nolimits" -> { k = e; changed = true; continue }
                        ",", ";", ":", "!", " " -> { b.append(' '); k = e; changed = true; continue }
                        "{", "}", "%", "$", "#", "&", "_" -> { b.append(name); k = e; changed = true; continue }
                        "\\" -> { b.append("; "); k = e; changed = true; continue }
                    }
                    val sym = SYM[name]; b.append(sym ?: name); k = e; changed = true; continue
                }
                if ((c == '^' || c == '_') && k + 1 < s.length) {
                    val a = arg(k + 1) ?: run { b.append(c); k++; null }
                    if (a != null) { val inner = plain(a.first); b.append(if (c == '^') script(inner, SUP_FROM, SUPS, '^') else script(inner, SUB_FROM, SUBS, '_')); k = a.second; changed = true }
                    continue
                }
                b.append(c); k++
            }
            s = b.toString(); if (!changed) return@repeat
        }
        // braces only grouped things; "&" lines up columns; "~" is a space
        return s.replace("{", "").replace("}", "").replace("&", " ").replace("~", " ").replace(Regex(" {2,}"), " ").trim()
    }
}
