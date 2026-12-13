package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.FileIo
import com.ahmetefe.lumen.PdfEngine
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.insight.CompareCore
import com.ahmetefe.lumen.insight.ConceptCore
import com.ahmetefe.lumen.insight.ConceptPaint
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.util.Locale
import kotlin.coroutines.coroutineContext

/**
 * Two ways of looking at a whole book, native (the web's compare.js and conceptmap.js): comparing two PDFs sentence by
 * sentence (what is new in B, what is only in A), and the concept map, its main ideas and how they connect, which the user
 * can rearrange, rename, link and extend. Data in: {mode: "compare"|"cmap", a: {doc, title}, b: {doc, title}, ov}. Back:
 * {mode, ov (the map edits, when changed), find (an idea to look up in the book)}.
 */
class InsightActivity : ComponentActivity() {
    private var result = JSONObject()
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        val mode = o.optString("mode"); val a = o.optJSONObject("a"); val docA = a?.optString("doc").orEmpty()
        if (mode !in setOf("compare", "cmap") || PdfEngine.pageSizes(docA).isNullOrEmpty()) { finish(); return }
        result.put("mode", mode)
        if (mode == "compare") { val b = o.optJSONObject("b"); val docB = b?.optString("doc").orEmpty(); if (PdfEngine.pageSizes(docB).isNullOrEmpty()) { finish(); return }
            setContent { PagaeTheme { CompareScreen(docA, a!!.optString("title"), docB, b!!.optString("title"), share = { t -> shareText(t) }, onBack = { finish() }) } } }
        else { val ov = ConceptCore.Edits.parse(o.optJSONObject("ov"))
            setContent { PagaeTheme { MapScreen(docA, a!!.optString("title"), ov, onEdits = { result.put("ov", it.json()) }, onFind = { result.put("find", it.take(60)); finish() }, share = { bmp -> sharePng(bmp) }, onBack = { finish() }) } } }
    }
    private fun shareText(t: String) { try { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), null)) } catch (_: Exception) { } }
    private fun sharePng(b: Bitmap) { try { val io = FileIo(this); val f = File(io.sharedDir, "pagae-map.png"); f.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, io.shareUri(f)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)) } catch (_: Exception) { } }
    override fun finish() { stash = result.toString(); setResult(RESULT_OK); super.finish() }
    companion object { @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null; @Volatile var stash: String? = null }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent

@Composable private fun Top(title: String, onBack: () -> Unit, extra: @Composable () -> Unit = {}) =
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp)) {
        TextButton(onClick = onBack, modifier = Modifier.semantics { contentDescription = "✕" }) { Text("✕", color = TextC, fontSize = 18.sp) }
        Text(title, color = TextC, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).semantics { heading() }); extra() }
@Composable private fun Chip(text: String, on: Boolean, onClick: () -> Unit) =
    Box(Modifier.clip(RoundedCornerShape(18.dp)).background(if (on) Accent else Panel).border(1.dp, if (on) Accent else Line, RoundedCornerShape(18.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 8.dp)) {
        Text(text, color = if (on) Skin.onAccent else TextC, fontSize = 14.sp) }
@Composable private fun Waiting(text: String) = Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
    CircularProgressIndicator(color = Accent); Spacer(Modifier.height(14.dp)); Text(text, color = Dim, fontSize = 14.sp, modifier = Modifier.padding(horizontal = 24.dp)) }

/** every page's text (null when the PDF engine is gone), with progress */
private suspend fun pagesOf(doc: String, pages: List<Int>, progress: (Int, Int) -> Unit): List<String>? = withContext(Dispatchers.IO) {
    val out = ArrayList<String>(); for ((k, i) in pages.withIndex()) { if (!coroutineContext.isActive) return@withContext null; out.add(PdfEngine.pageText(doc, i) ?: ""); if (k % 3 == 0) progress(k + 1, pages.size) }; out }

// ---- compare ---------------------------------------------------------------------------------------------------------------
@Composable
private fun CompareScreen(docA: String, titleA: String, docB: String, titleB: String, share: (String) -> Unit, onBack: () -> Unit) {
    var note by remember { mutableStateOf("") }; var res by remember { mutableStateOf<CompareCore.Result?>(null) }; var cut by remember { mutableStateOf(false) }; var failed by remember { mutableStateOf(false) }
    var tab by remember { mutableStateOf("added") }
    val reading = stringResource(R.string.in_reading_page); val finding = stringResource(R.string.in_finding)
    LaunchedEffect(Unit) {
        val na = PdfEngine.pageSizes(docA)?.size ?: 0; val nb = PdfEngine.pageSizes(docB)?.size ?: 0
        val pa = pagesOf(docA, (0 until na).toList()) { i, n -> note = reading.replace("{0}", titleA).replace("{1}", "$i").replace("{2}", "$n") } ?: return@LaunchedEffect
        val pb = pagesOf(docB, (0 until nb).toList()) { i, n -> note = reading.replace("{0}", titleB).replace("{1}", "$i").replace("{2}", "$n") } ?: return@LaunchedEffect
        note = finding
        val r = withContext(Dispatchers.Default) { val (sa, sb, c) = CompareCore.cap(CompareCore.sentences(pa), CompareCore.sentences(pb)); if (sa.size < 3 || sb.size < 3) null else { cut = c; CompareCore.diff(sa, sb) } }
        if (r == null) failed = true else res = r
    }
    BackHandler(onBack = onBack)
    Column(Modifier.fillMaxSize().background(Bg).safeDrawingPadding()) {
        Top(stringResource(if (res != null) R.string.in_differences else R.string.in_compare_title), onBack)
        val r = res
        when {
            failed -> Text(stringResource(R.string.in_too_little), color = TextC, fontSize = 15.sp, modifier = Modifier.padding(20.dp))
            r == null -> Waiting(note.ifEmpty { stringResource(R.string.in_reading) })
            else -> {
                val list = if (tab == "added") r.onlyB else r.onlyA
                LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Panel).padding(16.dp)) {
                        Text("${r.similarity}%", color = Accent, fontSize = 34.sp, fontWeight = FontWeight.Bold); Spacer(Modifier.size(12.dp)); Text(stringResource(R.string.in_same), color = Dim, fontSize = 14.sp) } }
                    item { Text("A  $titleA\nB  $titleB", color = Dim, fontSize = 13.sp) }
                    item { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Chip(stringResource(R.string.in_new_in_b).replace("{0}", "${r.onlyB.size}"), tab == "added") { tab = "added" }; Chip(stringResource(R.string.in_only_a).replace("{0}", "${r.onlyA.size}"), tab == "removed") { tab = "removed" } } }
                    if (list.isEmpty()) item { Text(stringResource(R.string.in_nothing), color = Dim, fontSize = 14.sp) }
                    items(list.take(200)) { s -> Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Panel).border(1.dp, if (tab == "added") Color(0x6634D399) else Color(0x66F87171), RoundedCornerShape(12.dp)).padding(12.dp)) {
                        Text(stringResource(R.string.in_page).replace("{0}", "${s.p + 1}"), color = Dim, fontSize = 12.sp); Text(s.t, color = TextC, fontSize = 15.sp, lineHeight = 21.sp) } }
                    if (list.size > 200) item { Text(stringResource(R.string.in_more).replace("{0}", "${list.size - 200}"), color = Dim, fontSize = 13.sp) }
                    if (cut) item { Text(stringResource(R.string.in_cut), color = Dim, fontSize = 13.sp) }
                    item { Chip(stringResource(R.string.in_share_summary), true) { share(CompareCore.summary(r, titleA, titleB)) } }
                }
            }
        }
    }
}

// ---- concept map -----------------------------------------------------------------------------------------------------------
@Composable
private fun MapScreen(doc: String, title: String, ov: ConceptCore.Edits, onEdits: (ConceptCore.Edits) -> Unit, onFind: (String) -> Unit, share: (Bitmap) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val prefs = remember { ctx.getSharedPreferences("insight", Context.MODE_PRIVATE) }
    var base by remember { mutableStateOf<ConceptCore.Map?>(null) }; var note by remember { mutableStateOf("") }; var empty by remember { mutableStateOf(false) }
    var style by remember { mutableIntStateOf(prefs.getInt("style", 0).coerceIn(0, 2)) }; var edit by remember { mutableStateOf(false) }; var sel by remember { mutableStateOf<String?>(null) }
    var linking by remember { mutableStateOf(false) }; var ver by remember { mutableIntStateOf(0) }; var renaming by remember { mutableStateOf<ConceptCore.Shown?>(null) }; var resetting by remember { mutableStateOf(false) }
    var newIdea by remember { mutableStateOf("") }; var boxW by remember { mutableIntStateOf(1) }
    val reading = stringResource(R.string.in_cmap_reading); val heading = stringResource(R.string.in_cmap_heading)
    LaunchedEffect(Unit) {
        val n = PdfEngine.pageSizes(doc)?.size ?: 0; val pt = pagesOf(doc, ConceptCore.sampled(n)) { i, t -> note = reading.replace("{0}", "$i").replace("{1}", "$t") } ?: return@LaunchedEffect
        val m = withContext(Dispatchers.Default) { ConceptCore.build(pt) }; if (m.nodes.size < 3 && ov.add.isEmpty()) empty = true else base = m
    }
    fun saved() { onEdits(ov); ver++ }
    BackHandler { when { renaming != null -> renaming = null; linking -> linking = false; edit -> { edit = false; sel = null }; else -> onBack() } }
    Column(Modifier.fillMaxSize().background(Bg).safeDrawingPadding()) {
        Top(stringResource(R.string.in_cmap_title), onBack) {
            if (base != null) { TextButton(onClick = { edit = !edit; sel = null; linking = false }) { Text(stringResource(if (edit) R.string.in_done else R.string.in_edit), color = if (edit) Accent else TextC) }
                TextButton(onClick = { val m = base ?: return@TextButton; val (nodes, edges) = ConceptCore.assemble(m, ov); val b = Bitmap.createBitmap(1080, 1350, Bitmap.Config.ARGB_8888)
                    ConceptPaint.draw(android.graphics.Canvas(b), nodes, edges, style, title, heading, null, false); share(b) }) { Text(stringResource(R.string.in_share), color = TextC) } } }
        val m = base
        when {
            empty -> Text(stringResource(R.string.in_cmap_little), color = TextC, fontSize = 15.sp, modifier = Modifier.padding(20.dp))
            m == null -> Waiting(note.ifEmpty { stringResource(R.string.in_cmap_reading).replace("{0}", "0").replace("{1}", "…") })
            else -> {
                val (nodes, edges) = remember(m, ver) { ConceptCore.assemble(m, ov) }
                var drag by remember { mutableStateOf<Triple<String, Double, Double>?>(null) }   // the idea being moved and where it is
                val shown = nodes.map { n -> drag?.takeIf { it.first == n.id }?.let { d -> ConceptCore.Shown(n.id, n.label, d.second, d.third, n.r, n.manual) } ?: n }
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(horizontal = 12.dp).horizontalScroll(rememberScrollState())) {
                        for ((i, id) in listOf(R.string.in_style_night, R.string.in_style_paper, R.string.in_style_aurora).withIndex()) Chip(stringResource(id), style == i) { style = i; prefs.edit().putInt("style", i).apply() } }
                    Canvas(Modifier.padding(12.dp).fillMaxWidth().aspectRatio(1080f / 1350f).clip(RoundedCornerShape(14.dp)).onSizeChanged { boxW = maxOf(1, it.width) }
                        .pointerInput(edit, linking, sel, ver) {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false); val k = ConceptCore.W / boxW
                                val px = down.position.x * k; val py = down.position.y * k; val hit = ConceptPaint.pick(nodes, px, py)
                                var moved = false; var last = down.position
                                if (edit && hit != null) {
                                    down.consume()
                                    while (true) { val ev = awaitPointerEvent(); val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                        if (!ch.pressed) break; val dx = (ch.position.x - down.position.x) * k; val dy = (ch.position.y - down.position.y) * k
                                        if (moved || Math.hypot(dx, dy) > 14) { moved = true; ch.consume(); last = ch.position
                                            drag = Triple(hit.id, (hit.x + dx).coerceIn(60.0, 1020.0), (hit.y + dy).coerceIn(240.0, 1230.0)) } }
                                    if (moved) { drag?.let { d -> ov.pos[d.first] = doubleArrayOf(Math.round(d.second).toDouble(), Math.round(d.third).toDouble()) }; drag = null; saved() }
                                    else if (linking && sel != null && hit.id != sel) { ConceptCore.toggleLink(ov, nodes, edges, sel!!, hit.id); linking = false; saved() }
                                    else { sel = if (sel == hit.id) null else hit.id; linking = false }
                                } else {
                                    val up = waitUp(down.id); if (up && hit != null && !edit) onFind(hit.label) else if (up && edit) { sel = null; linking = false }
                                }
                            }
                        }.semantics { contentDescription = nodes.joinToString(", ") { it.label } }) {
                        drawIntoCanvas { c -> val s = size.width / ConceptCore.W.toFloat(); c.nativeCanvas.save(); c.nativeCanvas.scale(s, s); ConceptPaint.draw(c.nativeCanvas, shown, edges, style, title, heading, sel, edit); c.nativeCanvas.restore() }
                    }
                    if (!edit) Text(stringResource(R.string.in_tap_hint), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp))
                    else Column(Modifier.padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(newIdea, { newIdea = it.take(28) }, singleLine = true, placeholder = { Text(stringResource(R.string.in_new_idea)) }, modifier = Modifier.weight(1f),
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { addIdea(ov, newIdea)?.let { sel = it; newIdea = ""; saved() } }))
                            Chip(stringResource(R.string.in_add), true) { addIdea(ov, newIdea)?.let { sel = it; newIdea = ""; saved() } } }
                        val s = nodes.firstOrNull { it.id == sel }
                        if (s != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.horizontalScroll(rememberScrollState())) {
                            Text(s.label, color = TextC, fontWeight = FontWeight.SemiBold); Chip(stringResource(R.string.in_find), false) { onFind(s.label) }; Chip(stringResource(R.string.in_rename), false) { renaming = s }
                            Chip(stringResource(if (linking) R.string.in_link_tap else R.string.in_link), linking) { linking = !linking }; Chip(stringResource(R.string.in_delete), false) { ConceptCore.delete(ov, s); sel = null; saved() } }
                        else Text(stringResource(R.string.in_drag_hint), color = Dim, fontSize = 13.sp)
                        if (!ov.empty) Chip(stringResource(R.string.in_reset), false) { resetting = true }
                    }
                    Spacer(Modifier.height(24.dp))
                }
            }
        }
    }
    renaming?.let { s -> var v by remember(s.id) { mutableStateOf(s.label) }
        AlertDialog(onDismissRequest = { renaming = null }, title = { Text(stringResource(R.string.in_rename_title)) }, text = { OutlinedTextField(v, { v = it.take(28) }, singleLine = true) },
            confirmButton = { TextButton(onClick = { val t = v.trim().replace(Regex("\\s+"), " "); if (t.isNotEmpty()) { ov.ren[s.id] = t.take(28); saved() }; renaming = null }) { Text(stringResource(R.string.in_save)) } },
            dismissButton = { TextButton(onClick = { renaming = null }) { Text(stringResource(R.string.in_cancel)) } }) }
    if (resetting) AlertDialog(onDismissRequest = { resetting = false }, text = { Text(stringResource(R.string.in_reset_q)) },
        confirmButton = { TextButton(onClick = { ov.add.clear(); ov.links.clear(); ov.unlink.clear(); ov.del.clear(); ov.ren.clear(); ov.pos.clear(); sel = null; resetting = false; saved() }) { Text(stringResource(R.string.in_reset)) } },
        dismissButton = { TextButton(onClick = { resetting = false }) { Text(stringResource(R.string.in_cancel)) } })
}
/** a new idea near the middle of the card (its id like the web's: "m:" + time in base 36) */
private fun addIdea(ov: ConceptCore.Edits, raw: String): String? { val v = raw.trim().replace(Regex("\\s+"), " ").take(28); if (v.isEmpty()) return null
    val id = "m:" + java.lang.Long.toString(System.currentTimeMillis(), 36); ov.add.add(ConceptCore.Edits.Added(id, v, 540 + (Math.random() - 0.5) * 300, 760 + (Math.random() - 0.5) * 300)); return id }
/** waits for the finger to lift; false when it moved away (a scroll) */
private suspend fun androidx.compose.ui.input.pointer.AwaitPointerEventScope.waitUp(id: androidx.compose.ui.input.pointer.PointerId): Boolean {
    var dist = 0f; while (true) { val ev = awaitPointerEvent(); val ch = ev.changes.firstOrNull { it.id == id } ?: return false; if (ch.isConsumed) return false
        dist += ch.positionChange().getDistance(); if (dist > viewConfiguration.touchSlop) return false; if (!ch.pressed) return true } }
