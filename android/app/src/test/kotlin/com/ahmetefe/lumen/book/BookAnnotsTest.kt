package com.ahmetefe.lumen.book

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BookAnnotsTest {
    @Test fun the_readers_marks_are_read_page_by_page() {
        val m = Annot.parse("""[
          {"p":1,"k":"hl","c":"#86efac","r":[[0.1,0.2,0.5,0.03],[0.1,0.24,0.3,0.03]]},
          {"p":1,"k":"ul","c":"#f87171","r":[[0.2,0.5,0.4,0.03]]},
          {"p":2,"k":"path","c":"#93c5fd","d":"M100 200 L300 400 Q350 450 400 400","w":3.5,"op":0.38,"cap":"butt","dash":"10.5 8.4","hi":true},
          {"p":0,"k":"pin","c":"#fde047","x":0.5,"y":0.25}
        ]""", 3)
        assertEquals(setOf(0, 1, 2), m.keys); val hl = m.getValue(1)[0] as Annot.Boxes; assertEquals("hl", hl.kind); assertEquals(0xFF86EFAC.toInt(), hl.color); assertEquals(2, hl.rects.size); assertEquals("ul", (m.getValue(1)[1] as Annot.Boxes).kind)
        val s = m.getValue(2)[0] as Annot.Stroke; assertEquals(3.5f, s.width, 1e-6f); assertEquals(0.38f, s.opacity, 1e-6f); assertTrue(s.marker); assertTrue(!s.round); assertEquals(listOf(10.5f, 8.4f), s.dash!!.toList())
        val p = m.getValue(0)[0] as Annot.Pin; assertEquals(0.5f, p.x, 1e-6f)
    }
    @Test fun odd_entries_are_skipped_not_trusted() {
        val m = Annot.parse("""[
          {"p":9,"k":"hl","r":[[0.1,0.1,0.1,0.1]]}, {"p":0,"k":"hl","r":[[0.1,0.1,-0.2,0.1],[5,5,1,1],["a"]]}, {"p":0,"k":"hl"},
          {"p":0,"k":"path","d":"M0 0 L1 1 <script>","w":2}, {"p":0,"k":"path","d":"M0 0 L9 9","w":-1}, {"p":0,"k":"path","d":"","w":2},
          {"p":0,"k":"pin","x":"left","y":0.2}, {"p":0,"k":"video"}, 7, null,
          {"p":0,"k":"st","c":"not a colour","r":[[0.1,0.1,0.2,0.02]]}
        ]""", 2)
        assertEquals(setOf(0), m.keys); assertEquals(1, m.getValue(0).size); val st = m.getValue(0)[0] as Annot.Boxes; assertEquals("st", st.kind); assertEquals("an unknown colour falls back to yellow", 0xFFFDE047.toInt(), st.color)
        assertTrue(Annot.parse("{}", 5).isEmpty()); assertTrue(Annot.parse(null, 5).isEmpty()); assertTrue(Annot.parse("[", 5).isEmpty())
        assertNull(Annot.color("#12345")); assertEquals(0xFF123456.toInt(), Annot.color("123456"))
    }
}
