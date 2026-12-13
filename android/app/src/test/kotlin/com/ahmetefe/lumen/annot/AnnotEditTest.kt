package com.ahmetefe.lumen.annot

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AnnotEditTest {
    private val start = JSONArray("""[{"id":"a1","page":0,"type":"hl","color":"yellow","rects":[[0.1,0.1,0.3,0.02]],"text":"x"},
        {"id":"a2","page":1,"type":"ink","tool":"pen","w":0.003,"color":"red","pts":[[0.1,0.5],[0.5,0.5]]},{"id":"a3","page":1,"type":"note","x":0.8,"y":0.2,"text":"not","color":"blue"},
        {"id":"bad","page":9,"type":"hl"},{"id":"a4","page":0,"type":"weird"}]""")
    @Test fun keeps_marks_finds_them_and_hands_back_the_net_change() {
        val e = AnnotEdit(start, 3); assertEquals(3, e.items.size)
        assertEquals("a2", e.hit(1, 0.3, 0.5, 1.4)?.optString("id")); assertEquals("a3", e.hit(1, 0.805, 0.2, 1.4)?.optString("id")); assertNull(e.hit(1, 0.3, 0.9, 1.4))
        assertEquals("a1", e.hit(0, 0.2, 0.11, 1.4)?.optString("id"))
        e.begin(); val n = e.add(JSONObject().put("page", 2).put("type", "shape").put("shape", "rect").put("a", JSONArray("[0.1,0.1]")).put("b", JSONArray("[0.4,0.3]")).put("w", 0.004).put("color", "black")); e.end()
        e.remove("a2"); e.update("a3", JSONObject().put("color", "green").put("text", "yeni"))
        val orig = start.let { a -> (0 until 3).associate { a.getJSONObject(it).getString("id") to a.getJSONObject(it) } }
        val ops = e.ops(orig.keys); assertEquals(2, ops.length()); assertEquals("add", ops.getJSONObject(0).getString("do")); assertTrue(!ops.getJSONObject(0).has("id")); assertEquals("del", ops.getJSONObject(1).getString("do"))
        val up = e.updates(orig); assertEquals(1, up.length()); assertEquals("yeni", up.getJSONObject(0).getJSONObject("patch").getString("text"))
        assertTrue(e.undo()); assertEquals("blue", e.items.first { it.optString("id") == "a3" }.optString("color"))
        assertTrue(e.undo()); assertNotNull(e.items.firstOrNull { it.optString("id") == "a2" }); assertTrue(e.undo()); assertEquals(0, e.ops(orig.keys).length())
        assertTrue(e.redo()); assertEquals(1, e.ops(orig.keys).length())
        e.remove(n.getString("id")); assertEquals("added then deleted: nothing", 0, e.ops(orig.keys).length())
        assertNotNull(e.paintable(e.items.first { it.optString("type") == "ink" }, 1.4)); assertNotNull(e.paintable(e.items.first { it.optString("type") == "hl" }, 1.4))
        val mv = e.movePatch(e.items.first { it.optString("type") == "ink" }, 0.1, 0.0)!!; assertEquals(0.2, mv.getJSONArray("pts").getJSONArray(0).getDouble(0), 1e-9)
    }
}
