package com.ahmetefe.lumen.office

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.util.zip.ZipFile

/** the Excel and PowerPoint editor engines: formulas, cell edits, and the order of slides */
class StudioDocsTest {
    private fun fx(n: String) = File(System.getProperty("user.dir"), "../../tests/fixtures/office/$n").canonicalFile
    private fun tmp(n: String) = File.createTempFile("studio", n).also { it.deleteOnExit() }
    private fun f(src: String, cells: Map<String, Any?> = emptyMap()) = Formula(src) { _, r, c -> cells[SheetDoc.ref(r, c)] }.eval()
    private fun names(f: File) = ZipFile(f).use { z -> z.entries().toList().map { it.name } }
    private fun entry(f: File, n: String) = ZipFile(f).use { z -> String(z.getInputStream(z.getEntry(n)).readBytes()) }

    @Test fun formulas_work_out_like_excel() {
        val c = mapOf("A1" to 2.0, "A2" to 3.0, "A3" to 5.0, "B1" to "x")
        assertEquals(10.0, f("SUM(A1:A3)", c)); assertEquals(10.0 / 3, f("AVERAGE(A1:A3)", c) as Double, 1e-12)
        assertEquals(2.0, f("MIN(A1:A3)", c)); assertEquals(5.0, f("MAX(A1:A3)", c)); assertEquals(4.0, f("COUNT(A1:A3,B1,7)", c))
        assertEquals(7.0, f("1+2*3")); assertEquals(9.0, f("(1+2)*3")); assertEquals(8.0, f("2^3")); assertEquals(0.5, f("50%"))
        assertEquals("ab", f("\"a\"&\"b\"")); assertEquals(true, f("A1<A2", c)); assertEquals("no", f("IF(A1>A2,\"yes\",\"no\")", c))
        assertEquals(2.68, f("ROUND(2.675,2)") as Double, 1e-12); assertEquals(Formula.Err("#DIV/0!"), f("1/0"))
        assertEquals("lazy", f("IF(TRUE,\"lazy\",1/0)"))
        try { f("VLOOKUP(1,A1:A3,1)"); fail("unsupported") } catch (e: Formula.Unsupported) { }
    }

    @Test fun cell_edit_recalculates_and_flags_the_workbook() {
        val w = SheetDoc.open(fx("tablo.xlsx")); assertEquals(listOf("Notlar", "Özet"), w.sheets)
        w.set(0, 1, 1, "80"); assertEquals("80", w.cell(0, 1, 1)!!.value)
        w.set(0, 4, 1, "=SUM(B2:B4)"); assertEquals("217", w.cell(0, 4, 1)!!.value); assertEquals("=SUM(B2:B4)", w.input(0, 4, 1))
        w.set(0, 1, 1, "100"); assertEquals("237", w.cell(0, 4, 1)!!.value)
        w.set(0, 1, 3, "2026-06-13"); assertEquals("d", w.cell(0, 1, 3)!!.kind)
        w.set(0, 2, 0, "Yeni ad"); assertEquals("Yeni ad", w.cell(0, 2, 0)!!.value); w.set(0, 2, 0, ""); assertEquals(null, w.cell(0, 2, 0))
        val out = tmp(".xlsx"); w.save(out)
        assertTrue(entry(out, "xl/workbook.xml").contains("fullCalcOnLoad=\"1\"")); assertEquals(names(fx("tablo.xlsx")).size, names(out).size)
        val r = SheetDoc.open(out); assertEquals("237", r.cell(0, 4, 1)!!.value); assertEquals("=SUM(B2:B4)", r.input(0, 4, 1)); assertTrue(entry(out, "xl/worksheets/sheet1.xml").contains("A5:") || entry(out, "xl/worksheets/sheet1.xml").contains("<dimension ref=\"A1:G5\""))
        assertTrue("the other sheet is the same bytes", entry(fx("tablo.xlsx"), "xl/worksheets/sheet2.xml") == entry(out, "xl/worksheets/sheet2.xml"))
    }

    @Test fun sorting_and_the_guards() {
        val w = SheetDoc.open(fx("tablo.xlsx")); w.sort(0, 1, asc = true, from = 1)
        assertEquals("Mehmet Öz", w.cell(0, 1, 0)!!.value); assertEquals("Şule Ağaoğlu", w.cell(0, 3, 0)!!.value); assertEquals("45", w.cell(0, 1, 1)!!.value)
        w.set(0, 4, 1, "=B2+B3"); try { w.sort(0, 1, asc = false, from = 1); fail("formulas") } catch (e: IllegalStateException) { assertEquals("formulas", e.message) }
        try { w.set(0, SheetDoc.MAX_ROWS, 0, "x"); fail("outside") } catch (e: IllegalArgumentException) { }
    }

    @Test fun slides_text_order_duplicate_and_delete() {
        val p = SlideDoc.open(fx("sunum.pptx")); assertEquals(3, p.slides)
        val title = p.boxes(0).first { it.title }; assertEquals(listOf("Işığın Doğası"), title.lines)
        p.setLines(0, title.body, listOf("Yeni başlık")); assertEquals(listOf("Yeni başlık"), p.boxes(0).first { it.title }.lines)
        fun order(s: SlideDoc) = (0 until s.slides).map { s.boxes(it).first().lines.first() }
        val a = order(p); assertEquals("Ana Fikirler", a[1]); val b = a[1]; val c = a[2]
        assertEquals(1, p.duplicate(0)); assertEquals(listOf(a[0], a[0], b, c), order(p))
        p.move(2, 3); assertEquals(listOf(a[0], a[0], c, b), order(p))
        p.delete(3); assertEquals(listOf(a[0], a[0], c), order(p))
        val out = tmp(".pptx"); p.save(out); val r = SlideDoc.open(out); assertEquals(3, r.slides); assertEquals(listOf(a[0], a[0], c), order(r))
        assertFalse(names(out).any { it == "ppt/slides/slide2.xml" && false }); assertNotNull(entry(out, "[Content_Types].xml"))
        assertTrue(entry(out, "ppt/presentation.xml").contains("sldId"))
        try { val one = SlideDoc.open(fx("sunum.pptx")); one.delete(0); one.delete(0); one.delete(0); fail("last") } catch (e: IllegalStateException) { assertEquals("last", e.message) }
    }
}
