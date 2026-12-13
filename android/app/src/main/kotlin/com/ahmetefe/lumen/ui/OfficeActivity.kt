package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.FileIo
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.office.OfficeDocx
import com.ahmetefe.lumen.office.OfficeDraw
import com.ahmetefe.lumen.office.OfficePptx
import com.ahmetefe.lumen.office.OfficeXlsx
import com.ahmetefe.lumen.office.OfficeZip
import com.ahmetefe.lumen.text.PageText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.util.Locale
import kotlin.math.min

/**
 * Native Office viewer (Compose): Word as flowing text with headings, styles, links, lists, tables and pictures; Excel as a
 * grid with sheets; PowerPoint as slides with thumbnails and a presentation mode. Search in all three; export as PDF (and a
 * sheet as CSV) through the share sheet. The file is only read. "Ask Efai" hands back to the reader, which opens Efai with it.
 */
class OfficeActivity : ComponentActivity() {
    private var op: String? = null
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        val f = File(o.optString("path")); val dir = File(cacheDir, "office")
        if (!f.isFile || f.parentFile?.canonicalPath != dir.canonicalPath) { finish(); return }
        val io = FileIo(this)
        setContent { PagaeTheme { OfficeScreen(f, o.optString("title").ifBlank { f.nameWithoutExtension }, keepAwake = { on -> if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) },
            share = { file, mime -> share(io, file, mime) }, onEfai = { op = "efai"; finish() }, onBack = { finish() }) } }
    }
    private fun share(io: FileIo, f: File, mime: String) {
        try { val shared = File(io.sharedDir, f.name); f.copyTo(shared, true); f.delete()
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, io.shareUri(shared)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)) } catch (_: Exception) { }
    }
    override fun finish() { stash = op; setResult(if (op != null) RESULT_OK else RESULT_CANCELED); super.finish() }
    companion object { @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null; @Volatile var stash: String? = null }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent; private val Warn = Color(0xFFFFC46B)
private val Paper = Color(0xFFFBFBFA); private val Ink = Color(0xFF1D1F24); private val Hit = Color(0x66FFD54F)
private sealed class Doc { class W(val d: OfficeDocx) : Doc(); class X(val x: OfficeXlsx) : Doc(); class P(val p: OfficePptx) : Doc() }

@Composable
private fun OfficeScreen(file: File, title: String, keepAwake: (Boolean) -> Unit, share: (File, String) -> Unit, onEfai: () -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, v -> r = r.replace("{$i}", v.toString()) }; r }
    val zip = remember { try { OfficeZip(file) } catch (_: Exception) { null } }
    DisposableEffect(Unit) { onDispose { zip?.close() } }
    var doc by remember { mutableStateOf<Doc?>(null) }; var error by remember { mutableStateOf<String?>(null) }
    var query by remember { mutableStateOf("") }; var searching by remember { mutableStateOf(false) }; var hit by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf<String?>(null) }; var present by remember { mutableStateOf(false) }; var sheet by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) {
        val z = zip ?: run { error = s(R.string.of_bad); return@LaunchedEffect }
        doc = withContext(Dispatchers.IO) { try { when { z.has("word/document.xml") -> Doc.W(OfficeDocx.read(z)); z.has("xl/workbook.xml") -> Doc.X(OfficeXlsx.read(z)); z.has("ppt/presentation.xml") -> Doc.P(OfficePptx.read(z)); else -> null } } catch (_: Throwable) { null } }
        if (doc == null) error = s(R.string.of_bad)
    }
    LaunchedEffect(present) { keepAwake(present) }
    BackHandler { when { present -> present = false; searching -> { searching = false; query = "" }; else -> onBack() } }
    fun fold(t: String) = t.map { PageText.foldChar(it.toString()) }.joinToString("")
    fun export(kind: String) {
        val d = doc ?: return; val z = zip ?: return; if (busy != null) return; busy = s(R.string.of_exporting)
        scope.launch { try { val safe = title.replace(Regex("[\\\\/:*?\"<>|]+"), " ").trim().take(100).ifEmpty { "document" }
            val (f, mime) = withContext(Dispatchers.IO) { when (kind) {
                "csv" -> { val x = (d as Doc.X).x; File(ctx.cacheDir, "$safe - ${x.sheets[sheet].name}.csv").also { it.writeText("\uFEFF" + x.csv(sheet)) } to "text/csv" }
                else -> File(ctx.cacheDir, "$safe.pdf").also { out -> when (d) { is Doc.W -> OfficeDraw.docxPdf(z, d.d, out) { false }; is Doc.P -> OfficeDraw.pptxPdf(z, d.p, out) { false }; is Doc.X -> OfficeDraw.xlsxPdf(d.x, sheet, out) { false } } } to "application/pdf" } }
            share(f, mime) } catch (_: Throwable) { error = s(R.string.of_export_failed) } finally { busy = null } }
    }

    Surface(color = Bg, modifier = Modifier.fillMaxSize()) {
        val d = doc
        if (present && d is Doc.P) { Present(zip!!, d.p) { present = false }; return@Surface }
        Column(Modifier.safeDrawingPadding()) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)) {
                TextButton(onClick = onBack) { Text("✕", color = TextC, fontSize = 18.sp) }
                Text(title, color = TextC, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f).semantics { heading() })
                if (d != null) { TextButton(onClick = { searching = !searching; if (!searching) query = "" }) { Text(stringResource(R.string.of_search), color = TextC) }
                    TextButton(onClick = onEfai) { Text("Efai", color = Accent) } }
            }
            if (searching) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 12.dp)) {
                OutlinedTextField(value = query, onValueChange = { query = it.take(100); hit = 0 }, singleLine = true, placeholder = { Text(stringResource(R.string.of_find), color = Dim) },
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel), modifier = Modifier.weight(1f))
                TextButton(onClick = { hit-- }) { Text("▲", color = TextC) }; TextButton(onClick = { hit++ }) { Text("▼", color = TextC) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp).horizontalScroll(rememberScrollState())) {
                if (d != null) { Chip(stringResource(R.string.of_pdf)) { export("pdf") }; if (d is Doc.X) Chip(stringResource(R.string.of_csv)) { export("csv") }; if (d is Doc.P) Chip("▶ " + stringResource(R.string.of_present)) { present = true } }
            }
            busy?.let { Text(it, color = Dim, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp).semantics { liveRegion = LiveRegionMode.Polite }) }
            error?.let { Text(it, color = Warn, fontSize = 15.sp, modifier = Modifier.padding(16.dp)) }
            Box(Modifier.weight(1f).fillMaxWidth()) {
                when (d) {
                    null -> if (error == null) CircularProgressIndicator(color = Accent, modifier = Modifier.align(Alignment.Center))
                    is Doc.W -> WordView(zip!!, d.d, fold(query.trim()), hit)
                    is Doc.X -> SheetView(d.x, sheet, { sheet = it; hit = 0 }, fold(query.trim()), hit)
                    is Doc.P -> SlidesView(zip!!, d.p, fold(query.trim()), hit)
                }
            }
        }
    }
}

@Composable private fun Chip(text: String, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 36.dp).clip(RoundedCornerShape(18.dp)).background(Panel).border(1.dp, Line, RoundedCornerShape(18.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp, vertical = 7.dp), contentAlignment = Alignment.Center) {
        Text(text, color = TextC, fontSize = 13.sp, maxLines = 1) }

/** where [q] (folded) occurs in [t]: character ranges in t (folding keeps one character per character) */
private fun finds(t: String, q: String): List<IntRange> { if (q.isEmpty()) return emptyList(); val f = t.map { PageText.foldChar(it.toString()).firstOrNull() ?: it }.joinToString(""); val out = ArrayList<IntRange>(); var i = f.indexOf(q)
    while (i >= 0) { out.add(i until i + q.length); i = f.indexOf(q, i + q.length) }; return out }

private fun styled(runs: List<OfficeDocx.Run>, q: String): AnnotatedString = buildAnnotatedString {
    for (r in runs) { val st = SpanStyle(fontWeight = if (r.b) FontWeight.Bold else null, fontStyle = if (r.i) FontStyle.Italic else null,
        textDecoration = listOfNotNull(if (r.u) TextDecoration.Underline else null, if (r.s) TextDecoration.LineThrough else null).let { if (it.isEmpty()) null else TextDecoration.combine(it) },
        baselineShift = if (r.sup) BaselineShift.Superscript else if (r.sub) BaselineShift.Subscript else null, fontSize = if (r.sup || r.sub) 0.75.em() else androidx.compose.ui.unit.TextUnit.Unspecified)
        if (r.link != null) withLink(LinkAnnotation.Url(r.link, TextLinkStyles(SpanStyle(color = Color(0xFF2B6BE4), textDecoration = TextDecoration.Underline)))) { withStyle(st) { append(r.t) } } else withStyle(st) { append(r.t) } }
    val full = toString(); for (m in finds(full, q)) addStyle(SpanStyle(background = Hit), m.first, m.last + 1)
}
private fun Double.em() = androidx.compose.ui.unit.TextUnit(this.toFloat(), androidx.compose.ui.unit.TextUnitType.Em)

@Composable
private fun WordView(z: OfficeZip, d: OfficeDocx, q: String, hit: Int) {
    val list = rememberLazyListState()
    val matches = remember(d, q) { if (q.isEmpty()) emptyList() else d.blocks.indices.filter { finds(OfficeDocx.textOf(d.blocks[it]), q).isNotEmpty() } }
    LaunchedEffect(matches, hit) { if (matches.isNotEmpty()) list.animateScrollToItem(matches[Math.floorMod(hit, matches.size)]) }
    Column(Modifier.fillMaxSize()) {
        if (q.isNotEmpty()) Text(if (matches.isEmpty()) stringResource(R.string.of_none) else "${Math.floorMod(hit, matches.size) + 1} / ${matches.size}", color = Dim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp))
        LazyColumn(state = list, modifier = Modifier.fillMaxSize().background(Paper), horizontalAlignment = Alignment.CenterHorizontally) {
            item { Box(Modifier.height(16.dp)) }
            itemsIndexed(d.blocks) { _, b -> Box(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(horizontal = 20.dp)) { WordBlock(z, b, q, 0) } }
            item { Box(Modifier.height(48.dp)) }
        }
    }
}

@Composable
private fun WordBlock(z: OfficeZip, b: OfficeDocx.Block, q: String, depth: Int) {
    when (b) {
        is OfficeDocx.Heading -> Text(styled(b.runs, q), color = Ink, fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Bold, fontSize = floatArrayOf(26f, 21f, 18f, 16f, 15f, 14f)[b.level - 1].sp, lineHeight = (floatArrayOf(26f, 21f, 18f, 16f, 15f, 14f)[b.level - 1] * 1.25f).sp,
            modifier = Modifier.padding(top = 14.dp, bottom = 6.dp).semantics { heading() })
        is OfficeDocx.Para -> Text(styled(b.runs, q), color = Ink, fontFamily = FontFamily.Serif, fontSize = 16.sp, lineHeight = 24.sp, textAlign = when (b.align) { "center" -> TextAlign.Center; "right", "end" -> TextAlign.End; "both", "distribute" -> TextAlign.Justify; else -> TextAlign.Start }, modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp))
        is OfficeDocx.Item -> Row(Modifier.padding(start = (16 * b.level).dp, bottom = 4.dp)) { Text(b.label, color = Ink, fontSize = 16.sp, modifier = Modifier.width(28.dp)); Text(styled(b.runs, q), color = Ink, fontFamily = FontFamily.Serif, fontSize = 16.sp, lineHeight = 23.sp) }
        is OfficeDocx.Table -> Column(Modifier.padding(vertical = 8.dp).horizontalScroll(rememberScrollState()).border(1.dp, Color(0xFFCCCFD6))) {
            for ((ri, row) in b.rows.withIndex()) Row(Modifier.background(if (ri == 0) Color(0xFFEEF0F4) else Color.Transparent)) { for (cell in row) Column(Modifier.widthIn(min = 80.dp, max = 260.dp).border(0.5.dp, Color(0xFFCCCFD6)).padding(6.dp)) { if (depth < 3) for (cb in cell) WordBlock(z, cb, q, depth + 1) } } }
        is OfficeDocx.Picture -> { var img by remember(b.path) { mutableStateOf<ImageBitmap?>(null) }
            LaunchedEffect(b.path) { img = withContext(Dispatchers.IO) { OfficeDraw.picture(z, b.path, 1400)?.asImageBitmap() } }
            img?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.padding(vertical = 8.dp).fillMaxWidth().aspectRatio(it.width.toFloat() / it.height.coerceAtLeast(1))) } }
        OfficeDocx.PageBreak -> Box(Modifier.padding(vertical = 14.dp).fillMaxWidth().height(1.dp).background(Color(0xFFD8DAE0)))
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun SheetView(x: OfficeXlsx, sheet: Int, onSheet: (Int) -> Unit, q: String, hit: Int) {
    val s = x.sheets[sheet.coerceIn(0, x.sheets.size - 1)]; val h = rememberScrollState(); val list = rememberLazyListState()
    val widths = remember(s) { (0 until s.cols).map { c -> ((s.rows.take(300).maxOfOrNull { (it?.getOrNull(c) ?: "").length } ?: 0) * 8 + 16).coerceIn(56, 260) } }
    val matches = remember(s, q) { if (q.isEmpty()) emptyList() else s.rows.indices.flatMap { r -> (0 until s.cols).filter { c -> finds(s.cell(r, c), q).isNotEmpty() }.map { r to it } } }
    val cur = if (matches.isEmpty()) null else matches[Math.floorMod(hit, matches.size)]
    LaunchedEffect(cur) { cur?.let { list.animateScrollToItem(it.first) } }
    Column(Modifier.fillMaxSize()) {
        if (x.sheets.size > 1) Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp).horizontalScroll(rememberScrollState())) {
            for ((i, sh) in x.sheets.withIndex()) Box(Modifier.clip(RoundedCornerShape(16.dp)).background(if (i == sheet) Accent.copy(alpha = 0.3f) else Panel).border(1.dp, if (i == sheet) Accent else Line, RoundedCornerShape(16.dp)).clickable { onSheet(i) }.padding(horizontal = 12.dp, vertical = 6.dp)) { Text(sh.name, color = TextC, fontSize = 13.sp) } }
        if (q.isNotEmpty()) Text(if (matches.isEmpty()) stringResource(R.string.of_none) else "${Math.floorMod(hit, matches.size) + 1} / ${matches.size} · " + OfficeXlsx.colName(cur!!.second) + (cur.first + 1), color = Dim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp))
        if (s.truncated) Text(stringResource(R.string.of_truncated), color = Warn, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp))
        LazyColumn(state = list, modifier = Modifier.fillMaxSize().background(Color.White)) {
            stickyHeader { Row(Modifier.background(Color(0xFFEEF0F4)).horizontalScroll(h)) { Box(Modifier.width(44.dp)); for (c in 0 until s.cols) Text(OfficeXlsx.colName(c), color = Color(0xFF5A606E), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.width(widths[c].dp).border(0.5.dp, Color(0xFFDCDEE4)).padding(4.dp)) } }
            itemsIndexed(s.rows) { r, row -> Row(Modifier.horizontalScroll(h)) {
                Text("${r + 1}", color = Color(0xFF5A606E), fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.width(44.dp).background(Color(0xFFEEF0F4)).border(0.5.dp, Color(0xFFDCDEE4)).padding(4.dp))
                for (c in 0 until s.cols) { val v = row?.getOrNull(c) ?: ""; val isNum = v.isNotEmpty() && v.toDoubleOrNull() != null
                    Text(v, color = Ink, fontSize = 13.sp, maxLines = 1, textAlign = if (isNum) TextAlign.End else TextAlign.Start,
                        modifier = Modifier.width(widths[c].dp).background(if (cur == r to c) Color(0xFFFFD54F) else if (q.isNotEmpty() && finds(v, q).isNotEmpty()) Hit else Color.Transparent).border(0.5.dp, Color(0xFFDCDEE4)).padding(horizontal = 5.dp, vertical = 4.dp)) } } }
        }
    }
}

/** a slide drawn by the shared renderer (the same drawing as the PDF export) */
@Composable
private fun SlideCanvas(z: OfficeZip, p: OfficePptx, s: OfficePptx.Slide, modifier: Modifier, cache: HashMap<String, Bitmap?>) {
    var ready by remember(s) { mutableIntStateOf(0) }
    LaunchedEffect(s) { withContext(Dispatchers.IO) { for (it in s.items) if (it is OfficePptx.Pic && !cache.containsKey(it.path)) cache[it.path] = OfficeDraw.picture(z, it.path, 1600) }; ready++ }
    Canvas(modifier.aspectRatio(p.W.toFloat() / p.H.toFloat())) { val r = ready; if (r >= 0) OfficeDraw.slide(drawContext.canvas.nativeCanvas, p, s, size.width, size.height) { cache[it] } }
}

@Composable
private fun SlidesView(z: OfficeZip, p: OfficePptx, q: String, hit: Int) {
    val pager = rememberPagerState { p.slides.size }; val scope = rememberCoroutineScope(); val cache = remember { HashMap<String, Bitmap?>() }; val thumbs = rememberLazyListState()
    val matches = remember(p, q) { if (q.isEmpty()) emptyList() else p.slides.indices.filter { finds(p.slides[it].text, q).isNotEmpty() } }
    LaunchedEffect(matches, hit) { if (matches.isNotEmpty()) pager.animateScrollToPage(matches[Math.floorMod(hit, matches.size)]) }
    LaunchedEffect(pager.currentPage) { thumbs.animateScrollToItem(pager.currentPage) }
    Column(Modifier.fillMaxSize()) {
        Text((pager.currentPage + 1).toString() + " / " + p.slides.size + (if (q.isNotEmpty()) "  ·  " + (if (matches.isEmpty()) LocalContext.current.getString(R.string.of_none) else "${matches.size}") else ""), color = Dim, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp))
        HorizontalPager(state = pager, modifier = Modifier.weight(1f).fillMaxWidth()) { i -> Box(Modifier.fillMaxSize().padding(12.dp), contentAlignment = Alignment.Center) { SlideCanvas(z, p, p.slides[i], Modifier.fillMaxWidth(), cache) } }
        LazyRow(state = thumbs, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(8.dp).height(70.dp)) {
            itemsIndexed(p.slides) { i, sl -> Box(Modifier.width(110.dp).border(2.dp, if (i == pager.currentPage) Accent else if (i in matches) Color(0xFFFFD54F) else Line, RoundedCornerShape(4.dp)).clickable { scope.launch { pager.animateScrollToPage(i) } }) { SlideCanvas(z, p, sl, Modifier.fillMaxWidth(), cache) } } }
    }
}

/** presenting: one slide at a time on black, full screen; tap the right part (or swipe) for the next, the left for the previous */
@Composable
private fun Present(z: OfficeZip, p: OfficePptx, onEnd: () -> Unit) {
    var i by remember { mutableIntStateOf(0) }; val cache = remember { HashMap<String, Bitmap?>() }
    Box(Modifier.fillMaxSize().background(Color.Black).pointerInput(Unit) { detectTapGestures { o -> if (o.x > size.width * 0.35f) { if (i < p.slides.size - 1) i++ else onEnd() } else if (i > 0) i-- } }, contentAlignment = Alignment.Center) {
        SlideCanvas(z, p, p.slides[i], Modifier.fillMaxWidth(), cache)
        Text("${i + 1} / ${p.slides.size}", color = Color.White.copy(alpha = 0.5f), fontSize = 12.sp, modifier = Modifier.align(Alignment.BottomEnd).padding(12.dp))
    }
}
