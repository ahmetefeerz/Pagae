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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.office.OfficeEdit
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale

/**
 * Correcting the text of a Word, PowerPoint or Excel file (opened from its pages in the 3D book or the viewer): every paragraph
 * or cell in a list, searchable, changes marked and undoable one by one. Saving writes a new copy (see [OfficeEdit]) that the
 * web app adds to the library and opens; the original stays as it was.
 */
class OfficeEditActivity : ComponentActivity() {
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    private var src: File? = null
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        val file = File(o.optString("path")); val kind = o.optString("kind"); val title = o.optString("title"); src = file
        if (!file.isFile) { finish(); return }
        val loaded = mutableStateOf(held?.takeIf { it.first == file.path }?.second); val failed = mutableStateOf(false)
        if (loaded.value == null) Thread {
            val d = try { OfficeEdit.open(file, kind) } catch (_: Exception) { null } catch (_: OutOfMemoryError) { null }
            runOnUiThread { if (d == null) failed.value = true else { held = file.path to d; loaded.value = d } }
        }.start()
        setContent { PagaeTheme {
            val doc = loaded.value
            if (doc != null) EditScreen(doc, title, onSave = { changes, done -> save(doc, title, changes, done) }, onClose = { finish() })
            else Surface(color = Bg, modifier = Modifier.fillMaxSize()) { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                if (failed.value) Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(24.dp)) {
                    Text(stringResource(R.string.oe_unreadable), color = TextC, fontSize = 15.sp)
                    TextButton(onClick = { finish() }) { Text(stringResource(R.string.lib_back), color = Accent) } }
                else CircularProgressIndicator(color = Accent) } }
        } }
    }
    private fun save(doc: OfficeEdit, title: String, changes: Map<Int, String>, done: (String?) -> Unit) {
        Thread {
            val err = try {
                val dir = com.ahmetefe.lumen.FileIo(this).incomingDir; val name = (title.ifBlank { "Document" }.take(160) + " (" + getString(R.string.oe_suffix) + ")") + "." + doc.kind
                val out = File(dir, "ed" + System.currentTimeMillis().toString(36) + "." + doc.kind)
                doc.save(changes, out)
                stash = JSONArray().put(JSONObject().put("path", out.name).put("name", name).put("open", true)).toString(); null
            } catch (e: Exception) { e.message ?: e.javaClass.simpleName }
            runOnUiThread { done(err); if (err == null) { setResult(RESULT_OK); held = null; finish() } }
        }.start()
    }
    /** the copy made for this screen goes when it closes (the book in the library is the original) */
    override fun onDestroy() { if (isFinishing) { held = null; src?.delete() }; super.onDestroy() }
    companion object {
        @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null
        /** the new copy for the library, as the tools hand theirs over ([{path, name, open}]) */
        @Volatile var stash: String? = null
        /** the opened file while the screen lives (kept across a rotation) */
        private var held: Pair<String, OfficeEdit>? = null
    }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent

@Composable
private fun EditScreen(doc: OfficeEdit, title: String, onSave: (Map<Int, String>, (String?) -> Unit) -> Unit, onClose: () -> Unit) {
    val ctx = LocalContext.current
    val edits = remember { mutableStateMapOf<Int, String>() }
    var q by remember { mutableStateOf("") }; var asking by remember { mutableStateOf(false) }; var saving by remember { mutableStateOf(false) }; var error by remember { mutableStateOf<String?>(null) }
    val changed = edits.count { (id, t) -> doc.items[id].text != t }
    val shown = remember(q) { val low = q.trim().lowercase(); if (low.length < 2) doc.items else doc.items.filter { it.text.lowercase().contains(low) || it.place.lowercase() == low } }
    fun group(g: String) = when { doc.kind == "pptx" -> ctx.getString(R.string.oe_slide).replace("{0}", g.removePrefix("#")); g.isEmpty() -> title; else -> g }
    BackHandler { if (changed > 0) asking = true else onClose() }
    Surface(color = Bg, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.safeDrawingPadding()) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(start = 4.dp, end = 12.dp, top = 6.dp)) {
                IconButton(onClick = { if (changed > 0) asking = true else onClose() }) { Icon(Icons.Filled.Close, stringResource(R.string.lib_back), tint = TextC) }
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.oe_title), color = TextC, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
                    Text(if (changed > 0) stringResource(R.string.oe_changes).replace("{0}", changed.toString()) else title, color = Dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                val can = changed > 0 && !saving
                Box(Modifier.clip(RoundedCornerShape(20.dp)).background(if (can) Accent else Panel).clickable(enabled = can) {
                    saving = true; onSave(edits.toMap()) { err -> saving = false; error = err } }.padding(horizontal = 16.dp, vertical = 9.dp)) {
                    Text(stringResource(R.string.oe_save), color = if (can) Skin.onAccent else Dim, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
            }
            OutlinedTextField(value = q, onValueChange = { q = it.take(120) }, singleLine = true, placeholder = { Text(stringResource(R.string.oe_search), color = Dim) },
                trailingIcon = { if (q.isNotEmpty()) IconButton(onClick = { q = "" }) { Icon(Icons.Filled.Close, stringResource(R.string.lib_clear), tint = Dim) } },
                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp))
            if (doc.items.isEmpty()) Text(stringResource(R.string.oe_none), color = Dim, fontSize = 15.sp, modifier = Modifier.padding(24.dp))
            LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 40.dp), verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                item { Text(stringResource(R.string.oe_note), color = Dim, fontSize = 12.5.sp, modifier = Modifier.padding(bottom = 4.dp)) }
                var last: String? = null
                for (it in shown) {
                    val g = group(it.group); if (g != last) { last = g; item(key = "g" + it.id) { Text(g, color = Accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp).semantics { heading() }) } }
                    item(key = it.id) { ItemRow(it, edits[it.id] ?: it.text, onChange = { v -> edits[it.id] = v }, onUndo = { edits.remove(it.id) }) }
                }
            }
        }
        if (saving) Box(Modifier.fillMaxSize().background(Bg.copy(alpha = 0.6f)), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) { CircularProgressIndicator(color = Accent); Text(stringResource(R.string.oe_saving), color = TextC, modifier = Modifier.padding(top = 12.dp)) } }
    }
    if (asking) AlertDialog(onDismissRequest = { asking = false }, containerColor = Panel, title = { Text(stringResource(R.string.oe_leave), color = TextC) },
        confirmButton = { TextButton(onClick = { asking = false; onClose() }) { Text(stringResource(R.string.oe_discard), color = Accent) } },
        dismissButton = { TextButton(onClick = { asking = false }) { Text(stringResource(R.string.oe_keep), color = TextC) } })
    error?.let { e -> AlertDialog(onDismissRequest = { error = null }, containerColor = Panel, text = { Text(stringResource(R.string.oe_failed).replace("{0}", e), color = TextC) },
        confirmButton = { TextButton(onClick = { error = null }) { Text("OK", color = Accent) } }) }
}

@Composable
private fun ItemRow(it: OfficeEdit.Item, value: String, onChange: (String) -> Unit, onUndo: () -> Unit) {
    val dirty = value != it.text
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Panel).border(1.dp, if (dirty) Accent else Line, RoundedCornerShape(12.dp))) {
        Box(Modifier.width(4.dp).padding(vertical = 0.dp).background(if (dirty) Accent else Panel))
        Column(Modifier.weight(1f).padding(horizontal = 12.dp, vertical = 10.dp)) {
            if (it.place.isNotEmpty()) Text(it.place, color = Dim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            if (it.editable) BasicTextField(value = value, onValueChange = { v -> onChange(v.take(20000)) }, cursorBrush = SolidColor(Accent),
                textStyle = TextStyle(color = TextC, fontSize = if (it.heading) 17.sp else 15.sp, fontWeight = if (it.heading) FontWeight.SemiBold else FontWeight.Normal, lineHeight = if (it.heading) 23.sp else 21.sp),
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = it.place.ifEmpty { it.group } })
            else { Text(it.text, color = Dim, fontSize = 15.sp); Text(stringResource(R.string.oe_locked), color = Dim, fontSize = 11.sp, modifier = Modifier.padding(top = 2.dp)) }
            if (dirty) Text(stringResource(R.string.oe_undo), color = Accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp).clickable(onClick = onUndo))
        }
    }
}
