package com.ahmetefe.lumen.data

import org.json.JSONArray
import org.json.JSONObject

/**
 * The settings the native settings screen shows: a copy of what the web app has right now. Changes are recorded as
 * "this setting should be this value" and handed back when the screen closes; the web app, which still owns the settings,
 * applies them. Reading the copy trusts nothing: unknown values fall back to safe ones.
 */
data class SettingsState(
    val lang: String = "auto", val languages: List<Pair<String, String>> = emptyList(),
    val preset: String = "auto", val cover: Boolean = true, val reflect: Boolean = true, val tilt: Boolean = true,
    val shafts: Boolean = true, val shaftK: Double = 0.5, val nativePdf: Boolean = false, val nativePdfAvailable: Boolean = false,
    /** the page-turn sound */
    val sound: Boolean = true, val soundStyle: String = "auto", val soundVol: Double = 0.7,
    /** the colours ({kind: look|acc|custom, id, hex}, as the web stores them) */
    val skin: String = "{\"kind\":\"look\",\"id\":\"aurora\"}",
    /** how books open: PDFs (ask|book|viewer) and Word, Excel, PowerPoint (ask|edit|book|viewer, only where the editor exists) */
    val pdfMode: String = "ask", val officeMode: String = "ask", val officeAvailable: Boolean = false,
) {
    companion object {
        val PRESETS = listOf("auto", "low", "normal", "high", "ultra", "lite")
        val SOUND_STYLES = listOf("auto", "soft", "crisp", "heavy")
        val PDF_MODES = listOf("ask", "book", "viewer")
        val OFFICE_MODES = listOf("ask", "edit", "book", "viewer")
        fun parse(json: String?): SettingsState {
            val o = try { JSONObject(json ?: "") } catch (_: Exception) { return SettingsState() }
            val langs = ArrayList<Pair<String, String>>(); o.optJSONArray("languages")?.let { a -> for (i in 0 until minOf(a.length(), 40)) { val p = a.optJSONArray(i) ?: continue; val c = p.optString(0); val n = p.optString(1).take(40)
                if (Regex("[a-z]{2,3}").matches(c) && n.isNotBlank() && langs.none { it.first == c }) langs.add(c to n) } }
            val lang = o.optString("lang", "auto").let { if (it == "auto" || langs.any { l -> l.first == it }) it else "auto" }
            val k = o.optDouble("shaftK", 0.5)
            val vol = o.optDouble("soundVol", 0.7); val sk = o.optJSONObject("skin")?.let { j -> JSONObject().put("kind", j.optString("kind")).put("id", j.optString("id").take(20)).apply { if (j.has("hex")) put("hex", j.optString("hex").take(7)) } }
            return SettingsState(lang, langs, o.optString("preset", "auto").let { if (it in PRESETS) it else "auto" }, o.optBoolean("cover", true), o.optBoolean("reflect", true), o.optBoolean("tilt", true),
                o.optBoolean("shafts", true), if (k.isNaN()) 0.5 else k.coerceIn(0.1, 1.5), o.optBoolean("nativePdf", false), o.optBoolean("nativePdfAvailable", false),
                o.optBoolean("sound", true), o.optString("soundStyle", "auto").let { if (it in SOUND_STYLES) it else "auto" }, if (vol.isNaN()) 0.7 else vol.coerceIn(0.0, 1.0),
                sk?.takeIf { it.optString("kind") in setOf("look", "acc", "custom") }?.toString() ?: SettingsState().skin,
                o.optString("pdfMode", "ask").let { if (it in PDF_MODES) it else "ask" }, o.optString("officeMode", "ask").let { if (it in OFFICE_MODES) it else "ask" }, o.optBoolean("officeAvailable", false))
        }
    }
}

/** What was changed on the settings screen: the last value per setting wins, and only real changes are kept. */
class SettingsOps(private val start: SettingsState) {
    private val changed = LinkedHashMap<String, Any>()
    val isEmpty get() = changed.isEmpty()
    private fun put(key: String, value: Any, was: Any) { if (value == was) changed.remove(key) else changed[key] = value }
    fun language(s: SettingsState, code: String): SettingsState { if (code != "auto" && s.languages.none { it.first == code }) return s; put("lang", code, start.lang); return s.copy(lang = code) }
    fun preset(s: SettingsState, p: String): SettingsState { if (p !in SettingsState.PRESETS) return s; put("preset", p, start.preset); return s.copy(preset = p) }
    fun cover(s: SettingsState, on: Boolean): SettingsState { put("cover", on, start.cover); return s.copy(cover = on) }
    fun reflect(s: SettingsState, on: Boolean): SettingsState { put("reflect", on, start.reflect); return s.copy(reflect = on) }
    fun tilt(s: SettingsState, on: Boolean): SettingsState { put("tilt", on, start.tilt); return s.copy(tilt = on) }
    fun shafts(s: SettingsState, on: Boolean): SettingsState { put("shafts", on, start.shafts); return s.copy(shafts = on) }
    /** strength in steps of 5 %, 10 % .. 150 % */
    fun shaftK(s: SettingsState, k: Double): SettingsState { val v = (Math.round(k.coerceIn(0.1, 1.5) * 20) / 20.0); put("shaftK", v, Math.round(start.shaftK * 20) / 20.0); return s.copy(shaftK = v) }
    fun nativePdf(s: SettingsState, on: Boolean): SettingsState { if (!s.nativePdfAvailable) return s; put("nativePdf", on, start.nativePdf); return s.copy(nativePdf = on) }
    fun sound(s: SettingsState, on: Boolean): SettingsState { put("sound", on, start.sound); return s.copy(sound = on) }
    fun soundStyle(s: SettingsState, v: String): SettingsState { if (v !in SettingsState.SOUND_STYLES) return s; put("soundStyle", v, start.soundStyle); return s.copy(soundStyle = v) }
    fun pdfMode(s: SettingsState, v: String): SettingsState { if (v !in SettingsState.PDF_MODES) return s; put("pdfMode", v, start.pdfMode); return s.copy(pdfMode = v) }
    fun officeMode(s: SettingsState, v: String): SettingsState { if (v !in SettingsState.OFFICE_MODES || !s.officeAvailable) return s; put("officeMode", v, start.officeMode); return s.copy(officeMode = v) }
    /** volume in steps of 5 % */
    fun soundVol(s: SettingsState, v: Double): SettingsState { val x = Math.round(v.coerceIn(0.0, 1.0) * 20) / 20.0; put("soundVol", x, Math.round(start.soundVol * 20) / 20.0); return s.copy(soundVol = x) }
    /** a colour choice ({kind, id, hex}); stored as a JSON string so equal choices compare equal */
    fun skin(s: SettingsState, o: JSONObject): SettingsState { val kind = o.optString("kind"); if (kind !in setOf("look", "acc", "custom")) return s
        if (kind == "custom" && !Regex("^#[0-9a-fA-F]{6}$").matches(o.optString("hex"))) return s
        val v = JSONObject().put("kind", kind).put("id", o.optString("id").take(20)).apply { if (kind == "custom") put("hex", o.optString("hex").lowercase()) }.toString(); put("skin", v, start.skin); return s.copy(skin = v) }
    /** "show the tour again" (an action, not a value) */
    fun tour() { changed["tour"] = true }
    fun json(): String { val a = JSONArray(); for ((k, v) in changed) a.put(JSONObject().put("k", k).put("v", if (k == "skin") JSONObject(v as String) else v)); return a.toString() }
}
