package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.foundation.layout.width
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.ahmetefe.lumen.PdfEngine
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.viewer.PdfOutline
import com.ahmetefe.lumen.viewer.PdfPagesView
import com.ahmetefe.lumen.viewer.ViewerLayout
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.input.pointer.pointerInput
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Native PDF viewer (K3 completed): continuous, single and two-page modes, fit to width or page, quarter turns, night pages,
 * pinch and double-tap zoom with sharp tiles, contents (the PDF's bookmarks), page thumbnails, go to page, and search with
 * every match marked. The page reached goes back to the reader. Its own choices (mode, fit, night) are remembered.
 */
class ViewerActivity : ComponentActivity() {
    private var page = -1; internal var marks: com.ahmetefe.lumen.viewer.ViewerMarks? = null; private var original = emptyMap<String, JSONObject>()
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        val doc = o.optString("doc"); val sizes = PdfEngine.pageSizes(doc); if (sizes.isNullOrEmpty()) { finish(); return }
        val items = o.optJSONArray("items") ?: org.json.JSONArray(); original = (0 until items.length()).mapNotNull { items.optJSONObject(it) }.filter { it.optString("id").isNotEmpty() }.associateBy { it.optString("id") }
        val edit = com.ahmetefe.lumen.annot.AnnotEdit(items, sizes.size)
        val sig = o.optString("sig").takeIf { it.startsWith("data:image/") && it.length < 600_000 }
        setContent { PagaeTheme { ViewerScreen(doc, sizes, o.optString("title"), o.optInt("page").coerceIn(0, sizes.size - 1), edit, sig, onMarks = { marks = it }, onPage = { page = it }, onBack = { finish() }) } }
    }
    /** the page reached and the net change to the marks, for the web reader */
    override fun finish() {
        val ops = org.json.JSONArray(); marks?.edit?.let { e -> val a = e.ops(original.keys); for (i in 0 until a.length()) ops.put(a.get(i)); val u = e.updates(original); for (i in 0 until u.length()) ops.put(u.get(i)) }
        stash = JSONObject().put("page", page).put("ops", ops).toString(); setResult(RESULT_OK); super.finish() }
    companion object { @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null; @Volatile var stash: String? = null }
}

private val Bar get() = Skin.bg.copy(alpha = 0.95f); private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent

@Composable
private fun ViewerScreen(doc: String, sizes: List<FloatArray>, title: String, first: Int, edit: com.ahmetefe.lumen.annot.AnnotEdit, savedSig: String?, onMarks: (com.ahmetefe.lumen.viewer.ViewerMarks) -> Unit, onPage: (Int) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope(); val prefs = remember { ctx.getSharedPreferences("viewer", Context.MODE_PRIVATE) }
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, v -> r = r.replace("{$i}", v.toString()) }; r }
    var mode by remember { mutableStateOf(runCatching { ViewerLayout.Mode.valueOf(prefs.getString("mode", "CONTINUOUS")!!) }.getOrDefault(ViewerLayout.Mode.CONTINUOUS)) }
    var fit by remember { mutableStateOf(prefs.getBoolean("fit", false)) }; var night by remember { mutableStateOf(prefs.getBoolean("night", false)) }; var rot by remember { mutableIntStateOf(0) }
    var page by remember { mutableIntStateOf(first) }; var bars by remember { mutableStateOf(true) }; var panel by remember { mutableStateOf("") }   // "", "search", "toc", "thumbs", "more", "goto"
    val view = remember { PdfPagesView(ctx, doc, sizes).apply { this.onPage = { p -> page = p }; post { goTo(first, false) } } }
    LaunchedEffect(page) { onPage(page) }
    val marks = remember { com.ahmetefe.lumen.viewer.ViewerMarks(view, edit, sizes, doc).also(onMarks) }
    var asking by remember { mutableStateOf<Pair<String, (String) -> Unit>?>(null) }
    DisposableEffect(Unit) { view.onTap = { bars = !bars; if (!bars) panel = "" }; marks.askText = { t, done -> asking = t to done }; onDispose { view.release(); marks.release() } }
    LaunchedEffect(mode, fit, rot) { view.setOptions(mode, rot, fit); prefs.edit().putString("mode", mode.name).putBoolean("fit", fit).apply() }
    LaunchedEffect(night) { view.night = night; prefs.edit().putBoolean("night", night).apply() }
    BackHandler { when { asking != null -> asking = null; marks.textSel != null -> marks.clearText(); marks.selected != null -> { marks.selected = null; view.capture = marks.tool != "none"; view.invalidate() }; marks.tool != "none" -> marks.pick("none"); panel.isNotEmpty() -> panel = ""; else -> onBack() } }
    // search: every page in turn off the main thread; matches as they come
    var query by remember { mutableStateOf("") }; var results by remember { mutableStateOf<List<Pair<Int, FloatArray>>>(emptyList()) }; var searched by remember { mutableIntStateOf(-1) }; var hit by remember { mutableIntStateOf(0) }
    var job by remember { mutableStateOf<Job?>(null) }
    fun search() { val q = query.trim(); job?.cancel(); results = emptyList(); hit = 0; view.marks = emptyMap(); view.current = null; if (q.length < 2) return; searched = 0
        job = scope.launch { val found = ArrayList<Pair<Int, FloatArray>>(); val marks = HashMap<Int, List<FloatArray>>()
            for (i in sizes.indices) { val m = withContext(Dispatchers.IO) { PdfEngine.searchPage(doc, i, q) } ?: emptyList(); searched = i + 1
                if (m.isNotEmpty()) { val boxes = m.flatten(); marks[i] = boxes; m.forEach { match -> found.add(i to match.reduce { a, b -> floatArrayOf(minOf(a[0], b[0]), minOf(a[1], b[1]), maxOf(a[2], b[2]), maxOf(a[3], b[3])) }) }
                    results = found.toList(); view.marks = HashMap(marks); if (found.size == m.size) { hit = 0; found.firstOrNull()?.let { view.current = it; view.show(it.first, it.second) } } } } } }
    fun step(d: Int) { if (results.isEmpty()) return; hit = Math.floorMod(hit + d, results.size); val r = results[hit]; view.current = r; view.show(r.first, r.second) }
    val toc by produceToc(doc)

    Surface(color = Color.Black, modifier = Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize()) {
            AndroidView(factory = { view }, modifier = Modifier.fillMaxSize())
            if (bars) Column(Modifier.align(Alignment.TopCenter).fillMaxWidth().background(Bar).safeDrawingPadding()) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 4.dp)) {
                    TextButton(onClick = onBack) { Text("✕", color = TextC, fontSize = 18.sp) }
                    Text(title, color = TextC, fontSize = 15.sp, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.weight(1f).semantics { heading() })
                    Glyph("search", stringResource(R.string.of_search), panel == "search") { panel = if (panel == "search") "" else "search" }
                    Glyph("toc", stringResource(R.string.vw_toc), panel == "toc") { panel = if (panel == "toc") "" else "toc" }
                    Glyph("pen", stringResource(R.string.vm_tools), panel == "mark") { panel = if (panel == "mark") "" else "mark"; if (panel != "mark") marks.pick("none") }
                    TextButton(onClick = { panel = if (panel == "more") "" else "more" }) { Text("⋯", color = TextC, fontSize = 20.sp) }
                }
                when (panel) {
                    "search" -> Column(Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            OutlinedTextField(value = query, onValueChange = { query = it.take(100) }, singleLine = true, placeholder = { Text(stringResource(R.string.vw_find), color = Dim) }, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { search() }),
                                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel), modifier = Modifier.weight(1f))
                            TextButton(onClick = { search() }) { Text(stringResource(R.string.of_search), color = Accent) }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(when { searched in 0 until sizes.size && job?.isActive == true -> s(R.string.vw_searching, searched, sizes.size); query.isNotBlank() && searched >= 0 -> if (results.isEmpty()) stringResource(R.string.of_none) else "${hit + 1} / ${results.size} · " + s(R.string.rd_page, results[hit].first + 1); else -> "" },
                                color = Dim, fontSize = 13.sp, modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
                            TextButton(onClick = { step(-1) }) { Text("▲", color = TextC) }; TextButton(onClick = { step(1) }) { Text("▼", color = TextC) }
                        }
                        if (!PdfEngine.textSupported) Text(stringResource(R.string.vw_no_text), color = Dim, fontSize = 12.sp)
                    }
                    "toc" -> Box(Modifier.heightIn(max = 420.dp)) { val t = toc
                        if (t == null) CircularProgressIndicator(color = Accent, modifier = Modifier.padding(16.dp).size(22.dp))
                        else if (t.isEmpty()) Text(stringResource(R.string.vw_no_toc), color = Dim, fontSize = 14.sp, modifier = Modifier.padding(16.dp))
                        else LazyColumn { items(t) { e -> Row(Modifier.fillMaxWidth().clickable(enabled = e.page >= 0, role = Role.Button) { view.goTo(e.page); panel = "" }.padding(start = (16 + 16 * e.level).dp, end = 16.dp, top = 10.dp, bottom = 10.dp)) {
                            Text(e.title, color = if (e.page >= 0) TextC else Dim, fontSize = 15.sp, modifier = Modifier.weight(1f), maxLines = 2); if (e.page >= 0) Text("${e.page + 1}", color = Dim, fontSize = 13.sp) } } } }
                    "more" -> Column(Modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                            for ((m, id) in listOf(ViewerLayout.Mode.CONTINUOUS to R.string.vw_continuous, ViewerLayout.Mode.SINGLE to R.string.vw_single, ViewerLayout.Mode.DOUBLE to R.string.vw_double)) Pill(stringResource(id), mode == m) { mode = m } }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp).horizontalScroll(rememberScrollState())) {
                            Pill(stringResource(R.string.vw_fit_width), !fit) { fit = false }; Pill(stringResource(R.string.vw_fit_page), fit) { fit = true }
                            Pill("⟳ " + stringResource(R.string.vw_rotate), rot != 0) { rot = (rot + 90) % 360 }; Pill("☾ " + stringResource(R.string.vw_night), night) { night = !night }
                            Pill(stringResource(R.string.vw_thumbs), false) { panel = "thumbs" } }
                    }
                    "thumbs" -> Thumbs(doc, sizes, page) { view.goTo(it); panel = "" }
                    "mark" -> MarkBar(marks, savedSig)
                    "goto" -> Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(12.dp)) { var t by remember { mutableStateOf("") }
                        OutlinedTextField(value = t, onValueChange = { v -> t = v.filter { it.isDigit() }.take(6) }, singleLine = true, label = { Text(s(R.string.vw_goto, sizes.size)) }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Go),
                            keyboardActions = KeyboardActions(onGo = { t.toIntOrNull()?.let { view.goTo(it - 1) }; panel = "" }),
                            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel, focusedLabelColor = Accent, unfocusedLabelColor = Dim), modifier = Modifier.weight(1f))
                        TextButton(onClick = { t.toIntOrNull()?.let { view.goTo(it - 1) }; panel = "" }) { Text("→", color = Accent, fontSize = 20.sp) } }
                }
            }
            if (bars) Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Bar).safeDrawingPadding().padding(horizontal = 16.dp, vertical = 4.dp)) {
                Text(s(R.string.vw_page_of, page + 1, sizes.size), color = TextC, fontSize = 13.sp, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button) { panel = "goto" }.padding(6.dp))
                if (sizes.size > 1) Slider(value = page.toFloat(), onValueChange = { view.goTo(it.roundToInt(), false) }, valueRange = 0f..(sizes.size - 1).toFloat(), colors = SliderDefaults.colors(thumbColor = Accent, activeTrackColor = Accent))
            }
            // a picked mark, picked text, or words to type: small bars over the pages
            val v = marks.version
            marks.textSel?.let { sel -> if (v >= 0) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.align(Alignment.Center).clip(RoundedCornerShape(16.dp)).background(Panel).border(1.dp, Line, RoundedCornerShape(16.dp)).padding(8.dp).horizontalScroll(rememberScrollState())) {
                for (c in com.ahmetefe.lumen.annot.AnnotEdit.TEXT_COLORS) Box(Modifier.size(30.dp).clip(RoundedCornerShape(15.dp)).background(Color(android.graphics.Color.parseColor(com.ahmetefe.lumen.annot.AnnotEdit.hex(c)))).clickable(role = Role.Button) { marks.markText("hl", c) })
                Pill("U̲", false) { marks.markText("ul", marks.color.takeIf { it in com.ahmetefe.lumen.annot.AnnotEdit.TEXT_COLORS } ?: "red") }; Pill("S̶", false) { marks.markText("st", "red") }
                Pill(stringResource(R.string.sel_copy), false) { (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager).setPrimaryClip(android.content.ClipData.newPlainText("Pagae", sel.third)); marks.clearText() } } }
            marks.selected?.let { a -> if (v >= 0) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 120.dp).clip(RoundedCornerShape(16.dp)).background(Panel).border(1.dp, Line, RoundedCornerShape(16.dp)).padding(8.dp).horizontalScroll(rememberScrollState())) {
                val cols = if (a.optString("type") in setOf("hl", "ul", "st", "note")) com.ahmetefe.lumen.annot.AnnotEdit.TEXT_COLORS else com.ahmetefe.lumen.annot.AnnotEdit.DRAW_COLORS
                for (c in cols) Box(Modifier.size(28.dp).clip(RoundedCornerShape(14.dp)).background(Color(android.graphics.Color.parseColor(com.ahmetefe.lumen.annot.AnnotEdit.hex(c)))).border(1.dp, Line, RoundedCornerShape(14.dp)).clickable(role = Role.Button) { marks.recolor(c) })
                if (a.optString("type") in setOf("note", "text")) Pill(stringResource(R.string.vm_edit), false) { marks.editSelectedText() }
                Pill(stringResource(R.string.vm_delete), false) { marks.deleteSelected() } } }
            asking?.let { (init, done) -> var t by remember(init) { mutableStateOf(init) }
                Box(Modifier.fillMaxSize().background(Color(0xAA000000)).clickable { asking = null }, contentAlignment = Alignment.Center) {
                    Column(Modifier.padding(24.dp).clip(RoundedCornerShape(16.dp)).background(Panel).clickable(enabled = false) {}.padding(16.dp)) {
                        OutlinedTextField(value = t, onValueChange = { t = it.take(4000) }, minLines = 3, placeholder = { Text(stringResource(R.string.vm_type), color = Dim) },
                            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel), modifier = Modifier.fillMaxWidth())
                        Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) { TextButton(onClick = { asking = null }) { Text(stringResource(R.string.vm_cancel)) }; TextButton(onClick = { asking = null; done(t) }) { Text(stringResource(R.string.sc_done), color = Accent) } } } } }
        }
    }
}

@Composable private fun produceToc(doc: String): androidx.compose.runtime.State<List<PdfOutline.Entry>?> {
    val st = remember { mutableStateOf<List<PdfOutline.Entry>?>(null) }
    LaunchedEffect(doc) { st.value = withContext(Dispatchers.IO) { PdfEngine.fileOf(doc)?.let { PdfOutline.read(it) } ?: emptyList() } }
    return st
}

@Composable private fun Pill(text: String, on: Boolean, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 36.dp).clip(RoundedCornerShape(18.dp)).background(if (on) Accent.copy(alpha = 0.28f) else Panel).border(1.dp, if (on) Accent else Line, RoundedCornerShape(18.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp, vertical = 7.dp), contentAlignment = Alignment.Center) {
        Text(text, color = TextC, fontSize = 13.sp, maxLines = 1) }

/** the marking tools: pens, eraser, shapes, note, text box; colours and widths; undo and redo */
@Composable
private fun MarkBar(m: com.ahmetefe.lumen.viewer.ViewerMarks, savedSig: String?) {
    val v = m.version; var tpl by remember { mutableStateOf(false) }; var signing by remember { mutableStateOf(false) }
    val ctx = LocalContext.current; val scope = rememberCoroutineScope(); val badPic = stringResource(R.string.vm_pic_bad)
    val pickPic = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.GetContent()) { uri -> if (uri == null) return@rememberLauncherForActivityResult
        scope.launch { val r = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { pictureDataUrl(ctx, uri, 1100) }
            if (r != null) m.placeImage(r.first, r.second, 0.4) else android.widget.Toast.makeText(ctx, badPic, android.widget.Toast.LENGTH_SHORT).show() } }
    Column(Modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
            for ((t, id) in listOf("pen" to R.string.vm_pen, "hi" to R.string.vm_hi, "eraser" to R.string.vm_eraser, "rect" to R.string.vm_rect, "ellipse" to R.string.vm_ellipse, "line" to R.string.vm_line, "arrow" to R.string.vm_arrow, "note" to R.string.vm_note, "text" to R.string.vm_text))
                Pill(stringResource(id), m.tool == t) { m.pick(if (m.tool == t) "none" else t); tpl = false }
            Pill(stringResource(R.string.vm_templates), tpl || com.ahmetefe.lumen.annot.Templates.isTpl(m.tool)) { tpl = !tpl }
            Pill(stringResource(R.string.vm_picture), false) { tpl = false; pickPic.launch("image/*") }
            Pill(stringResource(R.string.vm_signature), signing) { tpl = false; signing = true }
            if (m.tool == "pen") Pill(stringResource(R.string.vm_auto), m.auto) { m.auto = !m.auto } }
        if (tpl) TemplateGrid(m.tool) { id -> m.pick("tpl:$id"); tpl = false }
        if (signing) SignaturePad(savedSig, onCancel = { signing = false }) { src, asp -> m.placeImage(src, asp, 0.3); signing = false }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp).horizontalScroll(rememberScrollState())) {
            val cols = if (m.tool == "note" || m.tool == "hi") com.ahmetefe.lumen.annot.AnnotEdit.TEXT_COLORS else com.ahmetefe.lumen.annot.AnnotEdit.DRAW_COLORS
            for (c in cols) Box(Modifier.size(30.dp).clip(RoundedCornerShape(15.dp)).background(Color(android.graphics.Color.parseColor(com.ahmetefe.lumen.annot.AnnotEdit.hex(c)))).border(if (m.color == c) 3.dp else 1.dp, if (m.color == c) Accent else Line, RoundedCornerShape(15.dp)).clickable(role = Role.Button) { m.color = c })
            for ((w, label) in listOf(0.002 to "·", 0.0035 to "•", 0.006 to "●")) Pill(label, m.width == w) { m.width = w }
            TextButton(onClick = { m.undo() }, enabled = v >= 0 && m.edit.canUndo) { Text("↶", color = TextC, fontSize = 20.sp) }; TextButton(onClick = { m.redo() }, enabled = v >= 0 && m.edit.canRedo) { Text("↷", color = TextC, fontSize = 20.sp) }
        }
        Text(stringResource(if (m.tool == "none") R.string.vm_hint_none else if (com.ahmetefe.lumen.annot.Templates.isTpl(m.tool)) R.string.vm_hint_tpl else R.string.vm_hint_tool), color = Dim, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
    }
}

/** page thumbnails (drawn small, a few at a time) */
@Composable
private fun Thumbs(doc: String, sizes: List<FloatArray>, page: Int, onPick: (Int) -> Unit) {
    val cache = remember { HashMap<Int, ImageBitmap>() }
    LazyVerticalGrid(columns = GridCells.Adaptive(96.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.heightIn(max = 460.dp).padding(8.dp)) {
        items(sizes.indices.toList()) { i -> var img by remember(i) { mutableStateOf(cache[i]) }
            LaunchedEffect(i) { if (img == null) img = withContext(Dispatchers.IO) { val w = 200; val h = (w * sizes[i][1] / sizes[i][0]).roundToInt().coerceIn(40, 600); PdfEngine.renderBitmap(doc, i, w, h)?.asImageBitmap() }?.also { cache[i] = it } }
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.clickable(role = Role.Button) { onPick(i) }) {
                Box(Modifier.fillMaxWidth().aspectRatio(sizes[i][0] / sizes[i][1]).border(2.dp, if (i == page) Accent else Line).background(Color.White)) { img?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize()) } }
                Text("${i + 1}", color = if (i == page) Accent else Dim, fontSize = 12.sp, fontWeight = if (i == page) FontWeight.Bold else FontWeight.Normal) } }
    }
}

/** a small drawn icon button (search, contents, pen) so the title keeps its room; read out by its label */
@Composable
private fun Glyph(kind: String, label: String, on: Boolean, onClick: () -> Unit) {
    val c = if (on) Accent else TextC
    Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        androidx.compose.foundation.Canvas(Modifier.size(22.dp)) {
            val w = size.width; val st = androidx.compose.ui.graphics.drawscope.Stroke(width = w * 0.09f, cap = androidx.compose.ui.graphics.StrokeCap.Round)
            when (kind) {
                "search" -> { drawCircle(c, radius = w * 0.3f, center = androidx.compose.ui.geometry.Offset(w * 0.42f, w * 0.42f), style = st); drawLine(c, androidx.compose.ui.geometry.Offset(w * 0.64f, w * 0.64f), androidx.compose.ui.geometry.Offset(w * 0.92f, w * 0.92f), st.width, androidx.compose.ui.graphics.StrokeCap.Round) }
                "toc" -> for ((k, y) in listOf(0.22f, 0.5f, 0.78f).withIndex()) { drawCircle(c, w * 0.06f, androidx.compose.ui.geometry.Offset(w * 0.12f, w * y)); drawLine(c, androidx.compose.ui.geometry.Offset(w * (if (k == 1) 0.36f else 0.3f), w * y), androidx.compose.ui.geometry.Offset(w * 0.92f, w * y), st.width, androidx.compose.ui.graphics.StrokeCap.Round) }
                else -> { drawLine(c, androidx.compose.ui.geometry.Offset(w * 0.2f, w * 0.8f), androidx.compose.ui.geometry.Offset(w * 0.78f, w * 0.22f), w * 0.16f, androidx.compose.ui.graphics.StrokeCap.Round); drawLine(c, androidx.compose.ui.geometry.Offset(w * 0.1f, w * 0.92f), androidx.compose.ui.geometry.Offset(w * 0.24f, w * 0.88f), st.width, androidx.compose.ui.graphics.StrokeCap.Round) }
            }
        }
    }
}

/** the template picker: three groups, each template drawn as its thumbnail with its name */
@Composable
private fun TemplateGrid(current: String, onPick: (String) -> Unit) {
    var group by remember { mutableStateOf(com.ahmetefe.lumen.annot.Templates.get(current)?.group ?: "marks") }
    Column(Modifier.padding(top = 6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { for ((g, _) in com.ahmetefe.lumen.annot.Templates.GROUPS) Pill(stringResource(when (g) { "shapes" -> R.string.tplg_shapes; "layouts" -> R.string.tplg_layouts; else -> R.string.tplg_marks }), group == g) { group = g } }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp).horizontalScroll(rememberScrollState())) {
            for (t in com.ahmetefe.lumen.annot.Templates.ALL.filter { it.group == group }) {
                val name = stringResource(tplName(t.id)); val on = current == "tpl:${t.id}"
                val path = remember(t.id) { androidx.compose.ui.graphics.vector.PathParser().parsePathString(com.ahmetefe.lumen.annot.Templates.path(t.id, 6.0, 6.0, 94.0, 94.0)).toPath() }
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(72.dp).clip(RoundedCornerShape(12.dp)).background(if (on) Accent.copy(alpha = 0.2f) else Panel).border(1.dp, if (on) Accent else Line, RoundedCornerShape(12.dp))
                    .clickable(role = Role.Button, onClickLabel = name) { onPick(t.id) }.padding(6.dp)) {
                    androidx.compose.foundation.Canvas(Modifier.size(44.dp)) { val k = size.width / 100f; scale(k, k, pivot = androidx.compose.ui.geometry.Offset.Zero) { drawPath(path, TextC, style = androidx.compose.ui.graphics.drawscope.Stroke(width = 5f, cap = androidx.compose.ui.graphics.StrokeCap.Round, join = androidx.compose.ui.graphics.StrokeJoin.Round)) } }
                    Text(name, color = Dim, fontSize = 10.sp, maxLines = 2, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                }
            }
        }
    }
}
private fun tplName(id: String) = when (id) { "check" -> R.string.tpl_check; "cross" -> R.string.tpl_cross; "star" -> R.string.tpl_star; "heart" -> R.string.tpl_heart; "question" -> R.string.tpl_question; "exclaim" -> R.string.tpl_exclaim; "arrow" -> R.string.tpl_arrow; "dbl" -> R.string.tpl_dbl; "curve" -> R.string.tpl_curve; "flag" -> R.string.tpl_flag; "ribbon" -> R.string.tpl_ribbon; "bubble" -> R.string.tpl_bubble; "triangle" -> R.string.tpl_triangle; "diamond" -> R.string.tpl_diamond; "pentagon" -> R.string.tpl_pentagon; "hexagon" -> R.string.tpl_hexagon; "octagon" -> R.string.tpl_octagon; "plus" -> R.string.tpl_plus; "ring" -> R.string.tpl_ring; "brace" -> R.string.tpl_brace; "grid2" -> R.string.tpl_grid2; "grid3" -> R.string.tpl_grid3; "table" -> R.string.tpl_table; "list" -> R.string.tpl_list; "ruled" -> R.string.tpl_ruled; "cornell" -> R.string.tpl_cornell; "frame" -> R.string.tpl_frame; "compare" -> R.string.tpl_compare; "mind" -> R.string.tpl_mind; else -> R.string.vm_templates }

/** a picture from the gallery as a data URL no larger than [max] px (PNG when it has transparency, else JPEG), with height / width */
private fun pictureDataUrl(ctx: Context, uri: android.net.Uri, max: Int): Pair<String, Double>? = try {
    val o = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }; ctx.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, o) }
    if (o.outWidth <= 0 || o.outHeight <= 0 || o.outWidth.toLong() * o.outHeight > 80_000_000L) null else {
        var sample = 1; while (o.outWidth / (sample * 2) >= max || o.outHeight / (sample * 2) >= max) sample *= 2
        val raw = ctx.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }) }
        if (raw == null) null else { val k = minOf(1.0, max.toDouble() / maxOf(raw.width, raw.height)); val b = if (k < 1) android.graphics.Bitmap.createScaledBitmap(raw, (raw.width * k).toInt().coerceAtLeast(1), (raw.height * k).toInt().coerceAtLeast(1), true) else raw
            val png = b.hasAlpha(); val out = java.io.ByteArrayOutputStream(); b.compress(if (png) android.graphics.Bitmap.CompressFormat.PNG else android.graphics.Bitmap.CompressFormat.JPEG, 85, out)
            ("data:image/" + (if (png) "png" else "jpeg") + ";base64," + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)) to (b.height.toDouble() / b.width) }
    }
} catch (_: Exception) { null }

/** a signature pad: draw with a finger (dark blue ink, as the web pad), or use the signature saved in the app */
@Composable
private fun SignaturePad(saved: String?, onCancel: () -> Unit, onPlace: (String, Double) -> Unit) {
    val strokes = remember { androidx.compose.runtime.mutableStateListOf<List<androidx.compose.ui.geometry.Offset>>() }; var live by remember { mutableStateOf<List<androidx.compose.ui.geometry.Offset>>(emptyList()) }
    var boxW by remember { mutableIntStateOf(1) }; val ink = Color(0xFF0B1F6B)
    Column(Modifier.padding(top = 8.dp)) {
        Text(stringResource(R.string.vm_sig_title), color = Dim, fontSize = 12.sp)
        Box(Modifier.padding(top = 4.dp).fillMaxWidth().aspectRatio(2.5f).clip(RoundedCornerShape(12.dp)).background(Color.White).onSizeChangedCompat { boxW = it }
            .pointerInput(Unit) { detectDragGestures(onDragStart = { live = listOf(it) }, onDragEnd = { if (live.size > 1) strokes.add(live); live = emptyList() }, onDragCancel = { live = emptyList() }) { ch, _ -> live = live + ch.position } }) {
            androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) { val sw = size.width / 600f * 4.5f
                for (st in strokes + listOf(live)) for (i in 1 until st.size) drawLine(ink, st[i - 1], st[i], sw, androidx.compose.ui.graphics.StrokeCap.Round) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp).horizontalScroll(rememberScrollState())) {
            Pill(stringResource(R.string.vm_sig_place), strokes.isNotEmpty()) { if (strokes.isEmpty()) return@Pill
                val b = android.graphics.Bitmap.createBitmap(600, 240, android.graphics.Bitmap.Config.ARGB_8888); val c = android.graphics.Canvas(b); val k = 600f / boxW
                val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF0B1F6B.toInt(); strokeWidth = 4.5f; strokeCap = android.graphics.Paint.Cap.ROUND; style = android.graphics.Paint.Style.STROKE }
                for (st in strokes) for (i in 1 until st.size) c.drawLine(st[i - 1].x * k, st[i - 1].y * k, st[i].x * k, st[i].y * k, p)
                val out = java.io.ByteArrayOutputStream(); b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out); onPlace("data:image/png;base64," + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP), 0.4) }
            Pill(stringResource(R.string.vm_sig_clear), false) { strokes.clear(); live = emptyList() }
            if (saved != null) Pill(stringResource(R.string.vm_sig_saved), false) { val asp = try { val bytes = android.util.Base64.decode(saved.substringAfter("base64,"), android.util.Base64.DEFAULT)
                val o = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }; android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o); if (o.outWidth > 0) o.outHeight.toDouble() / o.outWidth else 0.4 } catch (_: Exception) { 0.4 }; onPlace(saved, asp) }
            Pill(stringResource(R.string.vm_cancel), false, onCancel)
        }
    }
}
private fun Modifier.onSizeChangedCompat(f: (Int) -> Unit) = this.onSizeChanged { f(maxOf(1, it.width)) }
