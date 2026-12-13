package com.ahmetefe.lumen.efai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EfaiMarkdownTest {
    @Test fun tableBecomesGridWithoutPipes() {
        val b = EfaiMarkdown.blocks("Özet:\n\n| Terim | Anlam |\n|---|:---:|\n| a | b |\n| c |\n\nSon.")
        val t = b.filterIsInstance<MdBlock.Table>().single()
        assertEquals(listOf("Terim", "Anlam"), t.head)
        assertEquals(listOf(listOf("a", "b"), listOf("c", "")), t.rows)
        assertFalse(EfaiMarkdown.plain("| A | B |\n|---|---|\n| 1 | 2 |").contains("|"))
    }

    @Test fun headingsListsQuotesCode() {
        val b = EfaiMarkdown.blocks("## Başlık\n- bir\n  - iki\n1. üç\n> alıntı\n```kotlin\nval x = 1 | 2\n```\n---")
        assertEquals(MdBlock.Heading(2, "Başlık"), b[0])
        assertEquals(MdBlock.Item("bir", "•", 0), b[1]); assertEquals(MdBlock.Item("iki", "•", 1), b[2])
        assertEquals(MdBlock.Item("üç", "1.", 0), b[3]); assertEquals(MdBlock.Quote("alıntı"), b[4])
        assertEquals(MdBlock.Code("kotlin", "val x = 1 | 2"), b[5]); assertEquals(MdBlock.Rule, b[6])
    }

    @Test fun htmlTagsAndEntitiesCleaned() {
        val s = EfaiMarkdown.plain("H<sub>2</sub>O ve x<sup>2</sup><br>a &lt; b &amp; <b>kalın</b> <span class=\"x\">yazı</span>")
        assertFalse(s.contains("<sub>")); assertFalse(s.contains("<span")); assertFalse(s.contains("&lt;"))
        assertTrue(s, s.contains("H₂O")); assertTrue(s, s.contains("x²")); assertTrue(s, s.contains("a < b & kalın yazı"))
    }

    @Test fun mathIsReadable() {
        assertEquals("(a+b)/2", TexText.plain("\\frac{a+b}{2}"))
        assertEquals("x² + y²", TexText.plain("x^2 + y^2"))
        assertEquals("√(x+1)", TexText.plain("\\sqrt{x+1}"))
        assertEquals("α ≤ β × π", TexText.plain("\\alpha \\le \\beta \\times \\pi"))
        assertEquals("aₙ", TexText.plain("a_n"))
        assertEquals("Alan = πr²", TexText.inline("Alan = \$\\pi r^2\$").replace(" r", "r"))
        assertEquals("Fiyat \$5 ve \$10", TexText.inline("Fiyat \$5 ve \$10"))
        val d = EfaiMarkdown.blocks("Formül:\n\$\$E = mc^2\$\$")
        assertEquals(MdBlock.Math("E = mc²"), d.last())
        val multi = EfaiMarkdown.blocks("\\[\n\\sum_{i=1}^{n} i\n\\]")
        assertTrue(multi.single() is MdBlock.Math); assertFalse((multi.single() as MdBlock.Math).text.contains("\\"))
    }

    @Test fun lonePipeInSentenceIsNotTable() {
        val b = EfaiMarkdown.blocks("x | y koşulu doğrudur.")
        assertEquals(listOf(MdBlock.Para("x | y koşulu doğrudur.")), b)
        assertEquals("a < b", EfaiMarkdown.html("a < b"))
    }

    @Test fun halfStreamedFenceStillCode() {
        val b = EfaiMarkdown.blocks("Kod:\n```py\nprint(1)")
        assertEquals(MdBlock.Code("py", "print(1)"), b.last())
    }

    @Test fun inlinePlainStripsMarks() {
        assertEquals("kalın italik kod", EfaiMarkdown.inlinePlain("**kalın** *italik* `kod`"))
    }
}

class EfaiAnswerLangTest {
    @Test fun answerLanguageIsItsOwnSetting() {
        assertEquals("Answer in German (Deutsch).", EfaiAsk.langLine("What is this?", "de"))
        assertEquals("Answer in Japanese (日本語).", EfaiAsk.langLine("Bu nedir", "ja"))
        assertEquals("Answer in Korean (한국어).", EfaiAsk.langLine("x", "ui", "ko"))
        assertTrue(EfaiAsk.langLine("Bu kitapta ışık ne anlatılıyor?", "auto").contains("Turkish"))
        assertEquals(13, EfaiAsk.ANS.size)
    }
}
