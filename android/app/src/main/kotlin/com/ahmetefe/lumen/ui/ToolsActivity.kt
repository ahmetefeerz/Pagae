package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.FileIo
import com.ahmetefe.lumen.PdfEngine
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.tools.PageRanges
import com.ahmetefe.lumen.tools.PdfTools
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Native PDF tools (Compose) for the book that is open: the same tools as the web sheet, written with PdfBox (tools/PdfTools.kt).
 * The book is never changed. New books are handed back to the reader, which adds them to the library (the first one opens);
 * pictures, text and attachments go out through the share sheet.
 */
class ToolsActivity : ComponentActivity() {
    private val made = ArrayList<PdfTools.Out>()
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        val doc = o.optString("doc"); val file = PdfEngine.fileOf(doc)
        if (file == null) { finish(); return }
        val title = o.optString("title").ifBlank { "book" }.replace(Regex("\\.pdf$", RegexOption.IGNORE_CASE), "")
        val io = FileIo(this)
        val tools = PdfTools(this, file, io.incomingDir, title) { i, w, h -> PdfEngine.renderBitmap(doc, i, w, h) }
        setContent { PagaeTheme(content = { ToolsScreen(tools, doc, title, o.optJSONArray("marks") ?: JSONArray(), o.optJSONObject("colors") ?: JSONObject(), o.optString("tool"),
            onBooks = { list -> made.addAll(list) }, share = { f, mime -> share(io, f, mime) }, onBack = { finish() }) }) }
    }
    private fun share(io: FileIo, f: File, mime: String) {
        try { val shared = File(io.sharedDir, f.name); f.copyTo(shared, true); f.delete()
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, io.shareUri(shared)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)) } catch (_: Exception) { }
    }
    override fun finish() {
        if (made.isNotEmpty()) { stash = PdfTools.outJson(made).toString(); setResult(RESULT_OK) } else setResult(RESULT_CANCELED)
        super.finish()
    }
    companion object { @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null
        /** the new books, waiting for the main screen to hand them to the reader */
        @Volatile var stash: String? = null }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent; private val Warn = Color(0xFFFFC46B)
private val TOOLS = listOf("extract" to R.string.pt_extract, "delete" to R.string.pt_delete, "split" to R.string.pt_split, "splitat" to R.string.pt_splitat, "merge" to R.string.pt_merge, "insert" to R.string.pt_insert,
    "rotate" to R.string.pt_rotate, "blank" to R.string.pt_blank, "move" to R.string.pt_move, "flatten" to R.string.pt_flatten, "props" to R.string.pt_props, "clean" to R.string.pt_clean, "redact" to R.string.pt_redact,
    "form" to R.string.pt_form, "files" to R.string.pt_files, "toimg" to R.string.pt_toimg, "totext" to R.string.pt_totext, "compress" to R.string.pt_compress)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ToolsScreen(t: PdfTools, doc: String, title: String, marks: JSONArray, colors: JSONObject, first: String, onBooks: (List<PdfTools.Out>) -> Unit, share: (File, String) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    var tool by remember { mutableStateOf(TOOLS.firstOrNull { it.first == first }?.first ?: "extract") }
    val text = remember { mutableStateMapOf<String, String>() }; val flags = remember { mutableStateMapOf<String, Boolean>() }
    var busy by remember { mutableStateOf(false) }; var note by remember { mutableStateOf<String?>(null) }; var error by remember { mutableStateOf<String?>(null) }; var step by remember { mutableStateOf("") }
    var pages by remember { mutableStateOf(0) }; var props by remember { mutableStateOf<PdfTools.Props?>(null) }; var fields by remember { mutableStateOf<List<PdfTools.Field>?>(null) }
    val cancel = remember { AtomicBoolean(false) }; var pickFor by remember { mutableStateOf("") }
    val rest = remember { FocusRequester() }; LaunchedEffect(Unit) { runCatching { rest.requestFocus() } }
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, v -> r = r.replace("{$i}", v.toString()) }; r }
    fun mb(x: Long) = String.format(Locale.US, "%.1f MB", x / 1048576.0)
    fun words(e: Throwable): String = when (e) {
        is PageRanges.Bad -> when (e.kind) { PageRanges.Bad.Kind.UNREADABLE -> s(R.string.pt_e_unreadable, e.part); PageRanges.Bad.Kind.RANGE -> s(R.string.pt_e_range, e.n); PageRanges.Bad.Kind.MOVE -> s(R.string.pt_e_move) }
        is PdfTools.Problem -> when (e.kind) {
            PdfTools.Problem.Kind.NO_PAGES -> s(R.string.pt_e_nopages); PdfTools.Problem.Kind.ALL_PAGES -> s(R.string.pt_e_all); PdfTools.Problem.Kind.SPLIT_SIZE -> s(R.string.pt_e_split, e.arg); PdfTools.Problem.Kind.CUTS -> s(R.string.pt_e_cuts, e.arg)
            PdfTools.Problem.Kind.LOCKED -> s(R.string.pt_e_locked); PdfTools.Problem.Kind.NOTHING_TO_EXPORT -> s(R.string.pt_e_export); PdfTools.Problem.Kind.NOTHING_FOUND -> s(R.string.pt_e_found); PdfTools.Problem.Kind.NO_FORM -> s(R.string.pt_e_noform)
            PdfTools.Problem.Kind.NO_PHOTOS -> s(R.string.pt_e_photos); PdfTools.Problem.Kind.NO_TEXT -> s(R.string.pt_e_text); PdfTools.Problem.Kind.NO_TERMS -> s(R.string.pt_e_terms); PdfTools.Problem.Kind.BAD_PDF -> s(R.string.pt_e_bad) }
        else -> s(R.string.pt_e_bad)
    }
    /** runs a tool off the main thread; [work] returns the message for the reader */
    fun run(work: () -> String) {
        if (busy) return; busy = true; error = null; note = null; step = s(R.string.pt_working); cancel.set(false)
        t.progress = { i, n -> scope.launch { step = s(R.string.pt_progress, i, n) } }; t.cancelled = { cancel.get() }
        scope.launch { try { note = withContext(Dispatchers.IO) { work() } } catch (e: InterruptedException) { } catch (e: Throwable) { error = words(e) } finally { busy = false; step = "" } }
    }
    fun books(list: List<PdfTools.Out>): String { onBooks(list); return if (list.size > 1) s(R.string.pt_parts, list.size) else s(R.string.pt_saved) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        val name = (try { ctx.contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null } } catch (_: Exception) { null } ?: "other.pdf").replace(Regex("\\.pdf$", RegexOption.IGNORE_CASE), "")
        val forTool = pickFor
        run { val f = File(ctx.cacheDir, "tool-other.pdf"); ctx.contentResolver.openInputStream(uri)!!.use { i -> f.outputStream().use { i.copyTo(it) } }
            try { if (forTool == "merge") books(listOf(t.merge(f, name))) else books(listOf(t.insert(f, text["ins_pos"] ?: "", text["ins_rng"] ?: ""))) } finally { f.delete() } }
    }
    LaunchedEffect(Unit) { pages = withContext(Dispatchers.IO) { try { t.pageCount() } catch (_: Throwable) { 0 } } }
    LaunchedEffect(tool) {
        error = null; note = null
        if (tool == "props" && props == null) props = withContext(Dispatchers.IO) { try { t.props() } catch (e: Throwable) { error = words(e); null } }?.also { p -> text["title"] = p.title; text["author"] = p.author; text["subject"] = p.subject; text["keys"] = p.keywords }
        if (tool == "form" && fields == null) fields = withContext(Dispatchers.IO) { try { t.fields() } catch (e: Throwable) { error = words(e); emptyList() } }?.also { fs -> for (f in fs) { text["f:" + f.name] = f.value; flags["f:" + f.name] = f.value.isNotEmpty() } }
    }
    val tf = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel, focusedLabelColor = Accent, unfocusedLabelColor = Dim)
    @Composable fun input(key: String, label: Int, hint: String = "") = OutlinedTextField(value = text[key] ?: "", onValueChange = { text[key] = it.take(2000) }, singleLine = true, label = { Text(stringResource(label)) }, placeholder = { Text(hint, color = Dim) }, colors = tf, modifier = Modifier.fillMaxWidth().padding(top = 10.dp))
    @Composable fun check(key: String, label: Int, def: Boolean) { val on = flags[key] ?: def
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable(role = Role.Checkbox) { flags[key] = !on }.padding(vertical = 2.dp)) {
            Checkbox(checked = on, onCheckedChange = { flags[key] = it }, colors = CheckboxDefaults.colors(checkedColor = Accent)); Text(stringResource(label), color = TextC, fontSize = 15.sp) } }
    @Composable fun seg(key: String, opts: List<Pair<String, Int>>, def: String) { val cur = text[key] ?: def
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) { for ((v, l) in opts) Chip(stringResource(l), v == cur) { text[key] = v } } }
    @Composable fun go(label: Int, enabled: Boolean = true, act: () -> Unit) = Box(Modifier.padding(top = 16.dp).fillMaxWidth().heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(if (busy || !enabled) Accent.copy(alpha = 0.4f) else Accent).clickable(enabled = !busy && enabled, role = Role.Button, onClick = act), contentAlignment = Alignment.Center) {
        Text(stringResource(label), color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 16.sp) }

    Surface(color = Bg, modifier = Modifier.fillMaxSize().focusRequester(rest).focusable()) {
        Column(Modifier.safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(stringResource(R.string.pt_title), color = TextC, fontSize = 26.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
                    Text("$title" + (if (pages > 0) " · $pages" else ""), color = Dim, fontSize = 13.sp, maxLines = 1) }
                TextButton(onClick = { cancel.set(true); onBack() }) { Text(stringResource(R.string.lib_back)) }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) {
                for ((k, l) in TOOLS) Chip(stringResource(l), k == tool) { if (!busy) tool = k }
            }
            val hint = mapOf("extract" to R.string.pt_h_extract, "delete" to R.string.pt_h_delete, "split" to R.string.pt_h_split, "splitat" to R.string.pt_h_splitat, "merge" to R.string.pt_h_merge, "insert" to R.string.pt_h_insert, "rotate" to R.string.pt_h_rotate,
                "blank" to R.string.pt_h_blank, "move" to R.string.pt_h_move, "flatten" to R.string.pt_h_flatten, "props" to R.string.pt_h_props, "clean" to R.string.pt_h_clean, "redact" to R.string.pt_h_redact, "form" to R.string.pt_h_form, "files" to R.string.pt_h_files,
                "toimg" to R.string.pt_h_toimg, "totext" to R.string.pt_h_totext, "compress" to R.string.pt_h_compress)[tool]!!
            Text(stringResource(hint), color = Dim, fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 16.dp))
            when (tool) {
                "extract" -> { input("extract", R.string.pt_l_extract, "1-3, 7"); go(R.string.pt_create) { run { books(listOf(t.extract(text["extract"] ?: ""))) } } }
                "delete" -> { input("delete", R.string.pt_l_delete, "2, 5-6"); go(R.string.pt_create) { run { books(listOf(t.delete(text["delete"] ?: ""))) } } }
                "split" -> { input("split", R.string.pt_l_split, "20"); go(R.string.pt_create) { run { books(t.split(text["split"] ?: "")) } } }
                "splitat" -> { input("splitat", R.string.pt_l_splitat, "5, 12"); go(R.string.pt_split) { run { books(t.splitAt(text["splitat"] ?: "")) } } }
                "rotate" -> { input("rotate", R.string.pt_l_rotate); go(R.string.pt_create) { run { books(listOf(t.rotate(text["rotate"] ?: ""))) } } }
                "blank" -> { input("blank", R.string.pt_l_blank, "3"); go(R.string.pt_create) { run { books(listOf(t.blank(text["blank"] ?: ""))) } } }
                "move" -> { input("move", R.string.pt_l_move, "5 2"); go(R.string.pt_create) { run { books(listOf(t.move(text["move"] ?: ""))) } } }
                "merge" -> go(R.string.pt_choose) { pickFor = "merge"; pick.launch(arrayOf("application/pdf")) }
                "insert" -> { input("ins_pos", R.string.pt_l_ins_pos, "3"); input("ins_rng", R.string.pt_l_ins_rng, "1-3, 7"); go(R.string.pt_choose_insert) { pickFor = "insert"; pick.launch(arrayOf("application/pdf")) } }
                "flatten" -> go(R.string.pt_create, marks.length() > 0) { run { val c = HashMap<String, String>(); for (k in colors.keys()) c[k] = colors.optString(k); val (o, skipped) = t.flatten(marks, c); books(listOf(o)) + if (skipped > 0) "\n" + s(R.string.pt_r_skipped, skipped) else "" } }
                "props" -> { val p = props
                    if (p == null) Text(stringResource(R.string.pt_reading), color = Dim, modifier = Modifier.padding(top = 10.dp)) else {
                        input("title", R.string.pt_title_f); input("author", R.string.pt_author); input("subject", R.string.pt_subject); input("keys", R.string.pt_keywords)
                        Text(s(R.string.pt_info, p.pages, p.attachments) + "\n" + s(R.string.pt_fonts, if (p.fonts.isEmpty()) s(R.string.pt_nofonts) else p.fonts.joinToString(", ")) + "\n" + s(R.string.pt_creator, listOf(p.creator, p.producer).filter { it.isNotBlank() }.joinToString(" / ").ifEmpty { "—" }),
                            color = Dim, fontSize = 13.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 12.dp))
                        go(R.string.pt_save_props) { run { books(listOf(t.saveProps(text["title"] ?: "", text["author"] ?: "", text["subject"] ?: "", text["keys"] ?: ""))) } } } }
                "clean" -> { check("cl_meta", R.string.pt_c_meta, true); check("cl_att", R.string.pt_c_att, true); check("cl_js", R.string.pt_c_js, true); check("cl_com", R.string.pt_c_com, false); check("cl_link", R.string.pt_c_link, false); check("cl_bm", R.string.pt_c_bm, false)
                    go(R.string.pt_clean) { run { val (o, n) = t.clean(PdfTools.Clean(flags["cl_meta"] ?: true, flags["cl_att"] ?: true, flags["cl_js"] ?: true, flags["cl_com"] ?: false, flags["cl_link"] ?: false, flags["cl_bm"] ?: false)); onBooks(listOf(o)); s(R.string.pt_r_clean, n) } } }
                "redact" -> { input("terms", R.string.pt_l_terms, "Ahmet, 12345"); input("rd_pages", R.string.pt_l_only, "1-10")
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) { for ((k, l) in listOf("mail" to R.string.pt_p_mail, "phone" to R.string.pt_p_phone, "tc" to R.string.pt_p_tc, "iban" to R.string.pt_p_iban)) Chip(stringResource(l), flags["p:$k"] == true) { flags["p:$k"] = flags["p:$k"] != true } }
                    check("rd_clean", R.string.pt_rd_clean, true); Text(stringResource(R.string.pt_rd_note), color = Dim, fontSize = 13.sp, lineHeight = 18.sp)
                    go(R.string.pt_redact) { run { val kinds = listOf("mail", "phone", "tc", "iban").filter { flags["p:$it"] == true }.toSet()
                        val (o, total, pgs) = t.redact((text["terms"] ?: "").split(Regex("[,\\n;]+")), kinds, text["rd_pages"] ?: "", flags["rd_clean"] ?: true); onBooks(listOf(o)); s(R.string.pt_r_redact, total, pgs) } } }
                "form" -> { val fs = fields
                    if (fs == null) Text(stringResource(R.string.pt_reading), color = Dim, modifier = Modifier.padding(top = 10.dp))
                    else if (fs.isEmpty()) Text(stringResource(R.string.pt_no_form), color = TextC, modifier = Modifier.padding(top = 10.dp))
                    else { for (f in fs) when (f.kind) {
                            "text" -> OutlinedTextField(value = text["f:" + f.name] ?: "", onValueChange = { text["f:" + f.name] = it }, label = { Text(f.name) }, colors = tf, modifier = Modifier.fillMaxWidth().padding(top = 10.dp))
                            "check" -> Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(checked = flags["f:" + f.name] == true, onCheckedChange = { flags["f:" + f.name] = it }, colors = CheckboxDefaults.colors(checkedColor = Accent)); Text(f.name, color = TextC) }
                            "radio", "choice" -> { Text(f.name, color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp)); FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { for (op in f.options) Chip(op, (text["f:" + f.name] ?: "") == op) { text["f:" + f.name] = op } } }
                            else -> Text(f.name + ": " + stringResource(R.string.pt_unsupported), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 10.dp)) }
                        check("flat", R.string.pt_flat, false)
                        go(R.string.pt_save_form) { run { val v = HashMap<String, String>(); for (f in fs) v[f.name] = if (f.kind == "check") (if (flags["f:" + f.name] == true) "1" else "") else text["f:" + f.name] ?: ""; books(listOf(t.fill(v, flags["flat"] ?: false))) } } } }
                "files" -> go(R.string.pt_files) { run { val list = t.attachedFiles(); if (list.isEmpty()) s(R.string.pt_no_files) else { scope.launch { for (o in list) share(o.file, "application/octet-stream") }; list.joinToString("\n") { it.name } } } }
                "toimg" -> { input("ti_pages", R.string.pt_l_pages, "1-5"); Text(stringResource(R.string.pt_quality), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp)); seg("ti_q", listOf("1.5" to R.string.pt_normal, "2.5" to R.string.pt_high), "2.5")
                    go(R.string.pt_toimg) { run { val o = t.toImages(text["ti_pages"] ?: "", (text["ti_q"] ?: "2.5").toFloat()); val n = (text["ti_pages"] ?: "").let { if (it.isBlank()) pages else PageRanges.parse(it, pages).size }; scope.launch { share(o.file, "application/zip") }; s(R.string.pt_r_pictures, n) } } }
                "totext" -> { check("tt_marks", R.string.pt_marks, true)
                    go(R.string.pt_totext) { run { val o = t.toText(flags["tt_marks"] ?: true, s(R.string.pt_page)) { i -> PdfEngine.pageText(doc, i) }; scope.launch { share(o.file, "text/plain") }; s(R.string.pt_r_text) } } }
                "compress" -> { Text(stringResource(R.string.pt_strength), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp)); seg("cp", listOf("1" to R.string.pt_light, "2" to R.string.pt_balanced, "3" to R.string.pt_strong), "2")
                    go(R.string.pt_compress) { run { val (o, n, sizes) = t.compress((text["cp"] ?: "2").toInt()); onBooks(listOf(o)); s(R.string.pt_r_compress, n, mb(sizes.first), mb(sizes.second)) } } }
            }
            if (busy) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 14.dp)) { CircularProgressIndicator(color = Accent, strokeWidth = 2.dp, modifier = Modifier.padding(end = 10.dp).heightIn(max = 18.dp)); Text(step, color = Dim, fontSize = 14.sp, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) }
            error?.let { Text(it, color = Warn, fontSize = 15.sp, lineHeight = 21.sp, modifier = Modifier.padding(top = 14.dp).semantics { liveRegion = LiveRegionMode.Assertive }) }
            note?.let { Text(it, color = TextC, fontSize = 15.sp, lineHeight = 21.sp, modifier = Modifier.padding(top = 14.dp).clip(RoundedCornerShape(12.dp)).background(Panel).padding(12.dp).semantics { liveRegion = LiveRegionMode.Polite }) }
            Text(stringResource(R.string.pt_note), color = Dim, fontSize = 12.sp, modifier = Modifier.padding(top = 18.dp, bottom = 24.dp))
        }
    }
}

@Composable private fun Chip(text: String, on: Boolean, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 40.dp).clip(RoundedCornerShape(20.dp)).background(if (on) Accent.copy(alpha = 0.28f) else Panel).border(1.dp, if (on) Accent else Line, RoundedCornerShape(20.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 9.dp), contentAlignment = Alignment.Center) {
        Text(text, color = TextC, fontSize = 14.sp, maxLines = 1) }
