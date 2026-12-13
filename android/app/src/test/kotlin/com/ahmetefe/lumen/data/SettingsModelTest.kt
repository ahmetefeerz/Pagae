package com.ahmetefe.lumen.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SettingsModelTest {
    private val json = """{"lang":"tr","languages":[["en","English"],["tr","Türkçe"],["de","Deutsch"],["tr","again"],["x","bad"],["zz",""]],"preset":"ultra","cover":true,"reflect":false,"tilt":true,"shafts":true,"shaftK":0.5,"nativePdf":false,"nativePdfAvailable":true}"""
    @Test fun the_copy_is_read_carefully() {
        val s = SettingsState.parse(json); assertEquals("tr", s.lang); assertEquals(listOf("en", "tr", "de"), s.languages.map { it.first }); assertEquals("ultra", s.preset); assertFalse(s.reflect); assertTrue(s.nativePdfAvailable)
        val odd = SettingsState.parse("""{"lang":"klingon","preset":"insane","shaftK":99,"languages":"no"}"""); assertEquals("auto", odd.lang); assertEquals("auto", odd.preset); assertEquals(1.5, odd.shaftK, 1e-9); assertTrue(odd.languages.isEmpty())
        assertEquals(SettingsState(), SettingsState.parse("not json")); assertEquals(SettingsState(), SettingsState.parse(null))
    }
    @Test fun only_real_changes_are_handed_back_and_the_last_value_wins() {
        val start = SettingsState.parse(json); val ops = SettingsOps(start); var s = start; assertTrue(ops.isEmpty)
        s = ops.preset(s, "high"); s = ops.preset(s, "low"); s = ops.tilt(s, false); s = ops.tilt(s, true); s = ops.language(s, "de"); s = ops.shaftK(s, 0.83); s = ops.nativePdf(s, true)
        assertEquals("low", s.preset); assertTrue(s.tilt); assertEquals("de", s.lang); assertEquals(0.85, s.shaftK, 1e-9); assertTrue(s.nativePdf)
        val j = org.json.JSONArray(ops.json()); assertEquals(listOf("preset=low", "lang=de", "shaftK=0.85", "nativePdf=true"), (0 until j.length()).map { j.getJSONObject(it).let { o -> o.getString("k") + "=" + o.get("v") } })
        s = ops.preset(s, "ultra"); s = ops.language(s, "tr"); s = ops.shaftK(s, 0.5); s = ops.nativePdf(s, false); assertTrue("back where it started: nothing to hand back", ops.isEmpty); assertEquals("[]", ops.json())
    }
    @Test fun what_is_not_offered_cannot_be_chosen() {
        val start = SettingsState.parse(json); val ops = SettingsOps(start)
        assertEquals(start, ops.language(start, "ja")); assertEquals(start, ops.preset(start, "turbo")); assertEquals(start.copy(nativePdfAvailable = false), ops.nativePdf(start.copy(nativePdfAvailable = false), true)); assertTrue(ops.isEmpty)
        assertEquals("auto", ops.language(start, "auto").lang); assertEquals(1.5, ops.shaftK(start, 9.0).shaftK, 1e-9); assertEquals(0.1, ops.shaftK(start, -3.0).shaftK, 1e-9)
    }
    @Test fun sound_colours_and_the_tour() {
        val start = SettingsState.parse("""{"sound":false,"soundStyle":"evil","soundVol":7,"skin":{"kind":"look","id":"forest","x":1}}""")
        assertEquals(false, start.sound); assertEquals("auto", start.soundStyle); assertEquals(1.0, start.soundVol, 0.0); assertEquals("""{"kind":"look","id":"forest"}""", start.skin)
        assertEquals(SettingsState().skin, SettingsState.parse("""{"skin":{"kind":"theme","id":"x"}}""").skin)
        val ops = SettingsOps(start); var s = start
        s = ops.sound(s, true); s = ops.soundStyle(s, "crisp"); s = ops.soundStyle(s, "loud"); s = ops.soundVol(s, 0.33)
        s = ops.skin(s, org.json.JSONObject("""{"kind":"custom","id":"custom","hex":"#AABBCC"}""")); s = ops.skin(s, org.json.JSONObject("""{"kind":"custom","hex":"red"}""")); ops.tour()
        assertEquals("crisp", s.soundStyle); assertEquals(0.35, s.soundVol, 1e-9)
        val j = org.json.JSONArray(ops.json()); val m = (0 until j.length()).associate { j.getJSONObject(it).let { o -> o.getString("k") to o.get("v") } }
        assertEquals(true, m["sound"]); assertEquals("crisp", m["soundStyle"]); assertEquals(0.35, (m["soundVol"] as Number).toDouble(), 1e-9); assertEquals(true, m["tour"])
        val sk = m["skin"] as org.json.JSONObject; assertEquals("custom", sk.getString("kind")); assertEquals("#aabbcc", sk.getString("hex"))
        s = ops.skin(s, org.json.JSONObject("""{"kind":"look","id":"forest"}""")); assertTrue("back to the start colours: not sent", org.json.JSONArray(ops.json()).let { a -> (0 until a.length()).none { a.getJSONObject(it).getString("k") == "skin" } })
    }
    @Test fun open_modes_are_checked_and_the_office_choice_needs_the_editor() {
        val start = SettingsState.parse("""{"pdfMode":"weird","officeMode":"edit","officeAvailable":false}""")
        assertEquals("ask", start.pdfMode); assertEquals("edit", start.officeMode); assertEquals(false, start.officeAvailable)
        val ops = SettingsOps(start); var s = start
        s = ops.officeMode(s, "book"); assertEquals("edit", s.officeMode); assertTrue("no editor: nothing to change", ops.isEmpty)
        s = ops.pdfMode(s, "viewer"); s = ops.pdfMode(s, "nonsense"); assertEquals("viewer", s.pdfMode)
        val with = SettingsState.parse("""{"officeMode":"viewer","officeAvailable":true}""").let { it to SettingsOps(it) }
        assertEquals("book", with.second.officeMode(with.first, "book").officeMode); assertEquals("viewer", with.second.officeMode(with.first, "dance").officeMode)
        val j = org.json.JSONArray(ops.json()); assertEquals("pdfMode", j.getJSONObject(0).getString("k")); assertEquals("viewer", j.getJSONObject(0).getString("v"))
    }
}
