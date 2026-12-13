package com.ahmetefe.lumen.office

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.util.zip.ZipFile

/** the Word editor engine on the test document: edits land in the file's own XML, the rest is copied byte for byte */
class WordDocTest {
    private fun fx(n: String) = File(System.getProperty("user.dir"), "../../tests/fixtures/office/$n").canonicalFile
    private fun tmp(n: String) = File.createTempFile("word", n).also { it.deleteOnExit() }
    private fun idx(w: WordDoc, start: String) = w.paragraphs().first { it.text.startsWith(start) }.index
    private fun bytes(f: File, name: String) = ZipFile(f).use { z -> z.getInputStream(z.getEntry(name)).readBytes() }

    @Test fun editing_text_keeps_every_other_part_and_the_look() {
        val w = WordDoc.open(fx("metin.docx")); val p = idx(w, "Fotoelektrik")
        w.set(p, runs = listOf(WordDoc.Run("Yeni cümle.", b = true)))
        val out = tmp(".docx"); w.save(out)
        val r = WordDoc.open(out); val q = r.paragraph(idx(r, "Yeni cümle")); assertEquals("Yeni cümle.", q.text); assertTrue(q.runs.single().b)
        assertEquals(w.count, r.count)
        for (name in listOf("word/styles.xml", "word/media/image1.png", "word/theme/theme1.xml", "docProps/core.xml"))
            assertTrue("$name unchanged", bytes(fx("metin.docx"), name).contentEquals(bytes(out, name)))
    }

    @Test fun replace_all_split_merge_remove_and_undo() {
        val w = WordDoc.open(fx("metin.docx")); val before = w.count; val snap = w.snapshot()
        assertTrue(w.replaceAll("ışık", "foton") >= 1)
        val a = idx(w, "Özet"); val n = w.insertAfter(a, listOf(WordDoc.Run("Eklenen")))
        assertEquals(before + 1, w.count); assertEquals("Eklenen", w.paragraph(n).text)
        val s = w.split(n, 3); assertEquals("Ekl", w.paragraph(n).text); assertEquals("enen", w.paragraph(s).text)
        val off = w.mergeUp(s); assertEquals(3, off); assertEquals("Eklenen", w.paragraph(n).text)
        assertTrue(w.remove(n)); assertEquals(before, w.count)
        w.restore(snap); assertEquals(before, w.count); assertFalse(w.paragraphs().any { it.text.contains("foton") && !it.text.contains("fotonlardan") })
    }

    @Test fun lists_and_styles_are_created_when_the_file_has_none() {
        val w = WordDoc.open(fx("metin.docx")); val p = idx(w, "Fotoelektrik")
        w.set(p, style = "h2"); assertEquals("h2", w.paragraph(p).style)
        w.set(p, list = w.listRef(ordered = true)); assertTrue(w.paragraph(p).list!!.ordered)
        w.set(p, noList = true); assertEquals(null, w.paragraph(p).list)
        val out = tmp(".docx"); w.save(out); assertEquals("h2", WordDoc.open(out).paragraph(p).style)
    }

    @Test fun paragraphs_with_pictures_are_locked() {
        val w = WordDoc.open(fx("metin.docx")); val locked = w.paragraphs().filter { it.locked }
        assertTrue("the picture paragraph is locked", locked.any { it.lockReason == "image" })
        val p = locked.first()
        try { w.set(p.index, runs = listOf(WordDoc.Run("x"))); fail("must refuse") } catch (e: IllegalStateException) { assertEquals("locked", e.message) }
    }
}

class RunEditTest {
    private fun r(t: String, b: Boolean = false) = WordDoc.Run(t, b = b)
    private fun txt(x: List<WordDoc.Run>) = x.joinToString("") { it.text }
    @Test fun typing_takes_the_look_before_it_and_keeps_the_rest() {
        val runs = listOf(r("Işık "), r("dalga", b = true), r(" gibi"))
        val a = RunEdit.edit(runs, "Işık dalgalı gibi"); assertEquals("Işık dalgalı gibi", txt(a)); assertEquals(listOf("Işık ", "dalgalı", " gibi"), a.map { it.text }); assertTrue(a[1].b)
        val b = RunEdit.edit(runs, "Işık  gibi"); assertEquals(listOf("Işık  gibi"), b.map { it.text })
        assertEquals("x", txt(RunEdit.edit(emptyList(), "x"))); assertEquals(0, RunEdit.edit(runs, "").size)
    }
    @Test fun formatting_a_range_splits_runs_and_toggles() {
        val runs = listOf(r("abcdef"))
        val a = RunEdit.format(runs, 2, 4) { it.copy(b = true) }; assertEquals(listOf("ab", "cd", "ef"), a.map { it.text }); assertEquals(listOf(false, true, false), a.map { it.b })
        assertTrue(RunEdit.all(a, 2, 4) { it.b }); assertFalse(RunEdit.all(a, 1, 4) { it.b })
        assertEquals(listOf("abcdef"), RunEdit.format(a, 2, 4) { it.copy(b = false) }.map { it.text })
    }
}
