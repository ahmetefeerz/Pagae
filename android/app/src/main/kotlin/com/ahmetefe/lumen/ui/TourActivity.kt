package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.geometry.Offset
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.R
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import kotlin.math.abs

/**
 * The welcome, native (the web's onboard.js). At the first start four pages: hello and the language, read, understand, create.
 * From Settings and the profile the full tour ([full]): a choice of the features you care about, one page per chosen feature with
 * its drawing, and a last page. Swipe or use the buttons; skippable at any time. Back: {how: done|skip|guide, features}.
 */
class TourActivity : ComponentActivity() {
    private var how = "skip"; private var picked: Set<String> = FEATURES.map { it.id }.toSet()
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        // the window keeps the phone's direction; the tour follows the language picked on its first page
        val dir = if (resources.configuration.layoutDirection == android.view.View.LAYOUT_DIRECTION_RTL) LayoutDirection.Rtl else LayoutDirection.Ltr
        setContent { PagaeTheme { CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides dir) { TourScreen(onPicked = { picked = it }, onEnd = { h -> how = h; finish() }, lang = pendingLang ?: Locale.getDefault().language,
            onLang = { c -> if (c != pendingLang) { pendingLang = c; chosen = c; recreate() } }) } } }
    }
    override fun finish() { stash = JSONObject().put("how", how).put("lang", chosen ?: "").put("features", JSONArray(FEATURES.map { it.id }.filter { it in picked })).toString(); chosen = null; setResult(RESULT_OK); super.finish() }
    companion object {
        /** the full tour instead of the four welcome pages */
        @Volatile var full = false
        @Volatile var pendingLang: String? = null; @Volatile var stash: String? = null; @Volatile private var chosen: String? = null
        /** the app's 13 languages, each named in itself */
        val LANGS = listOf("en" to "English", "tr" to "Türkçe", "de" to "Deutsch", "fr" to "Français", "es" to "Español", "pt" to "Português", "it" to "Italiano",
            "ru" to "Русский", "ar" to "العربية", "zh" to "中文", "ja" to "日本語", "ko" to "한국어", "hi" to "हिन्दी")
        class Feature(val id: String, val title: Int, val text: Int)
        /** the pages of the short welcome after the hello; the ids are those of the drawings */
        val WELCOME = listOf(Feature("read", R.string.tw_read_t, R.string.tw_read_d), Feature("efai", R.string.tw_efai_t, R.string.tw_efai_d), Feature("create", R.string.tw_create_t, R.string.tw_create_d))
        val FEATURES = listOf(
            Feature("book", R.string.tr_book_t, R.string.tr_book_d), Feature("efai", R.string.tr_efai_t, R.string.tr_efai_d),
            Feature("study", R.string.tr_study_t, R.string.tr_study_d), Feature("viewer", R.string.tr_viewer_t, R.string.tr_viewer_d),
            Feature("office", R.string.tr_office_t, R.string.tr_office_d), Feature("editor", R.string.tr_editor_t, R.string.tr_editor_d),
            Feature("custom", R.string.tr_custom_t, R.string.tr_custom_d), Feature("notes", R.string.tr_notes_t, R.string.tr_notes_d))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TourScreen(onPicked: (Set<String>) -> Unit, onEnd: (String) -> Unit, lang: String = "en", onLang: (String) -> Unit = {}) {
    var kept by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(ArrayList(TourActivity.FEATURES.map { it.id })) }   // survives a change of text size or dark mode
    val picked = kept.toSet(); androidx.compose.runtime.LaunchedEffect(kept) { onPicked(picked) }
    // "Remove animations" in the phone's settings: pages change at once, nothing tilts or slides
    val cr = androidx.compose.ui.platform.LocalContext.current.contentResolver; val calm = remember { android.provider.Settings.Global.getFloat(cr, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    val full = TourActivity.full; val pages = if (full) TourActivity.FEATURES else TourActivity.WELCOME
    val steps = if (!full) listOf("welcome") + pages.map { it.id } else listOf("welcome", "pick") + pages.filter { it.id in picked }.map { it.id } + "end"
    val pager = rememberPagerState { steps.size }; val scope = rememberCoroutineScope(); val at = pager.currentPage.coerceAtMost(steps.size - 1)
    suspend fun go(page: Int) { if (calm) pager.scrollToPage(page) else pager.animateScrollToPage(page) }
    BackHandler { if (at > 0) scope.launch { go(at - 1) } else onEnd("skip") }
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Skin.bg, Skin.panel)))) {
        Column(Modifier.fillMaxSize().safeDrawingPadding()) {
            Row(Modifier.fillMaxWidth().padding(8.dp), horizontalArrangement = Arrangement.End) {
                if (at < steps.size - 1) TextButton(onClick = { onEnd("skip") }) { Text(stringResource(R.string.tr_skip), color = Skin.dim) } else Spacer(Modifier.height(48.dp)) }
            HorizontalPager(pager, modifier = Modifier.weight(1f).fillMaxWidth(), key = { steps.getOrElse(it) { "x$it" } }) { i ->
                val off = (pager.currentPage - i + pager.currentPageOffsetFraction)
                Column(Modifier.fillMaxSize().graphicsLayer { alpha = 1f - minOf(0.6f, abs(off) * 0.8f); rotationZ = if (calm) 0f else off * -4f }.padding(horizontal = 28.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    when (val s = steps.getOrElse(i) { "end" }) {
                        "welcome" -> { Image(painterResource(R.drawable.tour_logo), null, Modifier.size(120.dp)); Spacer(Modifier.height(18.dp))
                            Text(stringResource(R.string.tr_welcome_t), color = Skin.text, fontSize = 28.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
                            Spacer(Modifier.height(10.dp)); Text(stringResource(R.string.tr_welcome_d), color = Skin.dim, fontSize = 16.sp, textAlign = TextAlign.Center, lineHeight = 22.sp)
                            Spacer(Modifier.height(22.dp)); var open by remember { mutableStateOf(false) }
                            val name = (TourActivity.LANGS.firstOrNull { it.first == lang.take(2) } ?: TourActivity.LANGS[0]).second
                            Box(Modifier.clip(RoundedCornerShape(20.dp)).border(1.dp, Skin.line, RoundedCornerShape(20.dp)).clickable(role = Role.DropdownList) { open = !open }
                                .padding(horizontal = 16.dp, vertical = 9.dp)) { Text("🌐  $name  ▾", color = Skin.text, fontSize = 14.sp) }
                            if (open) FlowRow(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                for ((c, n) in TourActivity.LANGS) { val on = c == lang.take(2)
                                    Box(Modifier.clip(RoundedCornerShape(16.dp)).background(if (on) Skin.accent else Skin.panel2).clickable(role = Role.RadioButton) { open = false; onLang(c) }
                                        .semantics { stateDescription = if (on) "✓" else "" }.padding(horizontal = 12.dp, vertical = 7.dp)) { Text(n, color = if (on) Skin.onAccent else Skin.text, fontSize = 13.sp) } } } }
                        "pick" -> { Text(stringResource(R.string.tr_pick_t), color = Skin.text, fontSize = 24.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
                            Spacer(Modifier.height(8.dp)); Text(stringResource(R.string.tr_pick_d), color = Skin.dim, fontSize = 15.sp, textAlign = TextAlign.Center); Spacer(Modifier.height(18.dp))
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                for (f in TourActivity.FEATURES) { val on = f.id in picked; val label = stringResource(f.title)
                                    Box(Modifier.clip(RoundedCornerShape(20.dp)).background(if (on) Skin.accent else Skin.panel2).border(1.dp, if (on) Skin.accent else Skin.line, RoundedCornerShape(20.dp))
                                        .clickable(role = Role.Checkbox) { kept = ArrayList(if (on) (if (picked.size > 1) picked - f.id else picked) else picked + f.id) }
                                        .semantics { stateDescription = if (on) "✓" else "" }.padding(horizontal = 14.dp, vertical = 9.dp)) { Text(label, color = if (on) Skin.onAccent else Skin.text, fontSize = 14.sp) } } } }
                        "end" -> { Box(Modifier.size(84.dp).clip(CircleShape).background(Skin.accent), contentAlignment = Alignment.Center) { Text("✓", color = Skin.onAccent, fontSize = 40.sp) }
                            Spacer(Modifier.height(18.dp)); Text(stringResource(R.string.tr_end_t), color = Skin.text, fontSize = 28.sp, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
                            Spacer(Modifier.height(10.dp)); Text(stringResource(R.string.tr_end_d), color = Skin.dim, fontSize = 15.sp, textAlign = TextAlign.Center, lineHeight = 21.sp); Spacer(Modifier.height(22.dp))
                            StartButtons(onEnd) }
                        else -> { val f = pages.first { it.id == s }
                            TourDrawing(f.id, Modifier.widthIn(max = 380.dp).fillMaxWidth().weight(1f, fill = false).aspectRatio(4f / 3f).graphicsLayer { translationX = if (calm) 0f else off * 60f })
                            Spacer(Modifier.height(24.dp)); Text(stringResource(f.title), color = Skin.text, fontSize = 22.sp, lineHeight = 29.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
                            Spacer(Modifier.height(8.dp)); Text(stringResource(f.text), color = Skin.dim, fontSize = 15.sp, textAlign = TextAlign.Center, lineHeight = 21.sp)
                            if (!full && i == steps.size - 1) { Spacer(Modifier.height(22.dp)); StartButtons(onEnd) } }
                    }
                }
            }
            if (at < 2) Text(stringResource(R.string.tr_swipe), color = Skin.dim, fontSize = 12.sp, modifier = Modifier.align(Alignment.CenterHorizontally).padding(bottom = 6.dp))
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp)) {
                TextButton(onClick = { scope.launch { go(at - 1) } }, enabled = at > 0, modifier = Modifier.graphicsLayer { alpha = if (at > 0) 1f else 0f }) { Text(stringResource(R.string.tr_back), color = Skin.text) }
                Row(Modifier.weight(1f), horizontalArrangement = Arrangement.Center) { for (k in steps.indices) { val w by animateFloatAsState(if (k == at) 1f else 0.6f, label = "dot")
                    Box(Modifier.padding(3.dp).size(8.dp).scale(w).clip(CircleShape).background(if (k == at) Skin.accent else Skin.line)) } }
                Text("${at + 1} / ${steps.size}", color = Skin.dim, fontSize = 12.sp, modifier = Modifier.padding(end = 6.dp).semantics { liveRegion = LiveRegionMode.Polite })
                TextButton(onClick = { scope.launch { go(at + 1) } }, enabled = at < steps.size - 1, modifier = Modifier.graphicsLayer { alpha = if (at < steps.size - 1) 1f else 0f }) {
                    Text(stringResource(if (at == 0 && full) R.string.tr_begin else R.string.tr_next), color = Skin.accent, fontWeight = FontWeight.SemiBold) }
            }
        }
    }
}

/** one of the drawings of [TourArt], in the colours of the chosen look */
@Composable
private fun TourDrawing(id: String, modifier: Modifier) {
    val shapes = remember(id) { (TourArt.ART[id] ?: TourArt.ART.getValue("read")).map { it to PathParser().parsePathString(it.path).toPath() } }
    val colors = mapOf("accent" to Skin.accent, "accent2" to Skin.accent2, "text" to Skin.text, "dim" to Skin.dim, "panel" to Skin.panel2, "line" to Skin.line, "on" to Skin.onAccent, "shade" to Color.Black, "hole" to Color(0xFF04060D), "paper" to Color(0xFFF3E7CD))
    Canvas(modifier) {
        val k = minOf(size.width / 240f, size.height / 180f)
        withTransform({ translate((size.width - 240f * k) / 2f, (size.height - 180f * k) / 2f); scale(k, k, Offset.Zero) }) {
            for ((s, p) in shapes) { val c = colors[s.color] ?: Skin.accent; val a = if (s.color == "shade") s.alpha * 0.5f else s.alpha
                if (s.stroke > 0f) drawPath(p, c, a, Stroke(s.stroke, cap = StrokeCap.Round, join = StrokeJoin.Round)) else drawPath(p, c, a) }
        }
    }
}

/** the two ways out of the last page */
@Composable
private fun StartButtons(onEnd: (String) -> Unit) {
    Box(Modifier.heightIn(min = 50.dp).clip(RoundedCornerShape(25.dp)).background(Skin.accent).clickable(role = Role.Button) { onEnd("done") }.padding(horizontal = 32.dp, vertical = 13.dp), contentAlignment = Alignment.Center) { Text(stringResource(R.string.tr_start), color = Skin.onAccent, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
    TextButton(onClick = { onEnd("guide") }) { Text(stringResource(R.string.tr_guide), color = Skin.accent) }
}
