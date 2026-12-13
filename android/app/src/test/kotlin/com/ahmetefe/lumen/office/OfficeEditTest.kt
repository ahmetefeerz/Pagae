package com.ahmetefe.lumen.office

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream

/** correcting the text of Word, PowerPoint and Excel files: what changes, what is kept byte for byte, and what stays locked */
class OfficeEditTest {
    @get:Rule val tmp = TemporaryFolder()
    private fun fx(n: String) = File(System.getProperty("user.dir"), "../../tests/fixtures/office/$n").canonicalFile
    private fun entries(f: File) = ZipFile(f).use { z -> z.entries().toList().associate { it.name to z.getInputStream(it).readBytes() } }
    /** every entry but [changed] is the same bytes as before */
    private fun sameExcept(a: File, b: File, vararg changed: String) {
        val x = entries(a); val y = entries(b); assertEquals(x.keys.toList(), y.keys.toList())
        for ((k, v) in x) if (k !in changed) assertArrayEquals("entry $k", v, y[k])
    }

    @Test fun word_paragraph_is_corrected_and_everything_else_is_kept() {
        val src = fx("metin.docx"); val e = OfficeEdit.open(src, "docx")
        assertTrue(e.items.isNotEmpty() && e.items.all { it.editable })
        val head = e.items.first { it.heading }; assertEquals("Kuantum Fiziğine Giriş", head.text.trim())
        val p = e.items.first { it.text.startsWith("Işık hem dalga") }; assertEquals("1. Dalga ve Parçacık", p.group)
        val out = tmp.newFile("out.docx"); assertEquals(1, e.save(mapOf(p.id to "Işık  hem dalga hem parçacıktır.", head.id to head.text), out))
        sameExcept(src, out, "word/document.xml")
        val again = OfficeEdit.open(out, "docx"); assertEquals(e.items.size, again.items.size)
        assertEquals("Işık  hem dalga hem parçacıktır.", again.items[p.id].text)
        for (i in e.items.indices) if (i != p.id) assertEquals(e.items[i].text, again.items[i].text)
        val d = OfficeZip(out).use { OfficeDocx.read(it) }; assertTrue(d.sections().any { it.text.contains("Işık  hem dalga hem parçacıktır.") })
    }

    @Test fun slide_text_is_corrected() {
        val src = fx("sunum.pptx"); val e = OfficeEdit.open(src, "pptx"); assertTrue(e.items.isNotEmpty())
        assertTrue(e.items.all { Regex("#\\d+").matches(it.group) }); val first = e.items.first()
        val out = tmp.newFile("out.pptx"); assertEquals(1, e.save(mapOf(first.id to "Yeni başlık"), out))
        val p = OfficeZip(out).use { OfficePptx.read(it) }; assertTrue(p.text(first.group.drop(1).toInt() - 1).contains("Yeni başlık"))
        assertEquals(e.items.size, OfficeEdit.open(out, "pptx").items.size)
    }

    @Test fun sheet_cells_keep_their_kind_and_dates_stay_locked() {
        val src = fx("tablo.xlsx"); val e = OfficeEdit.open(src, "xlsx")
        val cell = { r: String -> e.items.first { it.group == "Notlar" && it.place == r } }
        assertFalse("date", cell("D2").editable); assertFalse("date and time", cell("D4").editable); assertTrue(cell("B2").editable)
        val out = tmp.newFile("out.xlsx")
        assertEquals(4, e.save(mapOf(cell("B2").id to "81,5", cell("A2").id to "Ayşe Çelik-Yıldız", cell("E2").id to "false", cell("C3").id to "1.234,5", cell("D2").id to "x"), out))
        val x = OfficeZip(out).use { OfficeXlsx.read(it) }; val s = x.sheets[0]
        assertEquals("81.5", s.cell(1, 1)); assertEquals("Ayşe Çelik-Yıldız", s.cell(1, 0)); assertEquals("FALSE", s.cell(1, 4)); assertEquals("1234.5", s.cell(2, 2))
        assertEquals(OfficeZip(src).use { OfficeXlsx.read(it) }.sheets[0].cell(1, 3), s.cell(1, 3))
        val xml = ZipFile(out).use { z -> String(z.getInputStream(z.getEntry("xl/worksheets/sheet1.xml")).readBytes()) }
        assertTrue(xml.contains("<c r=\"B2\" t=\"n\"><v>81.5</v></c>") || xml.contains("<c r=\"B2\"><v>81.5</v></c>")); assertTrue(xml.contains("<c r=\"E2\" t=\"b\"><v>0</v></c>"))
        sameExcept(src, out, "xl/worksheets/sheet1.xml")
    }

    @Test fun formulas_errors_and_shared_strings() {
        val f = tmp.newFile("f.xlsx")
        ZipOutputStream(f.outputStream()).use { z ->
            fun put(n: String, s: String) { z.putNextEntry(ZipEntry(n)); z.write(s.toByteArray()); z.closeEntry() }
            put("[Content_Types].xml", "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"/>")
            put("xl/workbook.xml", "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"S\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>")
            put("xl/_rels/workbook.xml.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>")
            put("xl/sharedStrings.xml", "<sst xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><si><t>elma</t></si><si><r><t>ar</t></r><r><t>mut</t></r></si></sst>")
            put("xl/worksheets/sheet1.xml", "<x:worksheet xmlns:x=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><x:sheetData><x:row r=\"1\"><x:c r=\"A1\" t=\"s\"><x:v>0</x:v></x:c><x:c r=\"B1\" t=\"s\"><x:v>1</x:v></x:c><x:c r=\"C1\"><x:f>1+1</x:f><x:v>2</x:v></x:c><x:c r=\"D1\" t=\"e\"><x:v>#DIV/0!</x:v></x:c></x:row></x:sheetData></x:worksheet>")
        }
        val e = OfficeEdit.open(f, "xlsx"); assertEquals(listOf("elma", "armut", "2", "#DIV/0!"), e.items.map { it.text })
        assertEquals(listOf(true, true, false, false), e.items.map { it.editable })
        val out = tmp.newFile("o.xlsx"); assertEquals(1, e.save(mapOf(1 to "  ayva  ", 2 to "3", 3 to "0"), out))
        val xml = ZipFile(out).use { z -> String(z.getInputStream(z.getEntry("xl/worksheets/sheet1.xml")).readBytes()) }
        assertTrue(xml, xml.contains("<x:c r=\"B1\" t=\"inlineStr\"><x:is><x:t xml:space=\"preserve\">  ayva  </x:t></x:is></x:c>"))
        assertTrue(xml.contains("<x:f>1+1</x:f>") && xml.contains("#DIV/0!"))
        assertEquals("  ayva  ", OfficeEdit.open(out, "xlsx").items[1].text)
    }

    @Test fun numbers_are_read_as_the_reader_means_them() {
        assertEquals("1234.5", OfficeEdit.number("1.234,5")); assertEquals("1.5", OfficeEdit.number("1,5")); assertEquals("-3", OfficeEdit.number(" -3 "))
        assertEquals("100", OfficeEdit.number("1e2")); assertEquals("0.25", OfficeEdit.number("0.250"))
        assertNull(OfficeEdit.number("12a")); assertNull(OfficeEdit.number("1.2.3")); assertEquals("1234567", OfficeEdit.number("1.234.567")); assertEquals("1.234", OfficeEdit.number("1.234")); assertNull(OfficeEdit.number("")); assertNull(OfficeEdit.number("1.2.3"))
    }

    @Test fun unchanged_and_unknown_items_change_nothing() {
        val src = fx("metin.docx"); val e = OfficeEdit.open(src, "docx"); val out = tmp.newFile("same.docx")
        assertEquals(0, e.save(mapOf(0 to e.items[0].text, 99999 to "x"), out)); sameExcept(src, out)
    }
}
