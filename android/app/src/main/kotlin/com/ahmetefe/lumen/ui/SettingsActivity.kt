package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.focusable
import androidx.compose.ui.focus.focusRequester
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.data.SettingsOps
import com.ahmetefe.lumen.data.SettingsState
import java.util.Locale
import kotlin.math.roundToInt

/**
 * The native settings screen (Jetpack Compose): language, graphics preset, the book's cover, reflection, the light that
 * follows the phone, light shafts and their strength, and the native PDF engine. It shows a copy of the web app's settings
 * and hands the changes back when it closes; the web app applies them.
 */
class SettingsActivity : ComponentActivity() {
    private var ops: SettingsOps? = null
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang
        if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val start = SettingsState.parse(state?.getString("start") ?: pendingState); startJson = state?.getString("start") ?: pendingState; val o = SettingsOps(start); ops = o
        setContent { PagaeTheme { SettingsScreen(start, o, onBack = { finish() }) } }
    }
    private var startJson: String? = null
    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); out.putString("start", startJson) }
    override fun finish() { val o = ops; setResult(RESULT_OK, Intent().apply { if (o != null && !o.isEmpty) putExtra("ops", o.json()) }); super.finish() }
    companion object { @Volatile var pendingLang: String? = null; @Volatile var pendingState: String? = null }
}

private val Bg get() = Skin.bg; private val Line get() = Skin.line; private val Panel get() = Skin.panel; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent

@Composable
fun SettingsScreen(start: SettingsState, ops: SettingsOps, onBack: () -> Unit) {
    var s by remember { mutableStateOf(start) }; var skinVer by remember { mutableStateOf(0) }
    val chip = FilterChipDefaults.filterChipColors(containerColor = Panel, labelColor = Dim, selectedContainerColor = Accent.copy(alpha = 0.25f), selectedLabelColor = TextC)
    @Composable fun section(title: String) = Text(title, color = Dim, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 22.dp, bottom = 8.dp).semantics { heading() })
    @Composable fun toggle(title: String, note: String?, on: Boolean, enabled: Boolean = true, set: (Boolean) -> Unit) =
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(14.dp)).background(Panel).alpha(if (enabled) 1f else 0.5f)
            .toggleable(value = on, enabled = enabled, role = Role.Switch, onValueChange = set).padding(horizontal = 16.dp, vertical = 12.dp)) {
            Column(Modifier.weight(1f).padding(end = 12.dp)) { Text(title, color = TextC, fontSize = 16.sp); if (note != null) Text(note, color = Dim, fontSize = 13.sp, lineHeight = 17.sp) }
            Switch(checked = on, onCheckedChange = null, enabled = enabled, colors = SwitchDefaults.colors(checkedTrackColor = Accent, checkedThumbColor = Color.White))
        }
    // focus rests on the screen itself: otherwise the first chip takes it and the list opens scrolled away from its title
    val rest = remember { androidx.compose.ui.focus.FocusRequester() }; val scroll = rememberScrollState()
    androidx.compose.runtime.LaunchedEffect(Unit) { runCatching { rest.requestFocus() }; scroll.scrollTo(0) }
    androidx.compose.runtime.key(skinVer) { Surface(color = Bg, modifier = Modifier.fillMaxSize().focusRequester(rest).focusable()) {
        Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp).verticalScroll(scroll)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Text(stringResource(R.string.set_title), color = TextC, fontSize = 26.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
                TextButton(onClick = onBack) { Text(stringResource(R.string.lib_back)) }
            }
            Text(stringResource(R.string.set_preview), color = Dim, fontSize = 13.sp)

            section(stringResource(R.string.set_language))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                FilterChip(selected = s.lang == "auto", onClick = { s = ops.language(s, "auto") }, label = { Text(stringResource(R.string.set_automatic)) }, colors = chip)
                for ((code, name) in s.languages) FilterChip(selected = s.lang == code, onClick = { s = ops.language(s, code) }, label = { Text(name) }, colors = chip)
            }

            section(stringResource(R.string.set_graphics))
            val names = mapOf("auto" to stringResource(R.string.set_automatic), "low" to stringResource(R.string.set_q_low), "normal" to stringResource(R.string.set_q_normal), "high" to stringResource(R.string.set_q_high), "ultra" to "Ultra", "lite" to "Lite")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                for (p in SettingsState.PRESETS) FilterChip(selected = s.preset == p, onClick = { s = ops.preset(s, p) }, label = { Text(names.getValue(p)) }, colors = chip)
            }

            section(stringResource(R.string.set_book))
            toggle(stringResource(R.string.set_cover), stringResource(R.string.set_cover_note), s.cover) { s = ops.cover(s, it) }
            toggle(stringResource(R.string.set_reflect), null, s.reflect) { s = ops.reflect(s, it) }
            toggle(stringResource(R.string.set_tilt), stringResource(R.string.set_tilt_note), s.tilt) { s = ops.tilt(s, it) }
            toggle(stringResource(R.string.set_shafts), stringResource(R.string.set_shafts_note), s.shafts, enabled = s.tilt) { s = ops.shafts(s, it) }
            val live = s.tilt && s.shafts; val pct = (s.shaftK * 100).roundToInt(); val strength = stringResource(R.string.set_strength)
            Column(Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(14.dp)).background(Panel).alpha(if (live) 1f else 0.5f).padding(horizontal = 16.dp, vertical = 10.dp)) {
                Row { Text(strength, color = TextC, fontSize = 16.sp, modifier = Modifier.weight(1f)); Text("$pct%", color = Dim, fontSize = 15.sp) }
                Slider(value = s.shaftK.toFloat(), onValueChange = { s = ops.shaftK(s, it.toDouble()) }, valueRange = 0.1f..1.5f, steps = 27, enabled = live,
                    colors = SliderDefaults.colors(thumbColor = Accent, activeTrackColor = Accent, inactiveTrackColor = Color.White.copy(alpha = 0.14f), activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
                    modifier = Modifier.semantics { contentDescription = "$strength $pct%" })
            }

            section(stringResource(R.string.set_look))
            val ctx = androidx.compose.ui.platform.LocalContext.current; val cur = remember(s.skin) { org.json.JSONObject(s.skin) }
            fun pickSkin(o: org.json.JSONObject) { s = ops.skin(s, o); Skin.save(ctx, o); skinVer++ }
            Text(stringResource(R.string.set_accent), color = TextC, fontSize = 15.sp, modifier = Modifier.padding(bottom = 6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState()).padding(bottom = 6.dp)) {
                for (a in Skin.ACC) { val on = cur.optString("kind") == "acc" && cur.optString("id") == a.id
                    Box(Modifier.size(36.dp).clip(RoundedCornerShape(18.dp)).background(androidx.compose.ui.graphics.Brush.linearGradient(listOf(Color(android.graphics.Color.parseColor(a.a)), Color(android.graphics.Color.parseColor(a.b)))))
                        .border(if (on) 3.dp else 0.dp, TextC, RoundedCornerShape(18.dp)).clickable(role = Role.RadioButton, onClickLabel = a.name) { pickSkin(org.json.JSONObject().put("kind", "acc").put("id", a.id)) }.semantics { contentDescription = a.name }) }
            }
            run { val hue = remember(s.skin) { if (cur.optString("kind") == "custom") FloatArray(3).also { android.graphics.Color.colorToHSV(android.graphics.Color.parseColor(cur.optString("hex", "#7482f5")), it) }[0] else 230f }
                var h by remember(s.skin) { mutableStateOf(hue) }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(14.dp)).background(Panel).padding(horizontal = 16.dp, vertical = 6.dp)) {
                    Text(stringResource(R.string.set_custom), color = TextC, fontSize = 15.sp, modifier = Modifier.padding(end = 12.dp))
                    val hex = "#%06x".format(android.graphics.Color.HSVToColor(floatArrayOf(h, 0.62f, 0.95f)) and 0xFFFFFF)
                    Slider(value = h, onValueChange = { h = it }, onValueChangeFinished = { pickSkin(org.json.JSONObject().put("kind", "custom").put("id", "custom").put("hex", hex)) }, valueRange = 0f..359f, modifier = Modifier.weight(1f),
                        colors = SliderDefaults.colors(thumbColor = Color(android.graphics.Color.parseColor(hex)), activeTrackColor = Color(android.graphics.Color.parseColor(hex)), inactiveTrackColor = Color.White.copy(alpha = 0.14f)))
                } }
            Text(stringResource(R.string.set_looks), color = TextC, fontSize = 15.sp, modifier = Modifier.padding(top = 4.dp, bottom = 6.dp))
            val lookNames = mapOf("mannish" to (R.string.lk_mannish to R.string.lk_mannish_d), "childish" to (R.string.lk_childish to R.string.lk_childish_d), "woman" to (R.string.lk_woman to R.string.lk_woman_d), "forest" to (R.string.lk_forest to R.string.lk_forest_d),
                "coffee" to (R.string.lk_coffee to R.string.lk_coffee_d), "paper" to (R.string.lk_paper to R.string.lk_paper_d), "aurora" to (R.string.lk_aurora to R.string.lk_aurora_d), "cyber" to (R.string.lk_cyber to R.string.lk_cyber_d))
            for (k in Skin.LOOK) { val on = cur.optString("kind") == "look" && cur.optString("id") == k.id; val (n, d) = lookNames.getValue(k.id)
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(14.dp)).background(Panel).border(if (on) 2.dp else 0.dp, Accent, RoundedCornerShape(14.dp))
                    .clickable(role = Role.RadioButton) { pickSkin(org.json.JSONObject().put("kind", "look").put("id", k.id)) }.padding(horizontal = 14.dp, vertical = 10.dp)) {
                    Row(Modifier.padding(end = 12.dp)) { for (c in k.sw) Box(Modifier.size(18.dp).clip(RoundedCornerShape(9.dp)).background(Color(android.graphics.Color.parseColor(c))).border(1.dp, Line, RoundedCornerShape(9.dp))) }
                    Column(Modifier.weight(1f)) { Text(stringResource(n), color = TextC, fontSize = 15.sp); Text(stringResource(d), color = Dim, fontSize = 12.sp) }
                    if (on) Text("✓", color = Accent, fontSize = 18.sp) }
            }

            section(stringResource(R.string.set_sound))
            toggle(stringResource(R.string.set_sound_on), stringResource(R.string.set_sound_note), s.sound) { s = ops.sound(s, it); if (it) com.ahmetefe.lumen.book.PageSound.play(true, s.soundStyle, s.soundVol, 0.42, true, false, 0.6) }
            Text(stringResource(R.string.set_sound_style), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(bottom = 6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState()).alpha(if (s.sound) 1f else 0.5f)) {
                for ((v, id) in listOf("auto" to R.string.set_s_auto, "soft" to R.string.set_s_soft, "crisp" to R.string.set_s_crisp, "heavy" to R.string.set_s_heavy))
                    FilterChip(selected = s.soundStyle == v, enabled = s.sound, onClick = { s = ops.soundStyle(s, v); com.ahmetefe.lumen.book.PageSound.play(true, v, s.soundVol, 0.42, true, false, 0.6) }, label = { Text(stringResource(id)) }, colors = chip) }
            run { val vp = (s.soundVol * 100).roundToInt(); val vl = stringResource(R.string.set_volume)
                Column(Modifier.fillMaxWidth().padding(vertical = 8.dp).clip(RoundedCornerShape(14.dp)).background(Panel).alpha(if (s.sound) 1f else 0.5f).padding(horizontal = 16.dp, vertical = 10.dp)) {
                    Row { Text(vl, color = TextC, fontSize = 16.sp, modifier = Modifier.weight(1f)); Text("$vp%", color = Dim, fontSize = 15.sp) }
                    Slider(value = s.soundVol.toFloat(), onValueChange = { s = ops.soundVol(s, it.toDouble()) }, onValueChangeFinished = { com.ahmetefe.lumen.book.PageSound.play(true, s.soundStyle, s.soundVol, 0.42, true, false, 0.6) }, valueRange = 0f..1f, enabled = s.sound,
                        colors = SliderDefaults.colors(thumbColor = Accent, activeTrackColor = Accent, inactiveTrackColor = Color.White.copy(alpha = 0.14f)), modifier = Modifier.semantics { contentDescription = "$vl $vp%" }) } }

            section(stringResource(R.string.set_open))
            Text(stringResource(R.string.set_open_pdf), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(bottom = 6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                for ((v, id) in listOf("ask" to R.string.set_m_ask, "book" to R.string.set_m_book, "viewer" to R.string.set_m_viewer))
                    FilterChip(selected = s.pdfMode == v, onClick = { s = ops.pdfMode(s, v) }, label = { Text(stringResource(id)) }, colors = chip) }
            if (s.officeAvailable) {
                Text(stringResource(R.string.set_open_office), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 10.dp, bottom = 6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                    for ((v, id) in listOf("ask" to R.string.set_m_ask, "edit" to R.string.set_m_edit, "book" to R.string.set_m_book, "viewer" to R.string.set_m_viewer))
                        FilterChip(selected = s.officeMode == v, onClick = { s = ops.officeMode(s, v) }, label = { Text(stringResource(id)) }, colors = chip) }
            }

            section(stringResource(R.string.set_engine))
            toggle(stringResource(R.string.set_native_pdf), stringResource(if (s.nativePdfAvailable) R.string.set_native_pdf_note else R.string.set_native_pdf_off), s.nativePdf, enabled = s.nativePdfAvailable) { s = ops.nativePdf(s, it) }
            var tourAsked by remember { mutableStateOf(false) }
            Column(Modifier.fillMaxWidth().padding(top = 14.dp).clip(RoundedCornerShape(14.dp)).background(Panel).clickable(role = Role.Button) { ops.tour(); tourAsked = true; onBack() }.padding(horizontal = 16.dp, vertical = 12.dp)) {
                Text(stringResource(R.string.set_tour), color = if (tourAsked) Dim else Accent, fontSize = 16.sp); Text(stringResource(R.string.set_tour_note), color = Dim, fontSize = 13.sp) }
            Text("", modifier = Modifier.padding(bottom = 24.dp))
        }
    }
    }
}
