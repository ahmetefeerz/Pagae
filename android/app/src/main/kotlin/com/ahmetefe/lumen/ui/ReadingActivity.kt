package com.ahmetefe.lumen.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.ahmetefe.lumen.PdfEngine
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.efai.EfaiClient
import com.ahmetefe.lumen.reading.ReadAloudService
import com.ahmetefe.lumen.reading.ReflowCore
import com.ahmetefe.lumen.reading.ReflowText
import com.ahmetefe.lumen.reading.Speech
import com.ahmetefe.lumen.reading.Translate
import com.ahmetefe.lumen.reading.ocrPage
import com.ahmetefe.lumen.text.PdfBoxText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.roundToInt

/** reading mode's settings, the same keys and ranges as the web reading mode's rf.cfg (so both sides share them) */
data class ReadCfg(val font: String = "serif", val size: Int = 20, val lh: Double = 1.7, val ps: Double = 0.9, val width: Int = 56, val align: String = "left", val theme: String = "sepia",
                   val bg: String = "#f4ecd8", val fg: String = "#3b3226", val speed: Int = 40, val rate: Double = 1.0, val pitch: Double = 1.0, val voice: String = "", val follow: Boolean = true) {
    fun json(): JSONObject = JSONObject().put("font", font).put("size", size).put("lh", lh).put("ps", ps).put("width", width).put("align", align).put("theme", theme).put("bg", bg).put("fg", fg)
        .put("speed", speed).put("rate", rate).put("pitch", pitch).put("voice", voice).put("follow", follow)
    companion object {
        private val HEX = Regex("^#[0-9a-fA-F]{6}$")
        fun from(o: JSONObject?): ReadCfg { val d = ReadCfg(); if (o == null) return d
            return ReadCfg(o.optString("font").takeIf { it in setOf("serif", "sans", "mono", "readable") } ?: d.font, o.optInt("size", d.size).coerceIn(12, 40), o.optDouble("lh", d.lh).let { if (it.isNaN()) d.lh else it.coerceIn(1.1, 2.6) },
                o.optDouble("ps", d.ps).let { if (it.isNaN()) d.ps else it.coerceIn(0.0, 3.0) }, o.optInt("width", d.width).coerceIn(30, 100), if (o.optString("align") == "justify") "justify" else "left",
                o.optString("theme").takeIf { it in setOf("light", "sepia", "dark", "black", "custom") } ?: d.theme, o.optString("bg").takeIf { HEX.matches(it) } ?: d.bg, o.optString("fg").takeIf { HEX.matches(it) } ?: d.fg,
                o.optInt("speed", d.speed).coerceIn(5, 200), o.optDouble("rate", d.rate).let { if (it.isNaN()) 1.0 else it.coerceIn(0.4, 3.0) }, o.optDouble("pitch", d.pitch).let { if (it.isNaN()) 1.0 else it.coerceIn(0.5, 2.0) },
                o.optString("voice").take(200), o.optBoolean("follow", true)) }
    }
}

/**
 * Native reading mode (Compose): the PDF's text rebuilt for the screen (reading/ReflowCore.kt over PdfBox's text runs;
 * scanned pages use recognised text), with typography and themes, auto-scroll, reading aloud in the background with the
 * piece being read highlighted, translation side by side, and a focus timer. The PDF is never changed. Settings, the
 * position, the page reached and the reading time go back to the web app (its reading stats).
 */
class ReadingActivity : ComponentActivity() {
    private var result: JSONObject? = null
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        val file = PdfEngine.fileOf(o.optString("doc")); if (file == null) { finish(); return }
        setContent { PagaeTheme { ReadingScreen(file, o, keepAwake = { on -> if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) },
            onResult = { result = it }, onBack = { finish() }) } }
    }
    override fun finish() { stash = result?.toString(); setResult(if (result != null) RESULT_OK else RESULT_CANCELED); super.finish() }
    override fun onDestroy() { if (isFinishing) ReadAloudService.stop(this); super.onDestroy() }
    companion object { @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null; @Volatile var stash: String? = null }
}

private val Accent get() = Skin.accent; private val Warn = Color(0xFFFFC46B)
private val THEMES = mapOf("light" to (0xFFFFFFFF to 0xFF1D1D1F), "sepia" to (0xFFF4ECD8 to 0xFF3B3226), "dark" to (0xFF14161D to 0xFFD9DCE6), "black" to (0xFF000000 to 0xFFC4C7D1))
private fun hex(s: String, d: Long) = try { Color(android.graphics.Color.parseColor(s)) } catch (_: Exception) { Color(d) }
private sealed class Row { data class Mark(val page: Int) : Row(); data class P(val i: Int) : Row(); object Note : Row() }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ReadingScreen(file: File, o: JSONObject, keepAwake: (Boolean) -> Unit, onResult: (JSONObject) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope(); val density = LocalDensity.current
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, v -> r = r.replace("{$i}", v.toString()) }; r }
    val book = o.optString("book"); val title = o.optString("title")
    var cfg by remember { mutableStateOf(ReadCfg.from(o.optJSONObject("cfg"))) }
    var paras by remember { mutableStateOf<List<ReflowCore.Para>?>(null) }; var kind by remember { mutableStateOf("") }; var pageCount by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(0f) }; var failed by remember { mutableStateOf(false) }
    val list = rememberLazyListState(); var bars by remember { mutableStateOf(true) }; var panel by remember { mutableStateOf("") }   // "", "look", "tr", "focus"
    var auto by remember { mutableStateOf(false) }
    val tts by ReadAloudService.state.collectAsState(); val voices by ReadAloudService.voices.collectAsState()
    val trans = remember { mutableStateMapOf<Int, String>() }; var trBusy by remember { mutableStateOf(false) }; var trNote by remember { mutableStateOf<String?>(null) }
    val trCfg = o.optJSONObject("tr") ?: JSONObject(); var trTo by remember { mutableStateOf(trCfg.optString("to").ifBlank { "tr" }) }; var trModel by remember { mutableStateOf(trCfg.optString("model").ifBlank { "openai/gpt-oss-20b" }) }
    val trStop = remember { AtomicBoolean(false) }
    val efai = o.optJSONObject("efai") ?: JSONObject(); val focusCfg = o.optJSONObject("focus") ?: JSONObject()
    var focusLeft by remember { mutableIntStateOf(-1) }; var focusState by remember { mutableStateOf("") }; var focusLen by remember { mutableIntStateOf(0) }    // "", "run", "break", "breakover", "rest"
    val secs = remember { HashMap<Int, Int>() }; var total by remember { mutableIntStateOf(0) }; var lastTouch by remember { mutableStateOf(System.currentTimeMillis()) }
    val askNote = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }

    // ---- the text: from the cache, else rebuilt from the PDF (and recognised text for scanned pages) ------------------
    LaunchedEffect(Unit) {
        val res = withContext(Dispatchers.IO) {
            try {
                val key = try { PdfBoxText.key(file) } catch (_: Exception) { "" }; val cache = File(ctx.cacheDir, "reflow/$key.json")
                val ocr = o.optJSONObject("ocr") ?: JSONObject()
                if (key.isNotEmpty() && cache.isFile && ocr.length() == 0) runCatching { val j = JSONObject(cache.readText()); if (j.optInt("v") == 1) { val a = j.getJSONArray("p")
                    return@withContext Triple(List(a.length()) { val x = a.getJSONArray(it); ReflowCore.Para(x.getInt(0), x.getString(1), x.getInt(2)) }, j.optString("kind"), j.optInt("n")) } }
                PdfBoxText.init(ctx); val rt = ReflowText.open(file) ?: return@withContext null
                rt.use { r -> val n = r.pageCount
                    val pages = (0 until n).map { i -> val pg = r.page(i); if (i % 4 == 0) withContext(Dispatchers.Main) { loading = (i + 1f) / n }
                        val t = ocr.optString(i.toString()); if (pg.words < 3 && t.isNotBlank()) ocrPage(t, pg.W, pg.H) else pg }
                    val d = ReflowCore.extractAll(pages); val k = ReflowCore.profileOf(pages)
                    if (key.isNotEmpty() && ocr.length() == 0) runCatching { cache.parentFile?.mkdirs(); cache.writeText(JSONObject().put("v", 1).put("kind", k).put("n", n).put("p", JSONArray().apply { for (p in d.paras) put(JSONArray().put(p.p).put(p.t).put(p.h)) }).toString()) }
                    Triple(d.paras, k, n) }
            } catch (_: Throwable) { null }
        }
        if (res == null) { failed = true; return@LaunchedEffect }
        paras = res.first; kind = res.second; pageCount = res.third
    }
    val rows = remember(paras, kind) { val r = ArrayList<Row>(); if (kind.isNotEmpty() && kind != "unknown") r.add(Row.Note); var last = -1
        paras?.forEachIndexed { i, p -> if (p.p != last) { last = p.p; r.add(Row.Mark(p.p)) }; r.add(Row.P(i)) }; r }
    val rowOf = remember(rows) { val m = HashMap<Int, Int>(); rows.forEachIndexed { k, r -> if (r is Row.P) m[r.i] = k }; m }
    fun rowToPara(k: Int): Int { var j = k; while (j < rows.size) { val r = rows[j]; if (r is Row.P) return r.i; j++ }; return (paras?.size ?: 1) - 1 }
    val top by remember(rows) { derivedStateOf { if (rows.isEmpty()) 0 else rowToPara(list.firstVisibleItemIndex) } }
    // start where the reader was: the saved reading-mode position when it is about this page, else the page on screen
    LaunchedEffect(paras) { val ps = paras ?: return@LaunchedEffect; if (ps.isEmpty()) return@LaunchedEffect
        val pg = o.optInt("page"); var start = ps.indexOfFirst { it.p >= pg }.let { if (it < 0) ps.size - 1 else it }
        o.optJSONObject("pos")?.let { pos -> val i = pos.optInt("i", -1); if (pos.optInt("n") == ps.size && i in ps.indices && kotlin.math.abs(ps[i].p - pg) <= 1) start = i }
        list.scrollToItem(rowOf[start] ?: 0) }
    fun output(): JSONObject { val ps = paras; val i = top.coerceAtLeast(0)
        return JSONObject().put("book", book).put("cfg", cfg.json()).put("pos", JSONObject().put("i", i).put("n", ps?.size ?: 0)).put("page", ps?.getOrNull(i)?.p ?: o.optInt("page"))
            .put("sec", total).put("pg", JSONObject().apply { for ((k, v) in secs) put(k.toString(), v) }).put("tr", JSONObject().put("to", trTo).put("model", trModel)) }
    LaunchedEffect(cfg, top, total) { if (paras != null) onResult(output()) }
    BackHandler { if (panel.isNotEmpty()) panel = "" else { onResult(output()); onBack() } }

    // ---- reading time: each second the reader is active (touching, scrolling, auto-scroll, reading aloud) -------------
    LaunchedEffect(Unit) { while (true) { delay(1000)
        val active = System.currentTimeMillis() - lastTouch < 90_000 || auto || ReadAloudService.state.value.playing
        val ps = paras; if (active && ps != null && ps.isNotEmpty() && focusCfg.optBoolean("on", true)) { val pg = ps[top.coerceIn(0, ps.size - 1)].p; secs[pg] = (secs[pg] ?: 0) + 1; total++ }
        if (focusLeft > 0) { focusLeft--; if (focusLeft == 0) focusState = when (focusState) { "run" -> "break"; "rest" -> "breakover"; else -> focusState } } } }
    LaunchedEffect(focusState) { keepAwake(focusState == "run" || focusState == "rest") }
    DisposableEffect(Unit) { onDispose { keepAwake(false) } }

    // ---- auto-scroll ---------------------------------------------------------------------------------------------------
    LaunchedEffect(auto, cfg.speed) { if (!auto) return@LaunchedEffect; bars = false; var last = 0L; var acc = 0f
        while (auto) { withFrameNanos { t -> val dt = if (last == 0L) 0f else ((t - last) / 1e9f).coerceAtMost(0.1f); last = t; acc += cfg.speed * dt * density.density }
            if (acc >= 1f) { val px = acc.toInt().toFloat(); acc -= px; list.scrollBy(px) }
            if (!list.canScrollForward) { auto = false } } }

    // ---- reading aloud: the service reads; the screen follows the paragraph being read ---------------------------------
    LaunchedEffect(cfg.rate, cfg.pitch, cfg.voice) { ReadAloudService.rate = cfg.rate.toFloat(); ReadAloudService.pitch = cfg.pitch.toFloat(); ReadAloudService.voice = cfg.voice }
    LaunchedEffect(tts.para) { if (cfg.follow && tts.playing && tts.para >= 0) rowOf[tts.para]?.let { r -> if (r !in list.layoutInfo.visibleItemsInfo.map { it.index }.drop(1).dropLast(1)) list.animateScrollToItem(max(0, r - 1)) } }
    fun speakFrom(i: Int) {
        val ps = paras ?: return
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) askNote.launch(Manifest.permission.POST_NOTIFICATIONS)
        ReadAloudService.paras = ps.map { it.t }; ReadAloudService.title = title; ReadAloudService.play(ctx, i)
    }

    // ---- translation of the page on screen -------------------------------------------------------------------------------
    fun translatePage() {
        val ps = paras ?: return; if (trBusy) return
        if (efai.optString("mode") == "device") { trNote = s(R.string.rd_tr_device); return }
        val pg = ps[top.coerceIn(0, ps.size - 1)].p; val idx = ps.indices.filter { ps[it].p == pg }; val texts = idx.map { ps[it].t }
        val lang = Translate.LANGS.firstOrNull { it.first == trTo } ?: Translate.LANGS[0]
        if (Speech.guess(texts.joinToString(" ")).startsWith(trTo)) { trNote = s(R.string.rd_tr_same, lang.second); return }
        trBusy = true; trNote = null; trStop.set(false)
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    Translate.run(EfaiClient(), texts, lang.third, trModel, efai.optString("installId"), efai.optString("version"), { trStop.get() },
                        onProgress = { i, n -> scope.launch { trNote = s(R.string.rd_tr_progress, i, n) } }) { g, out -> scope.launch { g.forEachIndexed { k, j -> trans[idx[j]] = out[k] } } }
                }
                trNote = null
            } catch (e: EfaiClient.Failure) { trNote = if (e.kind == EfaiClient.Failure.Kind.CANCELLED) null else s(R.string.rd_tr_failed) } catch (_: Throwable) { trNote = s(R.string.rd_tr_failed) } finally { trBusy = false }
        }
    }

    val (bgL, fgL) = THEMES[cfg.theme] ?: (0xFFF4ECD8 to 0xFF3B3226)
    val bg = if (cfg.theme == "custom") hex(cfg.bg, bgL) else Color(bgL); val fg = if (cfg.theme == "custom") hex(cfg.fg, fgL) else Color(fgL)
    val soft = if (bg.luminance() < 0.4f) Color.White.copy(alpha = 0.12f) else Color.Black.copy(alpha = 0.08f)
    val family = when (cfg.font) { "sans" -> FontFamily.SansSerif; "mono" -> FontFamily.Monospace; "readable" -> FontFamily.SansSerif; else -> FontFamily.Serif }
    val maxW = if (cfg.width >= 80) 4000.dp else (cfg.width * cfg.size * 0.55f).dp

    Surface(color = bg, modifier = Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize().safeDrawingPadding()) {
            val ps = paras
            when {
                failed -> Text(stringResource(R.string.rd_failed), color = fg, modifier = Modifier.padding(24.dp))
                ps == null -> Column(Modifier.align(Alignment.Center).padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(stringResource(R.string.rd_preparing), color = fg, fontSize = 16.sp); LinearProgressIndicator(progress = { loading }, color = Accent, modifier = Modifier.padding(top = 12.dp).fillMaxWidth()) }
                ps.size < 3 -> Column(Modifier.padding(24.dp)) { Text(stringResource(R.string.rd_too_little), color = fg, fontSize = 16.sp, lineHeight = 23.sp); TextButton(onClick = onBack) { Text(stringResource(R.string.lib_back)) } }
                else -> LazyColumn(state = list, horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxSize().pointerInput(Unit) {
                    awaitEachGesture { awaitFirstDown(requireUnconsumed = false); lastTouch = System.currentTimeMillis(); if (auto) auto = false } }) {
                    item { Box(Modifier.heightIn(min = 64.dp)) }
                    itemsIndexed(rows, key = { k, r -> when (r) { is Row.P -> "p${r.i}"; is Row.Mark -> "m${r.page}_$k"; else -> "note" } }) { _, r ->
                        Box(Modifier.widthIn(max = maxW).fillMaxWidth().padding(horizontal = 20.dp)) {
                            when (r) {
                                is Row.Note -> Text(stringResource(when (kind) { "slides" -> R.string.rd_k_slides; "paper" -> R.string.rd_k_paper; "contract" -> R.string.rd_k_contract; "book" -> R.string.rd_k_book; "scanned" -> R.string.rd_k_scanned; else -> R.string.rd_k_mixed }) + " " + stringResource(R.string.rd_estimated),
                                    color = fg.copy(alpha = 0.7f), fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(bottom = 12.dp).clip(RoundedCornerShape(10.dp)).background(soft).padding(10.dp))
                                is Row.Mark -> Text(s(R.string.rd_page, r.page + 1), color = fg.copy(alpha = 0.5f), fontSize = 12.sp, modifier = Modifier.padding(top = 18.dp, bottom = 4.dp))
                                is Row.P -> { val p = ps[r.i]; val reading = tts.para == r.i && (tts.playing || tts.span != null)
                                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(if (reading) Accent.copy(alpha = 0.13f) else Color.Transparent)
                                        .clickable(role = Role.Button) { lastTouch = System.currentTimeMillis(); if (tts.playing) speakFrom(r.i) else bars = !bars }.padding(vertical = 2.dp)) {
                                        val sp = if (reading) tts.span else null
                                        val text = if (sp != null && p.h == 0) buildAnnotatedString { val t = Speech.fold(p.t); val a = sp.first.coerceIn(0, t.length); val b = (sp.last + 1).coerceIn(a, t.length)
                                            append(t.substring(0, a)); withStyle(SpanStyle(background = Accent.copy(alpha = 0.32f))) { append(t.substring(a, b)) }; append(t.substring(b)) } else buildAnnotatedString { append(p.t) }
                                        if (p.h > 0) Text(text, color = fg, fontFamily = family, fontWeight = FontWeight.Bold, fontSize = (cfg.size * when (p.h) { 1 -> 1.5f; 2 -> 1.3f; else -> 1.15f }).sp, lineHeight = (cfg.size * 1.3f * when (p.h) { 1 -> 1.5f; 2 -> 1.3f; else -> 1.15f }).sp,
                                            modifier = Modifier.padding(top = (cfg.size * 0.8f).dp, bottom = (cfg.size * cfg.ps * 0.6f).dp).semantics { heading() })
                                        else Text(text, color = fg, fontFamily = family, fontSize = cfg.size.sp, lineHeight = (cfg.size * cfg.lh).sp, letterSpacing = if (cfg.font == "readable") 0.02.em else 0.em,
                                            textAlign = if (cfg.align == "justify") TextAlign.Justify else TextAlign.Start, modifier = Modifier.padding(bottom = (cfg.size * cfg.ps).dp))
                                        trans[r.i]?.let { t -> Text(t, color = fg.copy(alpha = 0.85f), fontFamily = family, fontSize = (cfg.size * 0.92f).sp, lineHeight = (cfg.size * 0.92f * cfg.lh).sp,
                                            modifier = Modifier.padding(bottom = (cfg.size * cfg.ps).dp).fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Accent.copy(alpha = 0.10f)).padding(10.dp)) }
                                    } }
                            }
                        }
                    }
                    item { Box(Modifier.heightIn(min = 160.dp)) }
                }
            }
            // ---- the bars ------------------------------------------------------------------------------------------------
            if (ps != null && ps.size >= 3 && (bars || panel.isNotEmpty())) {
                val barBg = if (bg.luminance() < 0.4f) Color(0xFF14161D) else Color(0xFFF7F5EF); val barFg = if (bg.luminance() < 0.4f) Color(0xFFF1F2F6) else Color(0xFF1D1D1F)
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.align(Alignment.TopCenter).fillMaxWidth().background(barBg).padding(horizontal = 8.dp, vertical = 4.dp)) {
                    TextButton(onClick = { onResult(output()); onBack() }) { Text("✕", color = barFg, fontSize = 18.sp) }
                    Text(title, color = barFg, fontSize = 15.sp, maxLines = 1, modifier = Modifier.weight(1f))
                    if (focusState == "run" || focusState == "rest") Text(String.format(Locale.US, "%02d:%02d", focusLeft / 60, focusLeft % 60), color = Accent, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 6.dp).clickable { panel = "focus" })
                    TextButton(onClick = { panel = if (panel == "tr") "" else "tr" }) { Text(stringResource(R.string.rd_translate), color = barFg) }
                    TextButton(onClick = { panel = if (panel == "look") "" else "look" }) { Text("Aa", color = barFg, fontWeight = FontWeight.SemiBold) }
                }
                Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(barBg).padding(horizontal = 12.dp, vertical = 6.dp)) {
                    when (panel) {
                        "look" -> LookPanel(cfg, voices, barFg, onFocus = { panel = "focus" }) { cfg = it }
                        "tr" -> Column(Modifier.heightIn(max = 300.dp).verticalScroll(rememberScrollState())) {
                            Text(stringResource(R.string.rd_tr_to), color = barFg.copy(alpha = 0.7f), fontSize = 13.sp)
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(vertical = 6.dp)) { for ((c, n, _) in Translate.LANGS) Pill(n, trTo == c, barFg) { trTo = c } }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Pill(stringResource(R.string.rd_fast), trModel.endsWith("20b"), barFg) { trModel = "openai/gpt-oss-20b" }; Pill(stringResource(R.string.rd_best), trModel.endsWith("120b"), barFg) { trModel = "openai/gpt-oss-120b" } }
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
                                Pill(if (trBusy) stringResource(R.string.rd_stop) else stringResource(R.string.rd_tr_page), true, barFg) { if (trBusy) { trStop.set(true) } else translatePage() }
                                if (trans.isNotEmpty() && !trBusy) TextButton(onClick = { trans.clear() }) { Text(stringResource(R.string.rd_tr_hide), color = barFg) }
                            }
                            trNote?.let { Text(it, color = barFg, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp).semantics { liveRegion = LiveRegionMode.Polite }) }
                            Text(stringResource(R.string.rd_tr_note), color = barFg.copy(alpha = 0.6f), fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
                        }
                        "focus" -> Column {
                            val fm = focusCfg.optInt("focusMin", 25).coerceIn(5, 120); val bm = focusCfg.optInt("breakMin", 5).coerceIn(1, 60)
                            when (focusState) {
                                "run", "rest" -> { Text(stringResource(if (focusState == "run") R.string.rd_focusing else R.string.rd_resting), color = barFg, fontSize = 15.sp)
                                    Row { Pill(stringResource(R.string.rd_focus_end), false, barFg) { focusState = ""; focusLeft = -1; panel = "" } } }
                                "break" -> { Text(stringResource(R.string.rd_break_title), color = barFg, fontSize = 16.sp, fontWeight = FontWeight.SemiBold); Text(s(R.string.rd_break_text, focusLen / 60, bm), color = barFg, fontSize = 14.sp, lineHeight = 20.sp)
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp)) {
                                        Pill(s(R.string.rd_take_break, bm), true, barFg) { focusState = "rest"; focusLeft = bm * 60; panel = "" }; Pill(stringResource(R.string.rd_ten_more), false, barFg) { focusState = "run"; focusLen = 600; focusLeft = 600; panel = "" }
                                        Pill(stringResource(R.string.rd_focus_end), false, barFg) { focusState = ""; panel = "" } } }
                                "breakover" -> { Text(stringResource(R.string.rd_break_over), color = barFg, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp)) { Pill(s(R.string.rd_focus_for, fm), true, barFg) { focusState = "run"; focusLen = fm * 60; focusLeft = fm * 60; panel = "" }; Pill(stringResource(R.string.rd_focus_end), false, barFg) { focusState = ""; panel = "" } } }
                                else -> { Text(stringResource(R.string.rd_focus_info), color = barFg, fontSize = 14.sp, lineHeight = 20.sp)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp)) { for (m in listOf(15, 25, 45, 60)) Pill(s(R.string.rd_min, m), m == fm, barFg) { focusState = "run"; focusLen = m * 60; focusLeft = m * 60; panel = "" } } }
                            }
                        }
                    }
                    // progress, scrubber, reading aloud, auto-scroll
                    val pct = if (ps.size > 1) top.toFloat() / (ps.size - 1) else 0f
                    Text(s(R.string.rd_progress, (ps.getOrNull(top)?.p ?: 0) + 1, max(1, pageCount), (pct * 100).roundToInt()), color = barFg.copy(alpha = 0.75f), fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                    Slider(value = pct, onValueChange = { v -> scope.launch { list.scrollToItem(rowOf[(v * (ps.size - 1)).roundToInt()] ?: 0) } }, colors = SliderDefaults.colors(thumbColor = Accent, activeTrackColor = Accent))
                    Row(horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        TextButton(onClick = { val b = if (tts.para >= 0) tts.para else top; if (tts.playing) speakFrom((b - 1).coerceAtLeast(0)) else scope.launch { list.animateScrollToItem(rowOf[(b - 1).coerceAtLeast(0)] ?: 0) } }) { Text("⏮", color = barFg, fontSize = 20.sp) }
                        Box(Modifier.size(54.dp).clip(RoundedCornerShape(27.dp)).background(Accent).clickable(role = Role.Button) {
                            when { tts.playing -> ReadAloudService.pause(ctx); tts.para >= 0 && kotlin.math.abs(tts.para - top) <= 3 -> ReadAloudService.play(ctx, -1); else -> speakFrom(top) } },          // paused near here: go on where it stopped
                            contentAlignment = Alignment.Center) { Text(if (tts.playing) "⏸" else "▶", color = Color.White, fontSize = 20.sp) }
                        TextButton(onClick = { val b = if (tts.para >= 0) tts.para else top; if (tts.playing) speakFrom((b + 1).coerceAtMost(ps.size - 1)) else scope.launch { list.animateScrollToItem(rowOf[(b + 1).coerceAtMost(ps.size - 1)] ?: 0) } }) { Text("⏭", color = barFg, fontSize = 20.sp) }
                        Pill(stringResource(R.string.rd_auto), auto, barFg) { auto = !auto }
                        if (tts.para >= 0) TextButton(onClick = { ReadAloudService.stop(ctx) }) { Text("■", color = barFg, fontSize = 18.sp) }
                    }
                    if (tts.failed) Text(stringResource(R.string.rd_no_voice), color = Warn, fontSize = 13.sp)
                }
            }
        }
    }
}

@Composable private fun Pill(text: String, on: Boolean, fg: Color, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 36.dp).clip(RoundedCornerShape(18.dp)).background(if (on) Accent.copy(alpha = 0.28f) else Color.Transparent).border(1.dp, if (on) Accent else fg.copy(alpha = 0.25f), RoundedCornerShape(18.dp))
        .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp, vertical = 7.dp), contentAlignment = Alignment.Center) { Text(text, color = fg, fontSize = 13.sp, maxLines = 1) }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LookPanel(c: ReadCfg, voices: List<ReadAloudService.Voice>, fg: Color, onFocus: () -> Unit, set: (ReadCfg) -> Unit) {
    @Composable fun label(id: Int, v: String = "") = Text(stringResource(id) + (if (v.isNotEmpty()) "  $v" else ""), color = fg.copy(alpha = 0.7f), fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
    @Composable fun slider(v: Float, r: ClosedFloatingPointRange<Float>, steps: Int, on: (Float) -> Unit) = Slider(value = v.coerceIn(r.start, r.endInclusive), onValueChange = on, valueRange = r, steps = steps, colors = SliderDefaults.colors(thumbColor = Accent, activeTrackColor = Accent), modifier = Modifier.heightIn(max = 36.dp))
    Column(Modifier.heightIn(max = 330.dp).verticalScroll(rememberScrollState())) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((k, id) in listOf("light" to R.string.rd_t_light, "sepia" to R.string.rd_t_sepia, "dark" to R.string.rd_t_dark, "black" to R.string.rd_t_black)) Pill(stringResource(id), c.theme == k, fg) { set(c.copy(theme = k)) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp)) {
            for ((k, id) in listOf("serif" to R.string.rd_f_serif, "sans" to R.string.rd_f_sans, "mono" to R.string.rd_f_mono, "readable" to R.string.rd_f_readable)) Pill(stringResource(id), c.font == k, fg) { set(c.copy(font = k)) }
            Pill(stringResource(if (c.align == "justify") R.string.rd_justify else R.string.rd_left), c.align == "justify", fg) { set(c.copy(align = if (c.align == "justify") "left" else "justify")) }
        }
        label(R.string.rd_size, "${c.size}"); slider(c.size.toFloat(), 14f..34f, 19) { set(c.copy(size = it.roundToInt())) }
        label(R.string.rd_lh, String.format(Locale.US, "%.1f", c.lh)); slider(c.lh.toFloat(), 1.2f..2.4f, 11) { set(c.copy(lh = (it * 10).roundToInt() / 10.0)) }
        label(R.string.rd_ps, String.format(Locale.US, "%.1f", c.ps)); slider(c.ps.toFloat(), 0f..2f, 19) { set(c.copy(ps = (it * 10).roundToInt() / 10.0)) }
        label(R.string.rd_width, if (c.width >= 80) "∞" else "${c.width}"); slider(c.width.toFloat(), 36f..80f, 21) { set(c.copy(width = it.roundToInt())) }
        label(R.string.rd_speed, "${c.speed}"); slider(c.speed.toFloat(), 10f..120f, 21) { set(c.copy(speed = it.roundToInt())) }
        label(R.string.rd_rate, String.format(Locale.US, "%.1f×", c.rate)); slider(c.rate.toFloat(), 0.5f..2f, 14) { set(c.copy(rate = (it * 10).roundToInt() / 10.0)) }
        label(R.string.rd_pitch, String.format(Locale.US, "%.1f", c.pitch)); slider(c.pitch.toFloat(), 0.5f..2f, 14) { set(c.copy(pitch = (it * 10).roundToInt() / 10.0)) }
        if (voices.isNotEmpty()) { label(R.string.rd_voice)
            Row(Modifier.padding(top = 4.dp).fillMaxWidth().clip(RoundedCornerShape(10.dp)).border(1.dp, fg.copy(alpha = 0.2f), RoundedCornerShape(10.dp)).padding(4.dp)) {
                val shown = voices.filter { it.lang.startsWith("tr") || it.lang.startsWith("en") || it.name == c.voice }.take(30)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Pill(stringResource(R.string.rd_voice_auto), c.voice.isEmpty(), fg) { set(c.copy(voice = "")) }
                    for (v in shown) Pill(v.lang + " · " + v.name.substringAfterLast('#').take(18), c.voice == v.name, fg) { set(c.copy(voice = v.name)) } } } }
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 6.dp).fillMaxWidth()) {
            Text(stringResource(R.string.rd_follow), color = fg, fontSize = 14.sp, modifier = Modifier.weight(1f)); Switch(checked = c.follow, onCheckedChange = { set(c.copy(follow = it)) }, colors = SwitchDefaults.colors(checkedTrackColor = Accent)) }
        Pill(stringResource(R.string.rd_focus), false, fg, onFocus)
        Box(Modifier.heightIn(min = 6.dp))
    }
}
