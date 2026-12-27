package com.ahmetefe.lumen.ui

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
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
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.data.BookRow
import com.ahmetefe.lumen.data.LibrarySort
import com.ahmetefe.lumen.data.LibraryStore
import com.ahmetefe.lumen.data.NativeSettings
import com.ahmetefe.lumen.data.PagaeDb
import com.ahmetefe.lumen.data.LibraryOps
import com.ahmetefe.lumen.data.VIEW_ALL
import com.ahmetefe.lumen.data.VIEW_FAV
import com.ahmetefe.lumen.data.VIEW_TRASH
import com.ahmetefe.lumen.data.arrange
import com.ahmetefe.lumen.data.collectionsOf
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.focusable
import androidx.compose.ui.focus.focusRequester
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.AlertDialog
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.liveRegion
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale
import kotlin.math.abs

/**
 * The native library (Jetpack Compose + Room): the shelf with covers, progress, search, sorting, favourites and collections, in
 * the app's language. Tap a book to open it in Pagae; press and hold (or use the accessibility actions) to rename it, mark it
 * a favourite or delete it; "Add a book" opens the system's file picker. The web app still owns the library: the list is a
 * copy it sends before this opens, and what is changed here is handed back as a list of operations when the screen closes.
 */
class LibraryActivity : ComponentActivity() {
    private val ops = LibraryOps(); private var pickedId: String? = null; private var pickedFile: android.net.Uri? = null
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang
        if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        setContent { PagaeTheme { LibraryScreen(ops, onPick = { id -> pickedId = id; finish() }, onFile = { uri -> pickedFile = uri; finish() }, onBack = { finish() }) } }
    }
    /** however the screen closes, what was changed on the shelf goes back with it */
    override fun finish() {
        val out = Intent(); if (!ops.isEmpty) out.putExtra("ops", ops.json()); pickedId?.let { out.putExtra(EXTRA_ID, it) }
        pickedFile?.let { out.data = it; out.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION) }
        setResult(if (pickedId != null) RESULT_OK else RESULT_CANCELED, out); super.finish()
    }
    companion object { const val EXTRA_ID = "id"; @Volatile var pendingLang: String? = null }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent

@Composable
fun PagaeTheme(content: @Composable () -> Unit) {
    Skin.load(LocalContext.current)   // the user's colours (from the web app or native Settings), read once
    val scheme = if (Skin.light) androidx.compose.material3.lightColorScheme(primary = Accent, onPrimary = Skin.onAccent, background = Bg, onBackground = TextC, surface = Panel, onSurface = TextC, onSurfaceVariant = Dim, outline = Line, secondaryContainer = Accent.copy(alpha = 0.22f), onSecondaryContainer = TextC)
        else darkColorScheme(primary = Accent, onPrimary = Skin.onAccent, background = Bg, onBackground = TextC, surface = Panel, onSurface = TextC, onSurfaceVariant = Dim, outline = Line, secondaryContainer = Accent.copy(alpha = 0.22f), onSecondaryContainer = TextC)
    MaterialTheme(colorScheme = scheme, content = content)
}

@Composable
fun LibraryScreen(ops: LibraryOps, onPick: (String) -> Unit, onFile: (android.net.Uri) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope(); val focus = androidx.compose.ui.platform.LocalFocusManager.current
    var rows by remember { mutableStateOf<List<BookRow>?>(null) }
    var query by rememberSaveable { mutableStateOf("") }; var view by rememberSaveable { mutableStateOf(VIEW_ALL) }
    var menu by remember { mutableStateOf<BookRow?>(null) }; var renaming by remember { mutableStateOf<BookRow?>(null) }; var undo by remember { mutableStateOf<BookRow?>(null) }
    val sort by NativeSettings.sort(ctx).collectAsState(initial = LibrarySort.RECENT)
    LaunchedEffect(Unit) { rows = withContext(Dispatchers.IO) { runCatching { PagaeDb.get(ctx).library().all() }.getOrDefault(emptyList()) } }
    val shown = remember(rows, query, sort, view) { arrange(rows ?: emptyList(), query, sort, view) }
    val colls = remember(rows) { collectionsOf(rows ?: emptyList()) }
    // focus rests on the screen itself, never on the search field unless the reader taps it: otherwise the keyboard would come up on
    // opening the shelf and again each time a menu closes
    val rest = remember { androidx.compose.ui.focus.FocusRequester() }
    LaunchedEffect(menu == null, renaming == null) { if (menu == null && renaming == null) { focus.clearFocus(force = true); runCatching { rest.requestFocus() } } }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) onFile(uri) }
    /** shows the changed row at once and stores it; the web app gets the operation when the screen closes */
    fun apply(next: BookRow, store: (com.ahmetefe.lumen.data.LibraryDao) -> Unit) { rows = rows?.map { if (it.id == next.id) next else it }; scope.launch(Dispatchers.IO) { runCatching { store(PagaeDb.get(ctx).library()) } } }

    Surface(color = Bg, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp).focusRequester(rest).focusable()) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Text(stringResource(R.string.lib_title), color = TextC, fontSize = 26.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
                TextButton(onClick = { picker.launch(arrayOf("application/pdf", "application/epub+zip", "application/vnd.pagae.document", "application/zip", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/plain", "image/*", "application/octet-stream")) }) { Text("+ " + stringResource(R.string.lib_add)) }
                TextButton(onClick = onBack) { Text(stringResource(R.string.lib_back)) }
            }
            Text(stringResource(R.string.lib_preview), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(bottom = 10.dp))
            OutlinedTextField(value = query, onValueChange = { query = it.take(80) }, singleLine = true, placeholder = { Text(stringResource(R.string.lib_search), color = Dim) },
                trailingIcon = { if (query.isNotEmpty()) TextButton(onClick = { query = "" }) { Text("✕", modifier = Modifier.semantics { contentDescription = ctx.getString(R.string.lib_clear) }) } },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel),
                modifier = Modifier.fillMaxWidth())
            val chip = FilterChipDefaults.filterChipColors(containerColor = Panel, labelColor = Dim, selectedContainerColor = Accent.copy(alpha = 0.25f), selectedLabelColor = TextC)
            // shelves: all, favourites, then the reader's own collections
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp).horizontalScroll(rememberScrollState())) {
                FilterChip(selected = view == VIEW_ALL, onClick = { view = VIEW_ALL }, label = { Text(stringResource(R.string.lib_all)) }, colors = chip)
                FilterChip(selected = view == VIEW_FAV, onClick = { view = VIEW_FAV }, label = { Text("★ " + stringResource(R.string.lib_favs)) }, colors = chip)
                for (c in colls) FilterChip(selected = view == "c:$c", onClick = { view = "c:$c" }, label = { Text(c, maxLines = 1) }, colors = chip)
                val nTrash = rows?.count { it.deleted != 0L } ?: 0
                if (nTrash > 0 || view == VIEW_TRASH) FilterChip(selected = view == VIEW_TRASH, onClick = { view = VIEW_TRASH }, label = { Text(stringResource(R.string.lib_trash) + " · " + nTrash) }, colors = chip)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                for ((s, label) in listOf(LibrarySort.RECENT to R.string.lib_sort_recent, LibrarySort.TITLE to R.string.lib_sort_title, LibrarySort.PROGRESS to R.string.lib_sort_progress))
                    FilterChip(selected = sort == s, onClick = { scope.launch { NativeSettings.setSort(ctx, s) } }, label = { Text(stringResource(label)) }, colors = chip)
            }
            when {
                rows == null -> Box(Modifier.fillMaxSize())
                shown.isEmpty() -> Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) { Text(stringResource(if (rows!!.isEmpty()) R.string.lib_empty else R.string.lib_none), color = Dim, fontSize = 15.sp) }
                else -> LazyVerticalGrid(columns = GridCells.Adaptive(150.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(14.dp), contentPadding = PaddingValues(bottom = 24.dp)) {
                    items(shown, key = { it.id }) { b -> BookCard(b, onPick, onMenu = { menu = b }) }
                }
            }
        }
    }
    // after a delete: a bar pinned above the bottom edge, in the accent colour, with the way back
    undo?.let { gone -> Box(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp), contentAlignment = Alignment.BottomCenter) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFF2B3170)).padding(start = 18.dp, end = 6.dp, top = 6.dp, bottom = 6.dp).semantics { liveRegion = androidx.compose.ui.semantics.LiveRegionMode.Polite }) {
            Text(stringResource(R.string.lib_deleted), color = Color.White, fontSize = 15.sp, modifier = Modifier.weight(1f))
            TextButton(onClick = { val back = ops.restore(gone); apply(back) { it.setDeleted(back.id, 0) }; undo = null }) { Text(stringResource(R.string.lib_undo), color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp) } } }
        LaunchedEffect(gone.id) { kotlinx.coroutines.delay(20_000); if (undo?.id == gone.id) undo = null } }
    menu?.let { b ->
        AlertDialog(onDismissRequest = { menu = null }, containerColor = Panel, title = { Text(b.title, color = TextC, maxLines = 2, overflow = TextOverflow.Ellipsis, fontSize = 18.sp) }, confirmButton = {}, dismissButton = { TextButton(onClick = { menu = null }) { Text(stringResource(R.string.lib_cancel)) } },
            text = { Column {
                @Composable fun item(label: String, note: String? = null, danger: Boolean = false, act: () -> Unit) = Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button) { menu = null; act() }.padding(horizontal = 8.dp, vertical = 13.dp)) {
                    Text(label, color = if (danger) Color(0xFFFF8A8A) else TextC, fontSize = 16.sp); if (note != null) Text(note, color = Dim, fontSize = 12.sp) }
                if (b.deleted != 0L) item(stringResource(R.string.lib_restore)) { val n = ops.restore(b); apply(n) { it.setDeleted(n.id, 0) }; if (undo?.id == n.id) undo = null }
                else {
                item(stringResource(R.string.lib_open)) { onPick(b.id) }
                item(stringResource(if (b.fav) R.string.lib_fav_remove else R.string.lib_fav_add)) { val n = ops.favorite(b, !b.fav); apply(n) { it.setFav(n.id, n.fav) } }
                item(stringResource(R.string.lib_rename)) { renaming = b }
                item(stringResource(R.string.lib_delete), stringResource(R.string.lib_delete_note), danger = true) { val n = ops.trash(b, System.currentTimeMillis()); apply(n) { it.setDeleted(n.id, n.deleted) }; undo = n }
                }
            } })
    }
    renaming?.let { b ->
        var name by remember(b.id) { mutableStateOf(b.title) }
        AlertDialog(onDismissRequest = { renaming = null }, containerColor = Panel, title = { Text(stringResource(R.string.lib_rename), color = TextC) },
            text = { OutlinedTextField(value = name, onValueChange = { name = it.take(120) }, singleLine = true, label = { Text(stringResource(R.string.lib_book_title)) }, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedLabelColor = Accent, unfocusedLabelColor = Dim)) },
            confirmButton = { TextButton(enabled = ops.title(name) != null, onClick = { ops.rename(b, name)?.let { n -> apply(n) { it.rename(n.id, n.title) } }; renaming = null }) { Text(stringResource(R.string.lib_save)) } },
            dismissButton = { TextButton(onClick = { renaming = null }) { Text(stringResource(R.string.lib_cancel)) } })
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun BookCard(b: BookRow, onPick: (String) -> Unit, onMenu: () -> Unit) {
    val ctx = LocalContext.current; val pct = (b.progress * 100).toInt(); val more = stringResource(R.string.lib_more)
    val meta = listOfNotNull(b.type.uppercase().ifEmpty { null }, if (b.pages > 0) "${b.pages} ${stringResource(R.string.lib_pages)}" else null, if (pct > 0) "$pct%" else null).joinToString(" · ")
    var cover by remember(b.cover) { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(b.cover) { if (b.cover.isNotEmpty()) cover = withContext(Dispatchers.IO) { runCatching { BitmapFactory.decodeFile(File(LibraryStore.coverDir(ctx), b.cover).path)?.asImageBitmap() }.getOrNull() } }
    Column(Modifier.clip(RoundedCornerShape(14.dp)).background(Panel).combinedClickable(role = Role.Button, onClickLabel = b.title, onLongClickLabel = more, onLongClick = onMenu) { if (b.deleted != 0L) onMenu() else onPick(b.id) }
        .semantics(mergeDescendants = true) { customActions = listOf(CustomAccessibilityAction(more) { onMenu(); true }) }) {
        Box(Modifier.fillMaxWidth().aspectRatio(0.72f)) {
            val c = cover
            if (c != null) Image(c, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            else { val hue = COVERS[abs(b.id.hashCode()) % COVERS.size]
                Box(Modifier.fillMaxSize().background(Brush.linearGradient(listOf(hue, hue.copy(red = hue.red * 0.55f, green = hue.green * 0.55f, blue = hue.blue * 0.55f)))).padding(14.dp), contentAlignment = Alignment.CenterStart) {
                    FitTitle(b.title, Modifier.fillMaxSize()) } }
            if (b.fav) Text("★", color = Color(0xFFFFD54A), fontSize = 18.sp, modifier = Modifier.align(Alignment.TopEnd).padding(8.dp))
        }
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f).padding(start = 10.dp, top = 9.dp, bottom = 9.dp)) {
                Text(b.title, color = TextC, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 18.sp)
                Text(meta, color = Dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
                Spacer(Modifier.height(7.dp))
                LinearProgressIndicator(progress = { b.progress }, color = Accent, trackColor = Color.White.copy(alpha = 0.12f), drawStopIndicator = {}, gapSize = 0.dp, modifier = Modifier.fillMaxWidth().height(3.dp).clip(RoundedCornerShape(3.dp)))
            }
            Box(Modifier.width(44.dp).height(48.dp).clickable(role = Role.Button, onClickLabel = more, onClick = onMenu), contentAlignment = Alignment.Center) { Text("⋮", color = Dim, fontSize = 20.sp) }
        }
    }
}
private val COVERS = listOf(Color(0xFF5A67D6), Color(0xFF2F7D6B), Color(0xFF9A5B3C), Color(0xFF7A4E9C), Color(0xFF3D6FA8), Color(0xFFA3485A))
