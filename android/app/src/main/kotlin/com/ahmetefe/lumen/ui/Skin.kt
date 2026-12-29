package com.ahmetefe.lumen.ui

import android.content.Context
import androidx.compose.ui.graphics.Color
import org.json.JSONObject

/**
 * The app's colours for every native screen, the same choices as the web app's skins.js: a single accent colour, a full
 * "look" (background, panels, lines, text and accent), or a custom colour. The choice is stored as the web stores it
 * ({kind, id, hex}); the web hands it over whenever it changes, and native Settings can change it too.
 */
object Skin {
    class Acc(val id: String, val name: String, val a: String, val b: String, val on: String = "#ffffff")
    class Look(val id: String, val name: String, val desc: String, val a: String, val b: String, val ui: Map<String, String>, val room: String, val on: String = "#ffffff", val light: Boolean = false, val sw: List<String>)
    private val DARK = mapOf("bg" to "#0b0c10", "panel" to "#14161d", "panel2" to "#1b1e27", "line" to "#262a35", "text" to "#f1f2f6", "dim" to "#a2a7b5")
    val ACC = listOf(
        Acc("indigo", "Indigo", "#7482f5", "#5a67d6"), Acc("rose", "Rose", "#f472b6", "#db4f95"), Acc("cherry", "Cherry", "#e5365a", "#b8203f"),
        Acc("wood", "Wood", "#c68a4e", "#9a6232"), Acc("aqua", "Aqua", "#22d3ee", "#0ea5c4", "#06222a"), Acc("floria", "Floria", "#c58bff", "#f08fc0"),
        Acc("mint", "Mint", "#34d399", "#10a875", "#052a1d"), Acc("sunset", "Sunset", "#fb923c", "#e5533d", "#2a1204"), Acc("gold", "Gold", "#eab308", "#c28f00", "#241a00"),
        Acc("sky", "Sky", "#4da3ff", "#2b7ddb"), Acc("lilac", "Lilac", "#a78bfa", "#7c5de0"), Acc("steel", "Steel", "#94a3b8", "#64748b", "#0b1018"))
    val LOOK = listOf(
        Look("mannish", "Midnight", "Deep navy and steel blue", "#4f8cff", "#2f5fc4", mapOf("bg" to "#0a0d12", "panel" to "#121821", "panel2" to "#192130", "line" to "#222c3b"), "slate", sw = listOf("#0a0d12", "#4f8cff", "#8a97a8")),
        Look("childish", "Candy", "Bright, sunny and playful", "#ff6fa8", "#ff9f1c", mapOf("bg" to "#fff6e8", "panel" to "#ffffff", "panel2" to "#ffeccf", "line" to "#f2d9b6", "text" to "#2c2150", "dim" to "#6a5d87"), "neon", light = true, sw = listOf("#fff6e8", "#ff6fa8", "#5ad1ff")),
        Look("woman", "Blossom", "Soft pink, mauve and plum", "#f08fc0", "#b58cf0", mapOf("bg" to "#150f19", "panel" to "#1f1625", "panel2" to "#2a1d32", "line" to "#3a2a44"), "rosewood", sw = listOf("#150f19", "#f08fc0", "#d9b8ff")),
        Look("forest", "Forest", "Moss, bark and calm green", "#5fcf8d", "#b08a4e", mapOf("bg" to "#0a100c", "panel" to "#121b15", "panel2" to "#192520", "line" to "#243329"), "forest", "#06220f", sw = listOf("#0a100c", "#5fcf8d", "#b08a4e")),
        Look("coffee", "Coffee", "Espresso, wood and cream", "#d29a5c", "#8d5a2b", mapOf("bg" to "#120d0a", "panel" to "#1c1511", "panel2" to "#271d17", "line" to "#3a2c22"), "walnut", "#241505", sw = listOf("#120d0a", "#d29a5c", "#f1e2c8")),
        Look("paper", "Paper", "Light, calm and ink blue", "#3b5bdb", "#2b44a8", mapOf("bg" to "#f6f2ea", "panel" to "#fffdf8", "panel2" to "#eee7d9", "line" to "#ddd3bf", "text" to "#22212a", "dim" to "#64616f"), "parchment", light = true, sw = listOf("#f6f2ea", "#3b5bdb", "#22212a")),
        Look("aurora", "Aurora", "Teal into violet, glowing", "#4de0c4", "#a78bfa", mapOf("bg" to "#080f14", "panel" to "#101b22", "panel2" to "#17262f", "line" to "#223642"), "ocean", "#04201a", sw = listOf("#080f14", "#4de0c4", "#a78bfa")),
        Look("editorial", "Editorial", "Charcoal, cream type and ink red", "#e0574a", "#b8392f", mapOf("bg" to "#111012", "panel" to "#1a191c", "panel2" to "#232126", "line" to "#33303a", "text" to "#f3eee4", "dim" to "#aaa39a"), "walnut", "#fff", sw = listOf("#111012", "#e0574a", "#f3eee4")),
        Look("ivory", "Ivory", "Warm cream pages and sepia ink", "#9a5b2e", "#7a4420", mapOf("bg" to "#f7f1e3", "panel" to "#fffaf0", "panel2" to "#efe5d0", "line" to "#e0d3b8", "text" to "#2b241c", "dim" to "#6b5f50"), "parchment", "#fff", light = true, sw = listOf("#f7f1e3", "#9a5b2e", "#2b241c")),
        Look("graphite", "Graphite", "Quiet greys for long sessions", "#a9b4c2", "#7d8898", mapOf("bg" to "#121314", "panel" to "#1b1c1e", "panel2" to "#242528", "line" to "#323438", "text" to "#eceef1", "dim" to "#9da2a9"), "slate", "#0d1015", sw = listOf("#121314", "#a9b4c2", "#5b616a")),
        Look("oceanic", "Ocean", "Deep sea blue and sea glass", "#3cc8d8", "#2a86c4", mapOf("bg" to "#06121a", "panel" to "#0d1c26", "panel2" to "#132733", "line" to "#1e3644"), "ocean", "#022028", sw = listOf("#06121a", "#3cc8d8", "#8fe3d4")),
        Look("cyber", "Cyber", "Black, magenta and acid", "#ff3df0", "#35f2ff", mapOf("bg" to "#07050d", "panel" to "#110b1d", "panel2" to "#190f2b", "line" to "#2c1b4a"), "neon", "#1a0020", sw = listOf("#07050d", "#ff3df0", "#35f2ff")))

    /** the current choice as the web stores it; the first launch gets the colourful Aurora look */
    var choice: JSONObject = JSONObject().put("kind", "look").put("id", "aurora"); private set
    var bg = c("#080f14"); private set; var panel = c("#101b22"); private set; var panel2 = c("#17262f"); private set; var line = c("#223642"); private set
    var text = c("#f1f2f6"); private set; var dim = c("#a2a7b5"); private set; var accent = c("#4de0c4"); private set; var accent2 = c("#a78bfa"); private set
    var onAccent = c("#04201a"); private set; var light = false; private set; var room: String? = "ocean"; private set
    private var loaded = false
    init { set(choice) }

    private fun c(h: String) = Color(android.graphics.Color.parseColor(h))
    private val HEX = Regex("^#[0-9a-fA-F]{6}$")
    private fun rgb(h: String) = h.substring(1).toInt(16).let { intArrayOf((it shr 16) and 255, (it shr 8) and 255, it and 255) }
    private fun lum(h: String) = rgb(h).let { (0.299 * it[0] + 0.587 * it[1] + 0.114 * it[2]) / 255 }
    fun shade(h: String, k: Double) = "#" + rgb(h).joinToString("") { "%02x".format(Math.round(it * k).toInt().coerceIn(0, 255)) }

    /** applies a choice ({kind: look|acc|custom, id, hex}); unknown ids fall back like the web (first entry) */
    fun set(o: JSONObject) {
        var ui = DARK; val a: String; val b: String; val on: String; var r: String? = null; var lt = false
        when (o.optString("kind")) {
            "look" -> { val k = LOOK.firstOrNull { it.id == o.optString("id") } ?: LOOK[0]; ui = DARK + k.ui; a = k.a; b = k.b; on = k.on; r = k.room; lt = k.light }
            "custom" -> { a = o.optString("hex").takeIf { HEX.matches(it) } ?: "#7482f5"; b = shade(a, 0.82); on = if (lum(a) > 0.62) "#10121a" else "#ffffff" }
            else -> { val k = ACC.firstOrNull { it.id == o.optString("id") } ?: ACC[0]; a = k.a; b = k.b; on = k.on }
        }
        // the web may lay the accent of a cosmic scene over the choice (skins.js, tint); the choice itself stays what it was
        val t = o.optJSONArray("tint")?.let { x -> List(x.length()) { x.optString(it) } }?.takeIf { x -> x.size == 3 && x.all { HEX.matches(it) } }
        bg = c(ui.getValue("bg")); panel = c(ui.getValue("panel")); panel2 = c(ui.getValue("panel2")); line = c(ui.getValue("line")); text = c(ui.getValue("text")); dim = c(ui.getValue("dim"))
        accent = c(t?.get(0) ?: a); accent2 = c(t?.get(1) ?: b); onAccent = c(t?.get(2) ?: on); light = lt; room = r
        choice = JSONObject().put("kind", o.optString("kind").takeIf { it in setOf("look", "acc", "custom") } ?: "acc").put("id", o.optString("id").take(20)).apply { if (o.optString("kind") == "custom") put("hex", a); if (t != null) put("tint", org.json.JSONArray(t)) }
    }
    /** reads the stored choice once per process */
    fun load(ctx: Context) { if (loaded) return; loaded = true; ctx.getSharedPreferences("skin", Context.MODE_PRIVATE).getString("choice", null)?.let { try { set(JSONObject(it)) } catch (_: Exception) { } } }
    /** applies and stores a choice (from the web or from native Settings) */
    fun save(ctx: Context, o: JSONObject) { set(o); loaded = true; ctx.getSharedPreferences("skin", Context.MODE_PRIVATE).edit().putString("choice", choice.toString()).apply() }
}
