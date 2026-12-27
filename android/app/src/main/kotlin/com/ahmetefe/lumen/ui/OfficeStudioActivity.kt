package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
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
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.FileIo
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.office.RunEdit
import com.ahmetefe.lumen.office.SheetDoc
import com.ahmetefe.lumen.office.SlideDoc
import com.ahmetefe.lumen.office.WordDoc
import org.json.JSONObject
import java.io.File
import java.util.Locale

/**
 * The Office editor of 1.7 ("Studio"): a Word, Excel or PowerPoint file of the library opened for real editing - paragraphs with
 * bold / italic / underline / strike / colour / size, alignment, styles, lists, find and replace (Word); cells, formulas, sorting
 * (Excel); slide text, duplicating, moving and deleting slides (PowerPoint) - all written into the file's own XML so the
 * rest of the file stays exactly as it was (see the engines in the office package). Saving writes the edited file into the incoming
 * folder and tells the web app to put it in place of the book ([listener]); a draft is kept every 20 seconds so a closed app loses nothing.
 */
class OfficeStudioActivity : ComponentActivity() {
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    private val loaded = mutableStateOf<Any?>(null); private val failed = mutableStateOf(false); private val restored = mutableStateOf(false)
    private var mine: ((String) -> Unit)? = null
    private lateinit var file: File; private var id = ""; private var pendingTitle = ""; private var kind = ""; private var draft: File? = null; private val dirty = java.util.concurrent.atomic.AtomicBoolean(false)
    private val handler = android.os.Handler(android.os.Looper.getMainLooper())
    private val ticker = object : Runnable { override fun run() { if (dirty.getAndSet(false)) saveDraft(); handler.postDelayed(this, 20_000) } }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN or android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        mine = listener; file = File(o.optString("path")); id = o.optString("id"); val title = o.optString("title"); pendingTitle = title; kind = file.extension.lowercase()
        if (!file.isFile || kind !in setOf("docx", "xlsx", "pptx")) { finish(); return }
        val dir = File(filesDir, "office-drafts").apply { mkdirs() }; draft = draftFile(this, id, kind)
        Thread {
            val d = draft!!; val useDraft = d.isFile && d.length() > 0
            val doc = try { open(if (useDraft) d else file) } catch (_: Exception) { if (useDraft) try { d.delete(); open(file) } catch (_: Exception) { null } else null } catch (_: OutOfMemoryError) { null }
            runOnUiThread { if (doc == null) failed.value = true else { restored.value = useDraft; loaded.value = doc } }
        }.start()
        setContent { PagaeTheme {
            val doc = loaded.value
            Surface(color = Bg, modifier = Modifier.fillMaxSize()) {
                when {
                    doc is WordDoc -> WordStudio(doc, title, restored.value, onChange = { dirty.set(true) }, onSave = { close, done -> save(doc::save, close, done) }, onClose = { finish() }, onLeave = { discard() }, onMore = { a, changed, done -> more(doc::save, a, changed, done) })
                    doc is SheetDoc -> SheetStudio(doc, title, restored.value, onChange = { dirty.set(true) }, onSave = { close, done -> save(doc::save, close, done) }, onClose = { finish() }, onLeave = { discard() }, onMore = { a, changed, done -> more(doc::save, a, changed, done) })
                    doc is SlideDoc -> SlideStudio(doc, title, restored.value, onChange = { dirty.set(true) }, onSave = { close, done -> save(doc::save, close, done) }, onClose = { finish() }, onLeave = { discard() }, onMore = { a, changed, done -> more(doc::save, a, changed, done) })
                    failed.value -> Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(stringResource(R.string.os_unreadable), color = TextC, fontSize = 15.sp); TextButton(onClick = { finish() }) { Text(stringResource(R.string.lib_back), color = Accent) } }
                    else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Accent) }
                }
            }
        } }
        handler.postDelayed(ticker, 20_000)
    }
    private fun open(f: File): Any = when (kind) { "docx" -> WordDoc.open(f); "xlsx" -> SheetDoc.open(f); else -> SlideDoc.open(f) }
    /** the draft is written beside itself and moved into place, so a write cut short never leaves a broken draft; writes of one
     *  document never run at the same time (the slide preview writes it too) */
    private fun saveDraft() { val doc = loaded.value ?: return; val d = draft ?: return; Thread { val tmp = File(d.path + ".part"); try { synchronized(doc) { when (doc) { is WordDoc -> doc.save(tmp); is SheetDoc -> doc.save(tmp); is SlideDoc -> doc.save(tmp) } }; if (!tmp.renameTo(d)) tmp.delete() } catch (_: Throwable) { tmp.delete() } }.start() }
    /** writes the edited file into the incoming folder and hands it to the web app, which puts it in place of the book */
    private fun save(write: (File) -> Unit, close: Boolean, done: (String?) -> Unit = { }, copy: Boolean = false, op: String? = null) {
        Thread {
            val err = try {
                if (!copy) dirty.set(false); val at = System.currentTimeMillis(); val out = File(FileIo(this).incomingDir, "st" + at.toString(36) + "." + kind); synchronized(loaded.value ?: this) { write(out) }
                // the draft holds what was saved until the library says it has it (officeSaved): a full phone loses nothing
                if (!copy) draft?.let { d -> val t = File(d.path + ".save"); out.copyTo(t, true); if (!t.renameTo(d)) t.delete() else d.setLastModified(at) }
                val json = JSONObject().put("id", id).put("path", out.name).put("name", if (copy) copyName() else bookName()).apply { if (copy) put("copy", true); if (op != null) put("op", op) }.toString()
                runOnUiThread { mine?.invoke(json) }; null
            } catch (e: Throwable) { if (!copy) dirty.set(true); e.message ?: e.javaClass.simpleName }
            runOnUiThread { done(err); if (err == null && close) { setResult(RESULT_OK); finish() } }
        }.start()
    }
    /** the book's own name ("rapor.docx"), not the name of the working copy this screen opened */
    private fun bookName() = pendingTitle.ifEmpty { file.nameWithoutExtension } + "." + kind
    /** "name (copy).docx" in the language of the screen */
    private fun copyName(): String { val t = pendingTitle.ifEmpty { file.nameWithoutExtension }; return t + " (" + getString(R.string.os_copy_suffix) + ")." + kind }
    /** the menu: a copy beside the book (the book stays as it was), or the book read as a book / in the viewer - saved first when it changed */
    private fun more(write: (File) -> Unit, action: String, changed: Boolean, done: (String?) -> Unit) {
        when (action) {
            "copy" -> save(write, close = false, done = done, copy = true)
            "book", "viewer" -> if (changed) save(write, close = true, done = done, op = action) else { mine?.invoke(JSONObject().put("id", id).put("op", action).toString()); setResult(RESULT_OK); finish() }
        }
    }
    private fun discard() { draft?.delete(); setResult(RESULT_CANCELED); finish() }
    override fun onStop() { if (dirty.getAndSet(false)) saveDraft(); super.onStop() }
    /** the copy made for this screen goes when it closes (the book in the library is the original; a draft stays until saved or discarded) */
    /** a screen that closes lets go of its own listener only: a new editor opened right after keeps its own */
    override fun onDestroy() { handler.removeCallbacks(ticker); if (isFinishing) { if (::file.isInitialized) file.delete(); if (listener === mine) listener = null }; super.onDestroy() }
    companion object {
        private fun draftFile(ctx: android.content.Context, id: String, kind: String) = File(File(ctx.filesDir, "office-drafts"), id.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "book" } + "." + kind)
        /** [name] is the file the editor handed over ("st<time>.docx"); a draft written after it holds newer work and stays */
        fun dropDraft(ctx: android.content.Context, id: String, name: String) {
            val m = Regex("st([0-9a-z]+)\\.(docx|xlsx|pptx)").matchEntire(name) ?: return; val at = m.groupValues[1].toLongOrNull(36) ?: return
            val d = draftFile(ctx, id, m.groupValues[2]); if (d.isFile && d.lastModified() / 1000 <= at / 1000) d.delete()
        }
        @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null
        /** told, on the main thread, about every saved copy ({id, path, name}); the main screen sets it before the editor opens */
        @Volatile var listener: ((String) -> Unit)? = null
    }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent; private val Warn = Color(0xFFFFC46B)

@Composable private fun Pill(text: String, on: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) {
    Box(Modifier.clip(RoundedCornerShape(18.dp)).background(if (on) Accent else Panel).border(1.dp, if (on) Accent else Line, RoundedCornerShape(18.dp)).clickable(enabled = enabled, onClick = onClick).padding(horizontal = 12.dp, vertical = 7.dp)) {
        Text(text, color = if (on) Skin.onAccent else if (enabled) TextC else Dim, fontSize = 14.sp, maxLines = 1) } }

/** the bar above every studio: close, title, undo, redo and save */
@Composable private fun Bar(title: String, changed: Boolean, saving: Boolean, canUndo: Boolean, canRedo: Boolean, onUndo: () -> Unit, onRedo: () -> Unit, onSave: () -> Unit, onBack: () -> Unit, onMore: ((String) -> Unit)? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(start = 4.dp, end = 12.dp, top = 6.dp)) {
        TextButton(onClick = onBack) { Text("✕", color = TextC, fontSize = 18.sp) }
        Column(Modifier.weight(1f)) { Text(title, color = TextC, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.semantics { heading() })
            if (changed) Text(stringResource(R.string.os_changed), color = Accent, fontSize = 12.sp) }
        TextButton(onClick = onUndo, enabled = canUndo) { Text("↶", fontSize = 20.sp) }
        TextButton(onClick = onRedo, enabled = canRedo) { Text("↷", fontSize = 20.sp) }
        val can = changed && !saving
        Box(Modifier.clip(RoundedCornerShape(20.dp)).background(if (can) Accent else Panel).clickable(enabled = can, onClick = onSave).padding(horizontal = 16.dp, vertical = 9.dp)) {
            Text(stringResource(R.string.os_save), color = if (can) Skin.onAccent else Dim, fontSize = 14.sp, fontWeight = FontWeight.SemiBold) }
        if (onMore != null) { var open by remember { mutableStateOf(false) }
            Box { TextButton(onClick = { open = true }, modifier = Modifier.semantics { contentDescription = "More" }) { Text("⋮", color = TextC, fontSize = 20.sp) }
                androidx.compose.material3.DropdownMenu(expanded = open, onDismissRequest = { open = false }, containerColor = Panel) {
                    for ((a, l) in listOf("copy" to R.string.os_save_copy, "book" to R.string.os_read_book, "viewer" to R.string.os_read_viewer))
                        androidx.compose.material3.DropdownMenuItem(text = { Text(stringResource(l), color = TextC) }, onClick = { open = false; onMore(a) }) } } }
    }
}
/** the ribbon's tabs (Word): one row of words, the chosen one underlined in the accent colour */
@Composable private fun Tabs(tabs: List<Pair<String, String>>, on: String, pick: (String) -> Unit) =
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 8.dp)) { for ((k, l) in tabs) Column(Modifier.clickable { pick(k) }.padding(horizontal = 10.dp, vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(l, color = if (k == on) Accent else Dim, fontSize = 14.sp, fontWeight = if (k == on) FontWeight.SemiBold else FontWeight.Normal)
        Box(Modifier.padding(top = 3.dp).width(28.dp).height(2.dp).background(if (k == on) Accent else Color.Transparent)) } }
@Composable private fun Swatch(color: Color, label: String, onClick: () -> Unit) =
    Box(Modifier.size(34.dp).clip(RoundedCornerShape(17.dp)).background(color).border(1.dp, Line, RoundedCornerShape(17.dp)).clickable(onClick = onClick).semantics { contentDescription = label })
private val INK = listOf("000000", "595959", "C00000", "E36C09", "FFC000", "00B050", "0070C0", "7030A0", "FF66CC")
private val MARKS = listOf("yellow" to 0xFFFFFF00, "green" to 0xFF00FF00, "cyan" to 0xFF00FFFF, "magenta" to 0xFFFF00FF, "red" to 0xFFFF0000, "blue" to 0xFF0000FF, "lightGray" to 0xFFC0C0C0)
private val FONTS = listOf("Calibri", "Times New Roman", "Arial", "Georgia", "Cambria", "Courier New")

@Composable private fun Leave(onKeep: () -> Unit, onSaveClose: () -> Unit, onDiscard: () -> Unit) =
    AlertDialog(onDismissRequest = onKeep, containerColor = Panel, title = { Text(stringResource(R.string.os_leave), color = TextC) },
        confirmButton = { TextButton(onClick = onSaveClose) { Text(stringResource(R.string.os_save), color = Accent) } },
        dismissButton = { Row { TextButton(onClick = onKeep) { Text(stringResource(R.string.os_keep), color = TextC) }; TextButton(onClick = onDiscard) { Text(stringResource(R.string.os_discard), color = Dim) } } })

@Composable private fun Note(text: String, onOk: () -> Unit) = AlertDialog(onDismissRequest = onOk, containerColor = Panel, text = { Text(text, color = TextC) }, confirmButton = { TextButton(onClick = onOk) { Text("OK", color = Accent) } })

@Composable private fun field(value: String, onChange: (String) -> Unit, label: String, modifier: Modifier = Modifier) =
    OutlinedTextField(value = value, onValueChange = onChange, singleLine = true, label = { Text(label) },
        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel, focusedLabelColor = Accent, unfocusedLabelColor = Dim), modifier = modifier)

// ---- Word -------------------------------------------------------------------------------------------------------------------
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun WordStudio(doc: WordDoc, title: String, restored: Boolean, onChange: () -> Unit, onSave: (Boolean, (String?) -> Unit) -> Unit, onClose: () -> Unit, onLeave: () -> Unit, onMore: (String, Boolean, (String?) -> Unit) -> Unit) {
    val ctx = LocalContext.current
    var rev by remember { mutableIntStateOf(0) }; var savedRev by remember { mutableIntStateOf(0) }; var focus by remember { mutableIntStateOf(-1) }; var sel by remember { mutableStateOf(TextRange.Zero) }
    val undo = remember { ArrayList<WordDoc.Snapshot>() }; val redo = remember { ArrayList<WordDoc.Snapshot>() }; var lastKey by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }; var msg by remember { mutableStateOf<String?>(if (restored) ctx.getString(R.string.os_draft) else null) }; var asking by remember { mutableStateOf(false) }; var finding by remember { mutableStateOf(false) }
    val paras = remember(rev) { doc.paragraphs() }
    val blocks = remember(rev) { doc.blocks() }
    /** the list row each paragraph sits in (a table is one row) - for scrolling to a find */
    val itemOf = remember(blocks) { HashMap<Int, Int>().also { m -> blocks.forEachIndexed { i, b -> when (b) { is WordDoc.PBlock -> m[b.p] = i; is WordDoc.Table -> b.rows.forEach { r -> r.forEach { c -> c.forEach { m[it] = i } } }; else -> {} } } } }
    val list = rememberLazyListState(); val scope = rememberCoroutineScope()
    var tab by remember { mutableStateOf("home") }; var query by remember { mutableStateOf("") }
    /** runs [f] on the document after keeping what it was (undo); [key] groups the keystrokes of one paragraph into one undo step */
    fun act(key: String, f: () -> Unit) {
        try { if (key != lastKey || key == "") { undo.add(doc.snapshot()); if (undo.size > 40) undo.removeAt(0); redo.clear() }; lastKey = key; f(); rev++; onChange() }
        catch (e: IllegalStateException) { if (e.message == "locked") msg = ctx.getString(R.string.os_locked) else throw e }
    }
    fun undoStep(from: ArrayList<WordDoc.Snapshot>, to: ArrayList<WordDoc.Snapshot>) { if (from.isEmpty()) return; to.add(doc.snapshot()); doc.restore(from.removeAt(from.size - 1)); lastKey = ""; rev++; onChange() }
    /** the range a format applies to: the selection, or the whole paragraph when nothing is selected */
    fun range(p: WordDoc.Para): Pair<Int, Int> { val a = minOf(sel.start, sel.end); val b = maxOf(sel.start, sel.end); return if (a == b) 0 to p.text.length else a to b }
    fun fmt(f: (WordDoc.Run) -> WordDoc.Run) {
        val p = paras.getOrNull(focus) ?: return; if (p.locked) { msg = ctx.getString(R.string.os_locked); return }
        val (s0, e0) = range(p); act("fmt") { doc.set(p.index, runs = RunEdit.format(p.runs, s0, e0, f)) } }
    /** a look switched on, or off when everything in the range already has it */
    fun toggle(read: (WordDoc.Run) -> Boolean, write: (WordDoc.Run, Boolean) -> WordDoc.Run) {
        val p = paras.getOrNull(focus) ?: return; val (s0, e0) = range(p); val on = RunEdit.all(p.runs, s0, e0, read); fmt { r -> write(r, !on) } }
    BackHandler { if (rev != savedRev) asking = true else onClose() }
    Column(Modifier.safeDrawingPadding().imePadding()) {
        Bar(title, rev != savedRev, saving, undo.isNotEmpty(), redo.isNotEmpty(), { undoStep(undo, redo) }, { undoStep(redo, undo) }, { val at = rev; saving = true; onSave(false) { err -> saving = false; if (err == null) savedRev = at; msg = if (err != null) ctx.getString(R.string.os_failed).replace("{0}", err) else ctx.getString(R.string.os_saved) } }, { if (rev != savedRev) asking = true else onClose() }) { a -> val at = rev; saving = true; onMore(a, rev != savedRev) { err -> saving = false; if (err == null && a != "copy") savedRev = at; msg = if (err != null) ctx.getString(R.string.os_failed).replace("{0}", err) else if (a == "copy") ctx.getString(R.string.os_copied) else null } }
        val cur = paras.getOrNull(focus)
        /** text put in at the cursor (a tab, a line break, the date): the selection, if any, is replaced */
        fun insert(t: String) { val p = cur ?: return; if (p.locked) { msg = ctx.getString(R.string.os_locked); return }
            val a0 = minOf(sel.start, sel.end).coerceIn(0, p.text.length); val b0 = maxOf(sel.start, sel.end).coerceIn(0, p.text.length)
            act("") { doc.set(p.index, runs = RunEdit.edit(p.runs, p.text.substring(0, a0) + t + p.text.substring(b0))) }; sel = TextRange(a0 + t.length) }
        Tabs(listOf("home" to stringResource(R.string.os_t_home), "para" to stringResource(R.string.os_t_para), "insert" to stringResource(R.string.os_t_insert), "look" to stringResource(R.string.os_t_look), "find" to stringResource(R.string.os_find)), tab) { tab = it }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            val on = { f: (WordDoc.Run) -> Boolean -> cur != null && cur.runs.isNotEmpty() && RunEdit.all(cur.runs, 0, cur.text.length, f) }
            when (tab) {
                "home" -> {
                    Pill("B", on { it.b }) { toggle({ it.b }) { r, v -> r.copy(b = v) } }
                    Pill("I", on { it.i }) { toggle({ it.i }) { r, v -> r.copy(i = v) } }
                    Pill("U", on { it.u }) { toggle({ it.u }) { r, v -> r.copy(u = v) } }
                    Pill("S", on { it.s }) { toggle({ it.s }) { r, v -> r.copy(s = v) } }
                    Pill("A+") { fmt { r -> r.copy(size = ((r.size ?: 11.0) + 1).coerceAtMost(72.0)) } }
                    Pill("A−") { fmt { r -> r.copy(size = ((r.size ?: 11.0) - 1).coerceAtLeast(6.0)) } }
                    for (c in INK) Swatch(Color(("FF$c").toLong(16).toInt()), "#$c") { fmt { r -> r.copy(color = c) } }
                    Pill(stringResource(R.string.os_clear)) { fmt { r -> r.copy(b = false, i = false, u = false, s = false, color = null, mark = null, size = null, font = null) } }
                }
                "para" -> {
                    for ((k, l) in listOf("left" to R.string.os_left, "center" to R.string.os_center, "right" to R.string.os_right, "both" to R.string.os_justify)) Pill(stringResource(l), cur?.align == k || (k == "left" && cur != null && cur.align == "")) { cur?.let { p -> act("al") { doc.set(p.index, align = k) } } }
                    Pill("• " + stringResource(R.string.os_bullets), cur?.list?.ordered == false) { cur?.let { p -> act("li") { if (p.list != null && !p.list.ordered) doc.set(p.index, noList = true) else doc.set(p.index, list = doc.listRef(false, p.list?.level ?: 0)) } } }
                    Pill("1. " + stringResource(R.string.os_numbers), cur?.list?.ordered == true) { cur?.let { p -> act("li") { if (p.list != null && p.list.ordered) doc.set(p.index, noList = true) else doc.set(p.index, list = doc.listRef(true, p.list?.level ?: 0)) } } }
                    Pill("⇥") { cur?.let { p -> act("in") { doc.set(p.index, indent = p.indent + 360) } } }
                    Pill("⇤") { cur?.let { p -> act("in") { doc.set(p.index, indent = maxOf(0, p.indent - 360)) } } }
                    for ((k, l) in listOf("normal" to R.string.os_style_normal, "title" to R.string.os_style_title, "h1" to R.string.os_style_h1, "h2" to R.string.os_style_h2, "h3" to R.string.os_style_h3)) Pill(stringResource(l), cur?.style == k) { cur?.let { p -> act("st") { doc.set(p.index, style = k) } } }
                }
                "insert" -> {
                    Pill(stringResource(R.string.os_new_para)) { cur?.let { p -> act("") { focus = doc.insertAfter(p.index) } } }
                    Pill(stringResource(R.string.os_split)) { cur?.let { p -> act("") { val a0 = minOf(sel.start, sel.end); focus = doc.split(p.index, a0.coerceIn(0, p.text.length)) } } }
                    Pill(stringResource(R.string.os_merge)) { cur?.let { p -> act("") { val o = doc.mergeUp(p.index); if (o >= 0) focus = p.index - 1 } } }
                    Pill(stringResource(R.string.os_delete_para)) { cur?.let { p -> act("") { doc.remove(p.index); focus = -1 } } }
                    Pill(stringResource(R.string.os_tab)) { insert("\t") }
                    Pill(stringResource(R.string.os_line_break)) { insert("\n") }
                    Pill(stringResource(R.string.os_date)) { insert(java.text.DateFormat.getDateInstance(java.text.DateFormat.LONG).format(java.util.Date())) }
                }
                "look" -> {
                    Text(stringResource(R.string.os_mark), color = Dim, fontSize = 13.sp)
                    for ((k, c) in MARKS) Swatch(Color(c.toInt()), k) { fmt { r -> r.copy(mark = k) } }
                    Pill(stringResource(R.string.os_nomark)) { fmt { r -> r.copy(mark = null) } }
                    for (f in FONTS) Pill(f, cur != null && cur.runs.isNotEmpty() && cur.runs.all { it.font == f }) { fmt { r -> r.copy(font = f) } }
                }
            }
        }
        if (tab == "find") Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            field(query, { query = it }, stringResource(R.string.os_find), Modifier.weight(1f))
            Pill(stringResource(R.string.os_find_next)) {
                val q = query; if (q.isEmpty()) return@Pill
                val order = paras.indices.map { (focus + 1 + it) % paras.size }
                val hit = order.firstOrNull { paras[it].text.contains(q, ignoreCase = true) }
                if (hit == null) msg = ctx.getString(R.string.os_not_found) else { focus = hit; val i = itemOf[hit] ?: 0; scope.launch { list.animateScrollToItem(i) } } }
            Pill(stringResource(R.string.os_replace)) { finding = true }
        }
        LazyColumn(state = list, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 80.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
            itemsIndexed(blocks, key = { i, _ -> "b$i" }) { _, bl ->
                val row: @Composable (WordDoc.Para) -> Unit = { p -> ParaRow(p, p.index == focus, onFocus = { focus = p.index }, onSel = { if (p.index == focus) sel = it }, onText = { t -> act("t" + p.index) { doc.set(p.index, runs = RunEdit.edit(doc.paragraph(p.index).runs, t)) } }) }
                when (bl) {
                    is WordDoc.PBlock -> paras.getOrNull(bl.p)?.let { row(it) }
                    is WordDoc.Table -> Column(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).border(1.dp, Line, RoundedCornerShape(8.dp)).padding(4.dp)) {
                        Text("▦ " + stringResource(R.string.os_table), color = Dim, fontSize = 11.sp, modifier = Modifier.padding(4.dp))
                        for (r in bl.rows) Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.padding(vertical = 2.dp)) {
                            for (cell in r) Column(Modifier.width(180.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) { for (pi in cell) paras.getOrNull(pi)?.let { row(it) } } } }
                    is WordDoc.Other -> if (bl.kind != "sectPr") Text("🔒 " + stringResource(R.string.os_lock_other), color = Dim, fontSize = 12.sp, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Panel).padding(10.dp))
                }
            }
        }
    }
    if (finding) FindDialog(onClose = { finding = false }, onReplace = { a, b, mc -> var n = 0; act("") { n = doc.replaceAll(a, b, mc) }; n })
    if (saving) Box(Modifier.fillMaxSize().background(Bg.copy(alpha = 0.5f)), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Accent) }
    msg?.let { Note(it) { msg = null } }
    if (asking) Leave(onKeep = { asking = false }, onSaveClose = { asking = false; saving = true; onSave(true) { err -> saving = false; msg = ctx.getString(R.string.os_failed).replace("{0}", err ?: "") } }, onDiscard = { asking = false; onLeave() })
}

/** The field with [text] put in from outside; the caret stays where it was as far as the text allows. The field itself must live on
 *  while its paragraph changes: built anew for every letter typed, it put the caret at the start, and "abc" was written as "cba". */
internal fun keepCaret(f: TextFieldValue, text: String): TextFieldValue = f.copy(text = text, selection = TextRange(f.selection.start.coerceAtMost(text.length), f.selection.end.coerceAtMost(text.length)), composition = null)

@Composable
private fun ParaRow(p: WordDoc.Para, focused: Boolean, onFocus: () -> Unit, onSel: (TextRange) -> Unit, onText: (String) -> Unit) {
    var tf by remember(p.index) { mutableStateOf(TextFieldValue(p.text)) }
    if (tf.text != p.text) tf = keepCaret(tf, p.text)   // undo, replace, Efai: the text came from elsewhere
    val big = when (p.style) { "title" -> 26.sp; "h1" -> 22.sp; "h2" -> 19.sp; "h3" -> 17.sp; else -> (p.runs.firstOrNull()?.size?.sp ?: 15.sp).let { if (it.value < 12f) 12.sp else if (it.value > 24f) 24.sp else it } }
    val first = p.runs.firstOrNull(); val weight = if (p.style != "normal" && p.style != "" || first?.b == true) FontWeight.Bold else FontWeight.Normal
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Panel).border(1.dp, if (focused) Accent else Line, RoundedCornerShape(10.dp)).padding(start = (10 + p.indent / 40).dp.coerceAtMost(120.dp), end = 10.dp, top = 8.dp, bottom = 8.dp)) {
        if (p.list != null) Text(if (p.list.ordered) "${p.list.level + 1}." else "•", color = Dim, fontSize = 15.sp, modifier = Modifier.padding(end = 8.dp))
        if (p.locked) Column(Modifier.weight(1f)) { Text(p.text.ifEmpty { "…" }, color = Dim, fontSize = 15.sp); Text("🔒 " + stringResource(lockText(p.lockReason)), color = Dim, fontSize = 11.sp) }
        else BasicTextField(value = tf, onValueChange = { v -> val changedText = v.text != tf.text; tf = v; onSel(v.selection); if (changedText) onText(v.text) }, cursorBrush = SolidColor(Accent),
            textStyle = TextStyle(color = TextC, fontSize = big, fontWeight = weight, fontStyle = if (first?.i == true) FontStyle.Italic else FontStyle.Normal,
                textDecoration = if (first?.u == true) TextDecoration.Underline else if (first?.s == true) TextDecoration.LineThrough else null,
                textAlign = when (p.align) { "center" -> TextAlign.Center; "right" -> TextAlign.End; "both" -> TextAlign.Justify; else -> TextAlign.Start }, lineHeight = big * 1.4),
            modifier = Modifier.weight(1f).then(Modifier.androidxFocus(onFocus)))
    }
}
/** why a paragraph cannot be changed here, in words */
private fun lockText(reason: String) = when (reason) { "image" -> R.string.os_lock_image; "link" -> R.string.os_lock_link; "field" -> R.string.os_lock_field; "note" -> R.string.os_lock_note; "break" -> R.string.os_lock_break
    "math" -> R.string.os_lock_math; "revision" -> R.string.os_lock_revision; "section" -> R.string.os_lock_section; "other" -> R.string.os_lock_other; else -> R.string.os_locked }
private fun Modifier.androidxFocus(onFocus: () -> Unit): Modifier = this.then(Modifier.onFocusChanged { if (it.isFocused) onFocus() })

@Composable
private fun FindDialog(onClose: () -> Unit, onReplace: (String, String, Boolean) -> Int) {
    var a by remember { mutableStateOf("") }; var b by remember { mutableStateOf("") }; var mc by remember { mutableStateOf(false) }; var n by remember { mutableStateOf<Int?>(null) }
    AlertDialog(onDismissRequest = onClose, containerColor = Panel, title = { Text(stringResource(R.string.os_find), color = TextC) },
        text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            field(a, { a = it.take(200); n = null }, stringResource(R.string.os_find), Modifier.fillMaxWidth()); field(b, { b = it.take(200); n = null }, stringResource(R.string.os_replace_with), Modifier.fillMaxWidth())
            Pill(stringResource(R.string.os_match_case), mc) { mc = !mc }; n?.let { Text(stringResource(R.string.os_replaced).replace("{0}", it.toString()), color = Dim, fontSize = 13.sp) } } },
        confirmButton = { TextButton(onClick = { if (a.isNotEmpty()) n = onReplace(a, b, mc) }) { Text(stringResource(R.string.os_replace_all), color = Accent) } },
        dismissButton = { TextButton(onClick = onClose) { Text(stringResource(R.string.lib_back), color = TextC) } })
}

// ---- Excel ------------------------------------------------------------------------------------------------------------------
@Composable
private fun SheetStudio(doc: SheetDoc, title: String, restored: Boolean, onChange: () -> Unit, onSave: (Boolean, (String?) -> Unit) -> Unit, onClose: () -> Unit, onLeave: () -> Unit, onMore: (String, Boolean, (String?) -> Unit) -> Unit) {
    val ctx = LocalContext.current
    var rev by remember { mutableIntStateOf(0) }; var savedRev by remember { mutableIntStateOf(0) }; var sheet by remember { mutableIntStateOf(0) }; var r by remember { mutableIntStateOf(0) }; var c by remember { mutableIntStateOf(0) }
    var input by remember { mutableStateOf("") }; var saving by remember { mutableStateOf(false) }; var asking by remember { mutableStateOf(false) }; var msg by remember { mutableStateOf<String?>(if (restored) ctx.getString(R.string.os_draft) else null) }
    class Step(val sheet: Int, val r: Int, val c: Int, val before: String, val after: String)
    val undo = remember { ArrayList<Step>() }; val redo = remember { ArrayList<Step>() }
    var freeze by remember { mutableStateOf(false) }; var query by remember { mutableStateOf("") }; var finding by remember { mutableStateOf(false) }
    val list = rememberLazyListState(); val scope = rememberCoroutineScope()
    val (cells, rows0, cols0) = remember(rev, sheet) { doc.cells(sheet) }
    val rows = maxOf(rows0 + 20, 40).coerceAtMost(SheetDoc.MAX_ROWS); val cols = maxOf(cols0 + 3, 8).coerceAtMost(SheetDoc.MAX_COLS)
    fun pick(nr: Int, nc: Int) { r = nr; c = nc; input = doc.input(sheet, nr, nc) }
    fun apply(s: Int, rr: Int, cc: Int, text: String): Boolean = try { doc.set(s, rr, cc, text); rev++; onChange(); true }
        catch (e: IllegalStateException) { msg = ctx.getString(if (e.message == "shared formula") R.string.os_sheet_locked else R.string.os_failed).replace("{0}", e.message ?: ""); false }
        catch (e: IllegalArgumentException) { msg = ctx.getString(R.string.os_outside); false }
    fun commit() { val before = doc.input(sheet, r, c); if (before == input) return; if (apply(sheet, r, c, input)) { undo.add(Step(sheet, r, c, before, input)); redo.clear(); input = doc.input(sheet, r, c) } else input = before }
    fun step(from: ArrayList<Step>, to: ArrayList<Step>, back: Boolean) { if (from.isEmpty()) return; val s = from.removeAt(from.size - 1); if (apply(s.sheet, s.r, s.c, if (back) s.before else s.after)) { to.add(s); sheet = s.sheet; pick(s.r, s.c) } }
    BackHandler { if (rev != savedRev) asking = true else onClose() }
    Column(Modifier.safeDrawingPadding().imePadding()) {
        Bar(title, rev != savedRev, saving, undo.isNotEmpty(), redo.isNotEmpty(), { step(undo, redo, true) }, { step(redo, undo, false) }, { val at = rev; saving = true; onSave(false) { err -> saving = false; if (err == null) savedRev = at; msg = if (err != null) ctx.getString(R.string.os_failed).replace("{0}", err) else ctx.getString(R.string.os_saved) } }, { if (rev != savedRev) asking = true else onClose() }) { a -> commit(); val at = rev; saving = true; onMore(a, rev != savedRev) { err -> saving = false; if (err == null && a != "copy") savedRev = at; msg = if (err != null) ctx.getString(R.string.os_failed).replace("{0}", err) else if (a == "copy") ctx.getString(R.string.os_copied) else null } }
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(SheetDoc.ref(r, c), color = Accent, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.width(48.dp))
            field(input, { input = it.take(2000) }, stringResource(R.string.os_formula), Modifier.weight(1f))
            Pill("✓") { commit() }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            fun sortBy(asc: Boolean) { try { doc.sort(sheet, c, asc, if (r > 0) 1 else 0); undo.clear(); redo.clear(); rev++; onChange(); msg = ctx.getString(R.string.os_sort_note) } catch (e: IllegalStateException) { msg = ctx.getString(R.string.os_sort_refused) } }
            Pill("A→Z") { sortBy(true) }; Pill("Z→A") { sortBy(false) }
            /** a function put into the formula line, around the cells picked so far (the column above the cell, when there is one) */
            for (f in listOf("SUM", "AVERAGE", "MIN", "MAX", "COUNT", "IF", "ROUND")) Pill(f) {
                val above = if (r > 0 && f != "IF" && f != "ROUND") SheetDoc.ref(0, c) + ":" + SheetDoc.ref(r - 1, c) else ""
                input = when { f == "IF" -> "=IF(, , )"; f == "ROUND" -> "=ROUND(" + (if (r > 0) SheetDoc.ref(r - 1, c) else "") + ", 2)"; else -> "=$f($above)" } }
            Pill(stringResource(R.string.os_freeze), freeze) { freeze = !freeze }
            Pill(stringResource(R.string.os_find), finding) { finding = !finding }
        }
        if (finding) Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            field(query, { query = it }, stringResource(R.string.os_find), Modifier.weight(1f))
            Pill(stringResource(R.string.os_find_next)) {
                val q = query; if (q.isEmpty()) return@Pill
                val keys = cells.filter { it.value.value.contains(q, ignoreCase = true) }.keys.sorted(); val here = SheetDoc.key(r, c)
                val k = keys.firstOrNull { it > here } ?: keys.firstOrNull()
                if (k == null) msg = ctx.getString(R.string.os_not_found) else { commit(); pick(k / SheetDoc.MAX_COLS, k % SheetDoc.MAX_COLS); scope.launch { list.animateScrollToItem((r - if (freeze) 1 else 0).coerceAtLeast(0)) } } }
        }
        val hScroll = rememberScrollState(); val cw = 104.dp
        Box(Modifier.weight(1f).fillMaxWidth()) { Column(Modifier.horizontalScroll(hScroll)) {
            Row { Box(Modifier.width(40.dp).height(26.dp).background(Panel)); for (cc in 0 until cols) Box(Modifier.width(cw).height(26.dp).background(if (cc == c) Accent.copy(alpha = 0.25f) else Panel).border(0.5.dp, Line), contentAlignment = Alignment.Center) { Text(SheetDoc.colName(cc), color = Dim, fontSize = 12.sp) } }
            @Composable fun line(rr: Int) {
                Row { Box(Modifier.width(40.dp).height(36.dp).background(if (rr == r) Accent.copy(alpha = 0.25f) else Panel).border(0.5.dp, Line), contentAlignment = Alignment.Center) { Text("${rr + 1}", color = Dim, fontSize = 12.sp) }
                    for (cc in 0 until cols) { val cell = cells[SheetDoc.key(rr, cc)]; val on = rr == r && cc == c
                        Box(Modifier.width(cw).height(36.dp).background(if (on) Accent.copy(alpha = 0.18f) else Bg).border(if (on) 2.dp else 0.5.dp, if (on) Accent else Line).clickable { if (!(on)) { commit(); pick(rr, cc) } }.padding(horizontal = 6.dp), contentAlignment = if (cell?.kind == "n" || cell?.kind == "d") Alignment.CenterEnd else Alignment.CenterStart) {
                            Text(cell?.value ?: "", color = if (cell?.kind == "e") Warn else TextC, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) } } } }
            if (freeze) Box(Modifier.border(1.dp, Accent.copy(alpha = 0.5f))) { line(0) }
            LazyColumn(Modifier.weight(1f), state = list) { items(count = if (freeze) rows - 1 else rows) { i -> line(if (freeze) i + 1 else i) } }
        } }
        if (doc.sheets.size > 1) Row(Modifier.horizontalScroll(rememberScrollState()).padding(8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) { for ((k, n) in doc.sheets.withIndex()) Pill(n, k == sheet) { commit(); sheet = k; pick(0, 0) } }
    }
    LaunchedEffect(sheet) { input = doc.input(sheet, r, c) }
    if (saving) Box(Modifier.fillMaxSize().background(Bg.copy(alpha = 0.5f)), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Accent) }
    msg?.let { Note(it) { msg = null } }
    if (asking) Leave(onKeep = { asking = false }, onSaveClose = { asking = false; saving = true; onSave(true) { err -> saving = false; msg = ctx.getString(R.string.os_failed).replace("{0}", err ?: "") } }, onDiscard = { asking = false; onLeave() })
}

// ---- PowerPoint -------------------------------------------------------------------------------------------------------------
@Composable
private fun SlideStudio(doc: SlideDoc, title: String, restored: Boolean, onChange: () -> Unit, onSave: (Boolean, (String?) -> Unit) -> Unit, onClose: () -> Unit, onLeave: () -> Unit, onMore: (String, Boolean, (String?) -> Unit) -> Unit) {
    val ctx = LocalContext.current
    var rev by remember { mutableIntStateOf(0) }; var savedRev by remember { mutableIntStateOf(0) }; var cur by remember { mutableIntStateOf(0) }; var saving by remember { mutableStateOf(false) }; var asking by remember { mutableStateOf(false) }; var confirmDel by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(if (restored) ctx.getString(R.string.os_draft) else null) }
    /** an undo step: how to take a change back and do it again */
    class Step(val undo: () -> Unit, val redo: () -> Unit)
    val undo = remember { ArrayList<Step>() }; val redo = remember { ArrayList<Step>() }
    val boxes = remember(rev, cur) { doc.boxes(cur.coerceIn(0, doc.slides - 1)) }
    fun done(s: Step?) { if (s != null) { undo.add(s); redo.clear() }; rev++; onChange() }
    fun run(f: () -> Unit) = try { f() } catch (e: IllegalStateException) { msg = ctx.getString(when (e.message) { "last" -> R.string.os_last_slide; "shared parts" -> R.string.os_shared_parts; else -> R.string.os_outside }) }
    fun setText(slide: Int, body: Int, lines: List<String>) { val before = doc.boxes(slide).first { it.body == body }.lines; if (before == lines) return
        doc.setLines(slide, body, lines); done(Step({ doc.setLines(slide, body, before) }, { doc.setLines(slide, body, lines) })) }
    BackHandler { if (rev != savedRev) asking = true else onClose() }
    Column(Modifier.safeDrawingPadding().imePadding()) {
        Bar(title, rev != savedRev, saving, undo.isNotEmpty(), redo.isNotEmpty(),
            { if (undo.isNotEmpty()) { val s = undo.removeAt(undo.size - 1); s.undo(); redo.add(s); rev++; onChange() } }, { if (redo.isNotEmpty()) { val s = redo.removeAt(redo.size - 1); s.redo(); undo.add(s); rev++; onChange() } },
            { val at = rev; saving = true; onSave(false) { err -> saving = false; if (err == null) savedRev = at; msg = if (err != null) ctx.getString(R.string.os_failed).replace("{0}", err) else ctx.getString(R.string.os_saved) } }, { if (rev != savedRev) asking = true else onClose() }) { a -> val at = rev; saving = true; onMore(a, rev != savedRev) { err -> saving = false; if (err == null && a != "copy") savedRev = at; msg = if (err != null) ctx.getString(R.string.os_failed).replace("{0}", err) else if (a == "copy") ctx.getString(R.string.os_copied) else null } }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for (k in 0 until doc.slides) Box(Modifier.clip(RoundedCornerShape(8.dp)).border(2.dp, if (k == cur) Accent else Line, RoundedCornerShape(8.dp)).clickable { cur = k }) { Preview(doc, k, rev, Modifier.width(120.dp)) }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Pill(stringResource(R.string.os_dup_slide)) { run { val at = cur; val n = doc.duplicate(at); cur = n; done(Step({ doc.delete(n); cur = at.coerceAtMost(doc.slides - 1) }, { doc.duplicate(at) })) } }
            Pill("◀ " + stringResource(R.string.os_move_up), enabled = cur > 0) { val a = cur; doc.move(a, a - 1); cur = a - 1; done(Step({ doc.move(a - 1, a) }, { doc.move(a, a - 1) })) }
            Pill(stringResource(R.string.os_move_down) + " ▶", enabled = cur < doc.slides - 1) { val a = cur; doc.move(a, a + 1); cur = a + 1; done(Step({ doc.move(a + 1, a) }, { doc.move(a, a + 1) })) }
            Pill("🗑 " + stringResource(R.string.os_delete_slide)) { confirmDel = true }
            Pill("▶ " + stringResource(R.string.os_present)) { val at = rev; saving = true; onMore("viewer", rev != savedRev) { err -> saving = false; if (err == null) savedRev = at; if (err != null) msg = ctx.getString(R.string.os_failed).replace("{0}", err) } }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(stringResource(R.string.os_slide_n).replace("{0}", (cur + 1).toString()), color = Accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
            Rendered(doc, cur.coerceIn(0, doc.slides - 1), rev)
            if (boxes.isEmpty()) Text(stringResource(R.string.os_no_text), color = Dim, fontSize = 14.sp)
            for (b in boxes) { var t by remember(cur, rev, b.body) { mutableStateOf(b.lines.joinToString("\n")) }
                OutlinedTextField(value = t, onValueChange = { v -> t = v.take(20000); setText(cur, b.body, v.take(20000).split("\n")) }, singleLine = false,
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel),
                    textStyle = TextStyle(fontSize = if (b.title) 18.sp else 15.sp, fontWeight = if (b.title) FontWeight.SemiBold else FontWeight.Normal), modifier = Modifier.fillMaxWidth()) }
        }
    }
    if (confirmDel) AlertDialog(onDismissRequest = { confirmDel = false }, containerColor = Panel, title = { Text(stringResource(R.string.os_confirm_delete), color = TextC) },
        confirmButton = { TextButton(onClick = { confirmDel = false; run { doc.delete(cur); undo.clear(); redo.clear(); cur = cur.coerceAtMost(doc.slides - 1); rev++; onChange() } }) { Text(stringResource(R.string.os_delete_slide), color = Accent) } },
        dismissButton = { TextButton(onClick = { confirmDel = false }) { Text(stringResource(R.string.os_keep), color = TextC) } })
    if (saving) Box(Modifier.fillMaxSize().background(Bg.copy(alpha = 0.5f)), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Accent) }
    msg?.let { Note(it) { msg = null } }
    if (asking) Leave(onKeep = { asking = false }, onSaveClose = { asking = false; saving = true; onSave(true) { err -> saving = false; msg = ctx.getString(R.string.os_failed).replace("{0}", err ?: "") } }, onDiscard = { asking = false; onLeave() })
}

/** the slide as it will look (pictures, shapes, text): the deck as it now is is written to a temp file and drawn by the
 *  shared renderer, a moment after the last change so typing is not slowed */
@Composable
private fun Rendered(doc: SlideDoc, k: Int, rev: Int) {
    val ctx = LocalContext.current; var bmp by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
    LaunchedEffect(k, rev) {
        kotlinx.coroutines.delay(if (bmp == null) 0L else 450L)
        val b = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { try {
            val tmp = java.io.File(ctx.cacheDir, "studio-preview.pptx"); synchronized(doc) { doc.save(tmp) }
            com.ahmetefe.lumen.office.OfficeZip(tmp).use { z -> val p = com.ahmetefe.lumen.office.OfficePptx.read(z); val sl = p.slides.getOrNull(k) ?: return@use null
                val w = 960; val h = (w * p.H.toDouble() / p.W).toInt().coerceIn(1, 2000)
                val pics = HashMap<String, android.graphics.Bitmap?>(); for (it in sl.items) if (it is com.ahmetefe.lumen.office.OfficePptx.Pic && !pics.containsKey(it.path)) pics[it.path] = com.ahmetefe.lumen.office.OfficeDraw.picture(z, it.path, 1200)
                android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888).also { com.ahmetefe.lumen.office.OfficeDraw.slide(android.graphics.Canvas(it), p, sl, w.toFloat(), h.toFloat()) { pics[it] } } }
        } catch (e: Exception) { null } }
        if (b != null) bmp = b
    }
    bmp?.let { androidx.compose.foundation.Image(it.asImageBitmap(), contentDescription = null, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).border(1.dp, Line, RoundedCornerShape(8.dp))) }
}

/** a slide drawn small: every text box at its place with its text, on white */
@Composable
private fun Preview(doc: SlideDoc, k: Int, rev: Int, modifier: Modifier) {
    val bs = remember(rev, k) { doc.boxes(k) }
    BoxWithConstraints(modifier.background(Color.White).height(120.dp * (doc.H.toFloat() / doc.W.toFloat()))) {
        val s = maxWidth.value / doc.W.toFloat()
        for (b in bs) Text(b.lines.joinToString("\n"), color = Color(0xFF222222), fontSize = (if (b.title) 7.sp else 5.sp), maxLines = 6, overflow = TextOverflow.Clip, lineHeight = 7.sp,
            modifier = Modifier.offset((b.x * s).dp, (b.y * s).dp).width(((b.w * s).dp).coerceAtLeast(8.dp)))
    }
}
