package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.notes.Note
import com.ahmetefe.lumen.notes.NotesCore
import com.ahmetefe.lumen.notes.NotesData
import com.ahmetefe.lumen.notes.NotesEdits
import com.ahmetefe.lumen.notes.NotesFilter
import com.ahmetefe.lumen.notes.Summary
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.util.Date
import java.util.Locale

/**
 * Native list of the reader's marks on the open book (Jetpack Compose): highlights, underlines, struck passages, sticky notes and
 * drawings, with the web list's filters (kind, colour, search), grouping (page, colour, date), editing a note, deleting with
 * undo, an on-device summary of the highlights and sharing them as Markdown. The marks are a copy the web app sends; what
 * changed goes back as end states when the screen closes, with the page to jump to if the reader tapped one.
 */
class NotesActivity : ComponentActivity() {
    private var edits: NotesEdits? = null; private var jump = -1
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang
        if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val data = held ?: NotesData.parse(pendingData).also { held = it }; pendingData = null
        val e = heldEdits ?: NotesEdits(data).also { heldEdits = it }; edits = e
        setContent { PagaeTheme(content = { NotesScreen(data, e, onJump = { p -> jump = p; finish() }, onBack = { finish() }) }) }
    }
    override fun finish() {
        val e = edits; val ops = if (e != null && e.changed) e.ops().toString() else null
        if (ops != null || jump >= 0) setResult(RESULT_OK, Intent().putExtra("ops", ops).putExtra("page", jump)) else setResult(RESULT_CANCELED)
        last = (ops ?: "") + "|" + jump
        held = null; heldEdits = null; super.finish()
    }
    companion object {
        @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null
        /** what the last screen handed back ("ops|page"), for the on-device tests */
        @Volatile var last: String? = null
        /** the marks and the edits while the screen lives (kept across a rotation) */
        private var held: NotesData? = null; private var heldEdits: NotesEdits? = null
    }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent
private val DEFAULT_HEX = mapOf("yellow" to "#fde047", "green" to "#86efac", "red" to "#f87171", "blue" to "#93c5fd", "pink" to "#f9a8d4", "black" to "#26262b", "white" to "#fafafa")
private fun hexColor(h: String?) = try { Color(android.graphics.Color.parseColor(h ?: "#fde047")) } catch (_: Exception) { Color(0xFFFDE047) }

/** the names the list shows, in the reader's language */
private class Words(val ctx: Context, val data: NotesData) {
    private fun s(id: Int) = ctx.getString(id)
    fun colorName(c: String): String {
        val m = data.meanings[c] ?: ""; if (m.isNotBlank() && c in NotesData.TEXT_COLORS) return m
        return when (c) { "yellow" -> s(R.string.nt_c_yellow); "green" -> s(R.string.nt_c_green); "red" -> s(R.string.nt_c_red); "blue" -> s(R.string.nt_c_blue); "pink" -> s(R.string.nt_c_pink); "black" -> s(R.string.nt_c_black); "white" -> s(R.string.nt_c_white); else -> c.replaceFirstChar { it.uppercase() } }
    }
    /** what the colour means (only the four meaning colours on text marks have one) */
    fun meaning(a: Note) = if (a.drawing || a.color !in NotesData.TEXT_COLORS) "" else data.meanings[a.color] ?: ""
    fun typeName(a: Note): String = when (a.type) {
        "shape" -> when (a.shape) { "rect" -> s(R.string.nt_t_rect); "ellipse" -> s(R.string.nt_t_ellipse); "line" -> s(R.string.nt_t_line); "arrow" -> s(R.string.nt_t_arrow); else -> s(R.string.nt_t_shape) }
        "ink" -> when (a.tool) { "pen" -> s(R.string.nt_t_pen); "pencil" -> s(R.string.nt_t_pencil); "hi" -> s(R.string.nt_t_hi); else -> s(R.string.nt_t_ink) }
        "hl" -> s(R.string.nt_t_hl); "ul" -> s(R.string.nt_t_ul); "st" -> s(R.string.nt_k_st); "note" -> s(R.string.nt_t_note); "text" -> s(R.string.nt_t_text); "img" -> s(R.string.nt_t_img); else -> a.type
    }
    fun page(n: Int, head: Boolean) = s(if (head) R.string.nt_page_h else R.string.nt_page_l).replace("{0}", n.toString())
    val dates: DateFormat = DateFormat.getDateInstance(DateFormat.MEDIUM, ctx.resources.configuration.locales[0])
    fun label(a: Note) = typeName(a) + " " + colorName(a.color) + " " + a.type
}

@Composable
fun NotesScreen(data: NotesData, edits: NotesEdits, onJump: (Int) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val w = remember(data) { Words(ctx, data) }
    var rev by remember { mutableIntStateOf(0) }                 // bumped whenever [edits] changed: the list is read from it again
    var f by remember { mutableStateOf(NotesFilter()) }
    var editing by remember { mutableStateOf<Note?>(null) }; var summary by remember { mutableStateOf<Summary.Result?>(null) }; var summaryMsg by remember { mutableStateOf<String?>(null) }
    var undoAt by remember { mutableStateOf(0L) }
    val rest = remember { FocusRequester() }; LaunchedEffect(Unit) { runCatching { rest.requestFocus() } }
    LaunchedEffect(undoAt) { if (undoAt > 0) { delay(20_000); undoAt = 0 } }
    @Suppress("UNUSED_VARIABLE") val r = rev
    val visible = edits.visible(); val list = NotesCore.filter(visible, f) { w.label(it) }; val used = NotesCore.colorsUsed(visible)
    val groups = NotesCore.group(list, f.group) { a -> when (f.group) { "color" -> w.colorName(a.color); "date" -> w.dates.format(Date(a.t)); else -> w.page(a.page + 1, true) } }
    val chip = FilterChipDefaults.filterChipColors(containerColor = Panel, labelColor = Dim, selectedContainerColor = Accent.copy(alpha = 0.25f), selectedLabelColor = TextC)
    BackHandler(enabled = editing != null) { editing = null }
    Surface(color = Bg, modifier = Modifier.fillMaxSize().focusRequester(rest).focusable()) {
        Box(Modifier.safeDrawingPadding()) {
            LazyColumn(state = rememberLazyListState(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp), modifier = Modifier.fillMaxSize()) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                        Text(stringResource(R.string.nt_title), color = TextC, fontSize = 26.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
                        TextButton(onClick = onBack) { Text(stringResource(R.string.lib_back)) }
                    }
                    if (data.title.isNotEmpty()) Text(data.title, color = Dim, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(bottom = 10.dp))
                    OutlinedTextField(value = f.q, onValueChange = { f = f.copy(q = it.take(120)) }, singleLine = true, placeholder = { Text(stringResource(R.string.nt_search), color = Dim, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        trailingIcon = { if (f.q.isNotEmpty()) IconButton(onClick = { f = f.copy(q = "") }) { Icon(Icons.Filled.Close, stringResource(R.string.lib_clear), tint = Dim) } },
                        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel), modifier = Modifier.fillMaxWidth())
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) {
                        items(NotesCore.KINDS) { k -> FilterChip(selected = f.type == k, onClick = { f = f.copy(type = k) }, colors = chip, label = { Text(stringResource(when (k) { "hl" -> R.string.nt_k_hl; "ul" -> R.string.nt_k_ul; "st" -> R.string.nt_k_st; "note" -> R.string.nt_k_note; "draw" -> R.string.nt_k_draw; else -> R.string.nt_k_all })) }) }
                    }
                    if (used.size > 1 || f.color != null) LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(used) { c -> FilterChip(selected = f.color == c, onClick = { f = f.copy(color = if (f.color == c) null else c) }, colors = chip,
                            leadingIcon = { Box(Modifier.size(12.dp).clip(CircleShape).background(hexColor(data.hex[c] ?: DEFAULT_HEX[c])).border(1.dp, Color.White.copy(alpha = 0.3f), CircleShape)) }, label = { Text(w.colorName(c)) }) }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 6.dp)) {
                        Text(stringResource(R.string.nt_group), color = Dim, fontSize = 13.sp)
                        for ((g, label) in listOf("page" to R.string.nt_g_page, "color" to R.string.nt_g_color, "date" to R.string.nt_g_date)) FilterChip(selected = f.group == g, onClick = { f = f.copy(group = g) }, colors = chip, label = { Text(stringResource(label)) })
                        Spacer(Modifier.weight(1f))
                        Text(if (list.size == visible.size) stringResource(R.string.nt_items).replace("{0}", visible.size.toString()) else stringResource(R.string.nt_of).replace("{0}", list.size.toString()).replace("{1}", visible.size.toString()),
                            color = Dim, fontSize = 12.sp, maxLines = 1, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                    }
                    if (list.isEmpty()) Text(stringResource(if (visible.isEmpty()) R.string.nt_empty else R.string.nt_empty_filter), color = Dim, fontSize = 15.sp, lineHeight = 21.sp, modifier = Modifier.padding(top = 30.dp))
                }
                for ((name, members) in groups) {
                    item(key = "g:" + name) { Text(name, color = Dim, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 14.dp, bottom = 6.dp).semantics { heading() }) }
                    items(members, key = { "a:" + it.id }) { a -> MarkRow(a, w, hexColor(data.hex[a.color] ?: DEFAULT_HEX[a.color]),
                        open = { if (a.type == "note") editing = a else onJump(a.page) },
                        delete = { edits.remove(a); rev++; undoAt = System.currentTimeMillis() }) }
                }
                if (visible.isNotEmpty()) item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth().padding(top = 18.dp)) {
                        ActionPill(stringResource(R.string.nt_sum), Modifier.weight(1f)) {
                            val text = NotesCore.joined(NotesCore.passages(list))
                            if (text.length < 60) { summary = null; summaryMsg = ctx.getString(R.string.nt_sum_need) }
                            else { val s = Summary.summarize(text, 5); summary = s; summaryMsg = if (s == null) ctx.getString(R.string.nt_sum_need) else null }
                        }
                        ActionPill(stringResource(R.string.nt_share), Modifier.weight(1f)) {
                            if (list.isEmpty()) return@ActionPill
                            val md = NotesCore.markdown(data.title.ifEmpty { ctx.getString(R.string.nt_title) }, ctx.getString(R.string.nt_date_line).replace("{0}", w.dates.format(Date())), list, { w.meaning(it) }, { w.typeName(it) }, ctx.getString(R.string.nt_page_h), ctx.getString(R.string.nt_t_note))
                            try { ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, data.title.ifEmpty { "Pagae" } + " – " + ctx.getString(R.string.nt_title)).putExtra(Intent.EXTRA_TEXT, md), null)) } catch (_: Exception) { }
                        }
                    }
                    val s = summary; val msg = summaryMsg
                    if (s != null) Column(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(14.dp)).background(Panel).padding(16.dp).semantics { liveRegion = LiveRegionMode.Polite }) {
                        Text(stringResource(R.string.nt_sum_title), color = TextC, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        for (b in s.bullets) Row(Modifier.padding(top = 8.dp)) { Text("•", color = Accent, fontSize = 15.sp, modifier = Modifier.width(16.dp)); Text(b, color = TextC, fontSize = 15.sp, lineHeight = 21.sp) }
                        if (s.keywords.isNotEmpty()) Text(stringResource(R.string.nt_keywords) + ": " + s.keywords.joinToString(" · "), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 10.dp))
                        Text(stringResource(R.string.nt_sum_note), color = Dim, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
                    } else if (msg != null) Text(msg, color = Dim, fontSize = 14.sp, modifier = Modifier.padding(top = 12.dp).semantics { liveRegion = LiveRegionMode.Polite })
                    Text(stringResource(R.string.nt_hint), color = Dim, fontSize = 12.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 18.dp))
                }
            }
            if (undoAt > 0 && edits.canUndo) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.align(Alignment.BottomCenter).padding(16.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Accent).padding(start = 16.dp, end = 4.dp).semantics { liveRegion = LiveRegionMode.Polite }) {
                Text(stringResource(R.string.nt_deleted), color = Color.White, fontSize = 15.sp, modifier = Modifier.weight(1f))
                TextButton(onClick = { edits.undoRemove(); rev++; if (!edits.canUndo) undoAt = 0 }) { Text(stringResource(R.string.nt_undo), color = Color.White, fontWeight = FontWeight.SemiBold) }
            }
        }
    }
    val e = editing
    if (e != null) EditNote(e, w, data, onSave = { text, color -> if (edits.edit(e, text, color)) { rev++; editing = null; true } else false },
        onDelete = { edits.remove(e); rev++; undoAt = System.currentTimeMillis(); editing = null }, onGo = { editing = null; onJump(e.page) }, onClose = { editing = null })
}

@Composable private fun ActionPill(text: String, modifier: Modifier, onClick: () -> Unit) =
    Box(modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(14.dp)).background(Panel).border(1.dp, Line, RoundedCornerShape(14.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 10.dp, vertical = 12.dp), contentAlignment = Alignment.Center) {
        Text(text, color = TextC, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 2, overflow = TextOverflow.Ellipsis) }

@Composable private fun MarkRow(a: Note, w: Words, color: Color, open: () -> Unit, delete: () -> Unit) {
    val meaning = w.meaning(a); val head = w.typeName(a) + " · " + w.page(a.page + 1, false) + (if (meaning.isNotEmpty()) " · $meaning" else "")
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(14.dp)).background(Panel).clickable(role = Role.Button, onClick = open).padding(start = 12.dp, top = 12.dp, bottom = 12.dp, end = 2.dp), verticalAlignment = Alignment.Top) {
        Box(Modifier.padding(top = 2.dp).width(5.dp).height(if (a.text.isEmpty()) 18.dp else 38.dp).clip(RoundedCornerShape(3.dp)).background(color).border(1.dp, Color.White.copy(alpha = 0.18f), RoundedCornerShape(3.dp)))
        Column(Modifier.weight(1f).padding(start = 12.dp)) {
            Text(head, color = Dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (a.text.isNotEmpty()) Text(a.text, color = TextC, fontSize = 15.sp, lineHeight = 21.sp, maxLines = 6, overflow = TextOverflow.Ellipsis, textDecoration = if (a.type == "st") TextDecoration.LineThrough else if (a.type == "ul") TextDecoration.Underline else null, modifier = Modifier.padding(top = 3.dp))
        }
        IconButton(onClick = delete) { Icon(Icons.Filled.Delete, stringResource(R.string.nt_delete) + ": " + head, tint = Dim) }
    }
}

@Composable private fun EditNote(a: Note, w: Words, data: NotesData, onSave: (String, String) -> Boolean, onDelete: () -> Unit, onGo: () -> Unit, onClose: () -> Unit) {
    var text by remember(a.id) { mutableStateOf(a.text) }; var color by remember(a.id) { mutableStateOf(if (a.color in NotesData.NOTE_COLORS) a.color else "yellow") }; var warn by remember(a.id) { mutableStateOf(false) }
    AlertDialog(onDismissRequest = onClose, containerColor = Panel, titleContentColor = TextC, textContentColor = TextC,
        title = { Text(stringResource(R.string.nt_edit_title).replace("{0}", (a.page + 1).toString())) },
        text = {
            Column {
                OutlinedTextField(value = text, onValueChange = { text = it.take(20_000); warn = false }, minLines = 3, maxLines = 10,
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent), modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 14.dp)) {
                    for (c in NotesData.NOTE_COLORS) { val on = c == color; val name = w.colorName(c)
                        Box(Modifier.size(34.dp).clip(CircleShape).background(hexColor(data.hex[c] ?: DEFAULT_HEX[c])).border(if (on) 3.dp else 1.dp, if (on) Color.White else Color.White.copy(alpha = 0.25f), CircleShape)
                            .clickable(role = Role.RadioButton) { color = c }.semantics { contentDescription = name; selected = on }) }
                }
                if (warn) Text(stringResource(R.string.nt_write), color = Color(0xFFFFC46B), fontSize = 13.sp, modifier = Modifier.padding(top = 10.dp).semantics { liveRegion = LiveRegionMode.Assertive })
                // every action sits in the body, right under the colours: with the keyboard up the dialog's own button row is hidden
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
                    TextButton(onClick = onDelete) { Text(stringResource(R.string.nt_delete), color = Color(0xFFFF9AA5)) }
                    TextButton(onClick = onGo) { Text(stringResource(R.string.nt_goto), maxLines = 1, overflow = TextOverflow.Ellipsis) }
                    Spacer(Modifier.weight(1f))
                    Box(Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp)).background(Accent).clickable(role = Role.Button) { if (!onSave(text, color)) warn = true }.padding(horizontal = 16.dp, vertical = 10.dp), contentAlignment = Alignment.Center) {
                        Text(stringResource(R.string.nt_save), color = Color.White, fontWeight = FontWeight.SemiBold) }
                }
            }
        },
        confirmButton = {})
}
