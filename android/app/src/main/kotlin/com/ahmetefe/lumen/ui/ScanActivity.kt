package com.ahmetefe.lumen.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.Size
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.ahmetefe.lumen.FileIo
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.scan.Ocr
import com.ahmetefe.lumen.scan.ScanChoice
import com.ahmetefe.lumen.scan.ScanCore
import com.ahmetefe.lumen.scan.ScanImage
import com.ahmetefe.lumen.scan.ScanPage
import com.ahmetefe.lumen.scan.ScanPdf
import com.ahmetefe.lumen.tools.PdfTools
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** the pages of the scan in progress: kept for the whole app process, so turning the phone or leaving for a moment loses nothing */
object ScanSession {
    val pages = mutableStateListOf<ScanPage>()
    /** bumped whenever a page changes (outline, turn, mode...), so pictures of it are made again */
    var version by mutableIntStateOf(0)
    /** a corner let go close to what the detector found sticks to it (on by default) */
    var snap by mutableStateOf(true)
    /** moving a corner moves its partner across the page the mirror way (keeps a straight page square) */
    var sym by mutableStateOf(false)
    /** the camera takes the picture by itself once the page holds still (Auto), or only when the button is pressed (Manual) */
    var auto by mutableStateOf(true)
    /** pages left out of the next PDF (by picture path); they stay in the scan for another PDF */
    val off = mutableStateMapOf<String, Boolean>()
    fun chosen(): List<ScanPage> = ScanChoice.chosen(pages, { it.src.path }, off)
    fun keys(): List<String> = pages.map { it.src.path }
    fun dir(ctx: Context) = File(ctx.cacheDir, "scan-session").apply { mkdirs() }
    fun clear(ctx: Context) { pages.clear(); off.clear(); version++; dir(ctx).listFiles()?.forEach { it.delete() } }
}

/**
 * The native document scanner (Compose + CameraX): pages from the camera - with the page's outline found live and an
 * automatic shot when it holds still - or from photos; each page found, straightened, cleaned and turned; a signature; then a
 * PDF with the recognised text laid invisibly over each page (searchable, selectable). Everything stays on the phone.
 * The PDF is handed back to the reader as a new book.
 */
class ScanActivity : ComponentActivity() {
    private val made = ArrayList<PdfTools.Out>()
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang; if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val o = try { JSONObject(pendingData ?: "{}") } catch (_: Exception) { JSONObject() }
        importSignature(o.optString("sig"))
        val io = FileIo(this)
        setContent { PagaeTheme { ScanScreen(io, o.optString("ocrLang").ifBlank { Ocr.LANGS }, onMade = { made.add(it) }, onOpen = { out -> made.remove(out); made.add(PdfTools.Out(out.file, out.name, true, true)); finish() }, share = { f -> share(io, f) }, openWith = { f -> openWith(io, f) }, shareText = { n, t -> shareText(io, n, t) }, shareFiles = { fs -> shareImageFiles(io, fs) }, onBack = { finish() }) } }
    }
    /** the signature the web scanner kept (a PNG data URL) becomes the native one, once */
    private fun importSignature(url: String) {
        val f = signatureFile(this); if (f.isFile || !url.startsWith("data:image/png;base64,")) return
        try { f.writeBytes(Base64.decode(url.substringAfter(','), Base64.DEFAULT)) } catch (_: Exception) { f.delete() }
    }
    private fun share(io: FileIo, f: File) {
        try { val shared = File(io.sharedDir, f.name); f.copyTo(shared, true)
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, io.shareUri(shared)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)) } catch (_: Exception) { }
    }
    /** the recognised text as a .txt file, handed to the share sheet */
    private fun shareText(io: FileIo, name: String, text: String) {
        try { val f = File(io.sharedDir, name.replace(Regex("[\\\\/:*?\"<>|]+"), " ").trim().ifEmpty { "Scan" } + ".txt"); f.writeText(text)
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_STREAM, io.shareUri(f)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)) } catch (_: Exception) { }
    }
    /** "Open in another app": a copy in the share folder, offered to the apps that show PDFs */
    private fun openWith(io: FileIo, f: File) {
        try { val shared = File(io.sharedDir, f.name); f.copyTo(shared, true); startActivity(io.viewIntent(shared, "application/pdf")) }
        catch (_: android.content.ActivityNotFoundException) { android.widget.Toast.makeText(this, getString(R.string.sc_no_app), android.widget.Toast.LENGTH_LONG).show() } catch (_: Exception) { }
    }
    private fun shareImageFiles(io: FileIo, files: List<File>) {
        try { val uris = ArrayList(files.map { io.shareUri(it) })
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND_MULTIPLE).setType("image/jpeg").putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)) } catch (_: Exception) { }
    }
    override fun finish() {
        if (made.isNotEmpty()) { stash = PdfTools.outJson(made).toString(); setResult(RESULT_OK); ScanSession.clear(this) } else setResult(RESULT_CANCELED)
        super.finish()
    }
    companion object {
        @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null
        /** the new PDF(s), waiting for the main screen to hand them to the reader */
        @Volatile var stash: String? = null
        fun signatureFile(ctx: Context) = File(ctx.filesDir, "scan_signature.png")
    }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent; private val Warn = Color(0xFFFFC46B); private val Good = Color(0xFF6EE7B7)
private val FILTERS = listOf("auto" to R.string.sc_f_auto, "color" to R.string.sc_f_color, "bw" to R.string.sc_f_bw, "grey" to R.string.sc_f_grey, "hc" to R.string.sc_f_hc, "photo" to R.string.sc_f_photo, "orig" to R.string.sc_f_orig)
/** the size / quality choices of the PDF: the photo's own size (92%), high, balanced, small */
private val QUALITY = listOf(Triple(R.string.sc_q_orig, ScanImage.MAX_SRC, 0.92f), Triple(R.string.sc_q_high, ScanImage.MAX_OUT, 0.84f), Triple(R.string.sc_q_bal, 1600, 0.76f), Triple(R.string.sc_q_small, 1200, 0.62f))
/** a page whose words were read with less confidence than this (percent) is flagged on the last screen */
private const val LOW_CONF = 60
private val LANGS = listOf("tur+eng" to "Türkçe + English", "tur" to "Türkçe", "eng" to "English")

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ScanScreen(io: FileIo, firstLang: String, onMade: (PdfTools.Out) -> Unit, onOpen: (PdfTools.Out) -> Unit, share: (File) -> Unit, openWith: (File) -> Unit, shareText: (String, String) -> Unit, shareFiles: (List<File>) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    var view by remember { mutableStateOf(if (ScanSession.pages.isEmpty()) "list" else "list") }
    var sel by remember { mutableIntStateOf(0) }; var busy by remember { mutableStateOf(false) }; var note by remember { mutableStateOf<String?>(null) }
    var confirmLeave by remember { mutableStateOf(false) }
    /** arranging: a page is picked, then moved or deleted with large buttons; a deleted page can be brought back once */
    /** choosing: tapping a page leaves it in or out of the next PDF */
    var choose by remember { mutableStateOf(false) }; var spec by remember { mutableStateOf("") }; var specBad by remember { mutableStateOf(false) }
    val prefs = remember { ctx.getSharedPreferences("pagae_scan", Context.MODE_PRIVATE) }; var intro by remember { mutableStateOf(!prefs.getBoolean("intro_seen", false)) }
    var arrange by remember { mutableStateOf(false) }; var picked by remember { mutableIntStateOf(-1) }; var removed by remember { mutableStateOf<Pair<Int, ScanPage>?>(null) }
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, v -> r = r.replace("{$i}", v.toString()) }; r }
    val pages = ScanSession.pages
    /** photos from the phone's gallery: each read upright, kept, its page found */
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(30)) { uris: List<Uri> ->
        if (uris.isEmpty()) return@rememberLauncherForActivityResult
        busy = true; note = null
        scope.launch {
            var bad = 0
            for (u in uris) { val p = withContext(Dispatchers.IO) { ScanImage.decode(ctx, u, ScanImage.MAX_SRC)?.let { b -> ScanImage.keep(b, ScanSession.dir(ctx)).also { b.recycle() } } }
                if (p == null) bad++ else pages.add(p) }
            busy = false; if (bad > 0) note = s(R.string.sc_bad_photo)
            if (uris.size == 1 && pages.isNotEmpty() && bad == 0) { sel = pages.size - 1; view = "edit" }
        }
    }
    var replaceAt by remember { mutableIntStateOf(-1) }
    /** another photo for the page being edited: it keeps the page's look, paper and signature, and finds its own outline */
    val replacer = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { u: Uri? ->
        val at = replaceAt; if (u == null || at !in pages.indices) return@rememberLauncherForActivityResult
        busy = true; note = null
        scope.launch {
            val old = pages[at]; val n = withContext(Dispatchers.IO) { ScanImage.decode(ctx, u, ScanImage.MAX_SRC)?.let { b -> ScanImage.replace(old, b, ScanSession.dir(ctx)).also { b.recycle() } } }
            busy = false; if (n == null) note = s(R.string.sc_bad_photo) else { val j = pages.indexOf(old); if (j >= 0) { pages[j] = n; old.src.delete(); ScanSession.version++ } }
        }
    }
    BackHandler { when (view) { "list" -> if (pages.isNotEmpty()) confirmLeave = true else onBack(); "done" -> onBack(); else -> view = "list" } }

    Surface(color = Bg, modifier = Modifier.fillMaxSize()) {
        when (view) {
            "camera" -> CameraScreen(onShot = { b -> val p = ScanImage.keep(b, ScanSession.dir(ctx)); Handler(Looper.getMainLooper()).post { pages.add(p) } }, count = pages.size, last = pages.lastOrNull(), onDone = { view = "list" },
                onGallery = { view = "list"; gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) })
            "edit" -> pages.getOrNull(sel).let { if (it == null) LaunchedEffect(Unit) { view = "list" }; it }?.let { p -> EditScreen(p, sel, pages.size, onMove = { d -> val j = sel + d; if (j in pages.indices) { val x = pages[sel]; pages[sel] = pages[j]; pages[j] = x; sel = j } },
                onDelete = { pages.removeAt(sel); p.src.delete(); sel = max(0, min(sel, pages.size - 1)); if (pages.isEmpty()) view = "list" },
                onDuplicate = { val c = p.duplicate(ScanSession.dir(ctx)); pages.add(sel + 1, c); sel += 1; ScanSession.version++ },
                onReplace = { replaceAt = sel; replacer.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                onSign = { view = "sign" }, onDone = { view = "list" }) }
            "sign" -> pages.getOrNull(sel)?.let { p -> SignScreen(p, onDone = { ScanSession.version++; view = "edit" }) }
            "export" -> ExportScreen(io, firstLang, onDone = { out -> onMade(out); doneOut = out; view = "done" }, onBack = { view = "list" })
            "done" -> doneOut?.let { out -> DoneScreen(io, out, onOpen = { onOpen(out) }, onShare = { share(out.file) }, onOpenWith = { openWith(out.file) }, onMore = { doneOut = null; choose = true; arrange = false; view = "list" }, onShareText = { shareText(out.file.nameWithoutExtension, lastText) }, onShareImages = { scope.launch { busy = true; val fs = withContext(Dispatchers.IO) { shareImages(io, out.file.nameWithoutExtension) }; busy = false; if (fs.isNotEmpty()) shareFiles(fs) } }, onAgain = { ScanSession.clear(ctx); doneOut = null; view = "list" }, onBack = onBack) }
            else -> Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.sc_title), color = TextC, fontSize = 26.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
                    TextButton(onClick = { if (pages.isNotEmpty()) confirmLeave = true else onBack() }) { Text(stringResource(R.string.lib_back)) }
                }
                Steps(if (pages.isEmpty()) 0 else 1)
                if (intro) Intro { intro = false; prefs.edit().putBoolean("intro_seen", true).apply() }
                if (!arrange) Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 12.dp)) {
                    Big(stringResource(R.string.sc_camera), Modifier.weight(1f), primary = pages.isEmpty()) { view = "camera" }
                    Big(stringResource(R.string.sc_gallery), Modifier.weight(1f), primary = false) { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
                }
                if (busy) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 12.dp)) { CircularProgressIndicator(color = Accent, strokeWidth = 2.dp, modifier = Modifier.size(18.dp)); Text("  " + stringResource(R.string.sc_reading), color = Dim, fontSize = 14.sp) }
                note?.let { Text(it, color = Warn, fontSize = 14.sp, modifier = Modifier.padding(top = 10.dp).semantics { liveRegion = LiveRegionMode.Polite }) }
                if (pages.isEmpty()) Box(Modifier.weight(1f).verticalScroll(rememberScrollState())) { EmptyScan() }
                else {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp)) {
                        val nOn = ScanSession.chosen().size
                        Text(when { arrange -> stringResource(R.string.sc_arrange_hint); choose -> s(R.string.sc_sel_n, nOn, pages.size); nOn < pages.size -> s(R.string.sc_sel_n, nOn, pages.size) + " · " + stringResource(R.string.sc_tap_edit); else -> s(R.string.sc_pages, pages.size) + " · " + stringResource(R.string.sc_tap_edit) },
                            color = Dim, fontSize = 13.sp, modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
                        if (!arrange) TextButton(onClick = { choose = !choose; specBad = false }) { Text(stringResource(if (choose) R.string.sc_done else R.string.sc_select)) }
                        if (!choose) TextButton(onClick = { arrange = !arrange; picked = -1; removed = null }) { Text(stringResource(if (arrange) R.string.sc_done else R.string.sc_arrange)) }
                    }
                    if (choose) Column(Modifier.padding(bottom = 8.dp)) {
                        Text(stringResource(R.string.sc_select_hint), color = Dim, fontSize = 13.sp, lineHeight = 18.sp)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                            Chip(stringResource(R.string.sc_all), ScanSession.off.isEmpty()) { ScanSession.off.clear(); spec = "" }
                            Chip(stringResource(R.string.sc_none), ScanSession.chosen().isEmpty()) { ScanSession.off.clear(); for (k in ScanSession.keys()) ScanSession.off[k] = true; spec = "" }
                            OutlinedTextField(value = spec, onValueChange = { spec = it.take(60); specBad = false }, singleLine = true, isError = specBad, label = { Text(stringResource(R.string.sc_pick_spec), fontSize = 12.sp) },
                                keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(imeAction = androidx.compose.ui.text.input.ImeAction.Done),
                                keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { val o = ScanChoice.offFor(spec, ScanSession.keys()); if (o == null) specBad = true else { ScanSession.off.clear(); for (k in o) ScanSession.off[k] = true } }),
                                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel, focusedLabelColor = Accent, unfocusedLabelColor = Dim),
                                modifier = Modifier.weight(1f))
                        }
                        if (specBad) Text(stringResource(R.string.sc_spec_bad), color = Warn, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp).semantics { liveRegion = LiveRegionMode.Polite })
                    }
                    LazyVerticalGrid(columns = GridCells.Adaptive(104.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
                        itemsIndexed(pages, key = { _, p -> p.src.path }) { i, p -> val k = p.src.path; Thumb(p, i, picked = arrange && picked == i, out = ScanSession.off[k] == true, showCheck = choose || ScanSession.off.isNotEmpty()) {
                            when { arrange -> picked = if (picked == i) -1 else i; choose -> if (ScanSession.off[k] == true) ScanSession.off.remove(k) else ScanSession.off[k] = true; else -> { sel = i; view = "edit" } } } }
                        if (!arrange && !choose) item(key = "add") { AddTile { view = "camera" } }
                    }
                    if (arrange) Column(Modifier.padding(vertical = 10.dp)) {
                        removed?.let { r -> Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }) {
                            Text(stringResource(R.string.sc_deleted), color = Dim, fontSize = 14.sp, modifier = Modifier.weight(1f))
                            TextButton(onClick = { pages.add(min(r.first, pages.size), r.second); picked = min(r.first, pages.size - 1); removed = null }) { Text(stringResource(R.string.sc_undo)) } } }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            val ok = picked in pages.indices
                            Act(stringResource(R.string.sc_earlier), Modifier.weight(1f), ok && picked > 0) { val x = pages[picked]; pages[picked] = pages[picked - 1]; pages[picked - 1] = x; picked -= 1 }
                            Act(stringResource(R.string.sc_later), Modifier.weight(1f), ok && picked < pages.size - 1) { val x = pages[picked]; pages[picked] = pages[picked + 1]; pages[picked + 1] = x; picked += 1 }
                            Act(stringResource(R.string.sc_delete), Modifier.weight(1f), ok, warn = true) { removed?.second?.src?.delete(); removed = picked to pages[picked]; pages.removeAt(picked); picked = -1; if (pages.isEmpty()) arrange = false }
                        }
                    }
                    else { val nOn = ScanSession.chosen().size
                        Box(Modifier.padding(vertical = 12.dp).fillMaxWidth().heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(if (nOn > 0) Accent else Accent.copy(alpha = 0.35f)).clickable(enabled = nOn > 0, role = Role.Button) { choose = false; view = "export" }, contentAlignment = Alignment.Center) {
                            Text(if (nOn > 0) s(R.string.sc_make_n, nOn) else stringResource(R.string.sc_none_chosen), color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 16.sp) } }
                }
            }
        }
        if (confirmLeave) Box(Modifier.fillMaxSize().background(Color(0xAA000000)).clickable { confirmLeave = false }, contentAlignment = Alignment.Center) {
            Column(Modifier.padding(24.dp).clip(RoundedCornerShape(18.dp)).background(Panel).padding(20.dp)) {
                Text(stringResource(R.string.sc_discard), color = TextC, fontSize = 17.sp)
                Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth().padding(top = 14.dp)) {
                    TextButton(onClick = { confirmLeave = false }) { Text(stringResource(R.string.sc_keep)) }
                    TextButton(onClick = { confirmLeave = false; ScanSession.clear(ctx); onBack() }) { Text(stringResource(R.string.sc_discard_yes), color = Warn) }
                }
            }
        }
    }
}
private var doneOut by mutableStateOf<PdfTools.Out?>(null)

@Composable private fun Big(text: String, modifier: Modifier, primary: Boolean, onClick: () -> Unit) =
    Box(modifier.heightIn(min = 56.dp).clip(RoundedCornerShape(16.dp)).background(if (primary) Accent else Panel).border(1.dp, if (primary) Accent else Line, RoundedCornerShape(16.dp)).clickable(role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Text(text, color = if (primary) Color.White else TextC, fontWeight = FontWeight.SemiBold, fontSize = 16.sp) }
@Composable private fun Chip(text: String, on: Boolean, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 40.dp).clip(RoundedCornerShape(20.dp)).background(if (on) Accent.copy(alpha = 0.28f) else Panel).border(1.dp, if (on) Accent else Line, RoundedCornerShape(20.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 9.dp), contentAlignment = Alignment.Center) {
        Text(text, color = TextC, fontSize = 14.sp, maxLines = 1) }

/** a large action of the arrange bar (greyed out when it cannot be used) */
@Composable private fun Act(text: String, modifier: Modifier, enabled: Boolean, warn: Boolean = false, onClick: () -> Unit) =
    Box(modifier.heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(Panel).border(1.dp, if (enabled) (if (warn) Warn else Line) else Line.copy(alpha = 0.4f), RoundedCornerShape(14.dp)).clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = 6.dp), contentAlignment = Alignment.Center) {
        Text(text, color = if (!enabled) Dim.copy(alpha = 0.5f) else if (warn) Warn else TextC, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, lineHeight = 17.sp) }
/** where the scan stands: capture, adjust, save (the current step is bright) */
@Composable private fun Steps(at: Int) {
    val ctx = LocalContext.current; val names = listOf(R.string.sc_step_capture, R.string.sc_step_adjust, R.string.sc_step_save)
    Row(Modifier.padding(top = 6.dp).fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = names.mapIndexed { i, id -> "${i + 1}. " + ctx.getString(id) }.joinToString(", ") }, verticalAlignment = Alignment.CenterVertically) {
        names.forEachIndexed { i, id -> Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(22.dp).clip(CircleShape).background(if (i <= at) Accent else Panel).border(1.dp, if (i <= at) Accent else Line, CircleShape), contentAlignment = Alignment.Center) {
                Text("${i + 1}", color = if (i <= at) Color.White else Dim, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
            Text(stringResource(id), color = if (i == at) TextC else Dim, fontSize = 13.sp, fontWeight = if (i == at) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(start = 6.dp, end = 4.dp))
        } }
    }
}
/** the first screen before any page: what to do, and three tips for a clean scan */
@Composable private fun EmptyScan() = Column(Modifier.padding(top = 18.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Panel).border(1.dp, Line, RoundedCornerShape(16.dp)).padding(18.dp)) {
    Text(stringResource(R.string.sc_empty_title), color = TextC, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
    Text(stringResource(R.string.sc_empty), color = Dim, fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 6.dp))
    for (tip in listOf(R.string.sc_tip_flat, R.string.sc_tip_light, R.string.sc_tip_frame)) Row(Modifier.padding(top = 12.dp)) {
        Box(Modifier.padding(top = 7.dp).size(6.dp).clip(CircleShape).background(Accent)); Text(stringResource(tip), color = TextC, fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(start = 10.dp)) }
}
/** shown once: the scanner in three steps, including choosing pages and adding them to a PDF you already have */
@Composable private fun Intro(onClose: () -> Unit) = Column(Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Accent.copy(alpha = 0.14f)).border(1.dp, Accent.copy(alpha = 0.5f), RoundedCornerShape(16.dp)).padding(16.dp)) {
    Text(stringResource(R.string.sc_intro_title), color = TextC, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
    for ((n, id) in listOf(R.string.sc_intro_1, R.string.sc_intro_2, R.string.sc_intro_3).withIndex()) Row(Modifier.padding(top = 8.dp)) {
        Text("${n + 1}", color = Accent, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.width(18.dp)); Text(stringResource(id), color = TextC, fontSize = 14.sp, lineHeight = 20.sp) }
    TextButton(onClick = onClose, modifier = Modifier.align(Alignment.End)) { Text(stringResource(R.string.sc_got_it)) }
}
/** the last tile of the grid: one more page from the camera */
@Composable private fun AddTile(onClick: () -> Unit) =
    Box(Modifier.aspectRatio(0.72f).clip(RoundedCornerShape(10.dp)).border(1.5.dp, Accent.copy(alpha = 0.6f), RoundedCornerShape(10.dp)).clickable(role = Role.Button, onClick = onClick).semantics(mergeDescendants = true) { }, contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) { Text("+", color = Accent, fontSize = 30.sp); Text(stringResource(R.string.sc_add_page), color = Accent, fontSize = 13.sp) } }

/** a finished-page picture for the grid (made off the main thread, again whenever the page changes) */
@Composable private fun Thumb(p: ScanPage, i: Int, picked: Boolean = false, out: Boolean = false, showCheck: Boolean = false, onClick: () -> Unit) {
    val ctx = LocalContext.current; var img by remember(p) { mutableStateOf<ImageBitmap?>(null) }; val v = ScanSession.version
    LaunchedEffect(p, v) { img = withContext(Dispatchers.Default) { runCatching { ScanImage.render(p, 360, sigOf(ctx)).asImageBitmap() }.getOrNull() } }
    Box(Modifier.aspectRatio(0.72f).clip(RoundedCornerShape(10.dp)).background(Panel).border(if (picked) 3.dp else 1.dp, if (picked) Accent else Line, RoundedCornerShape(10.dp)).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = ctx.getString(R.string.sc_page_n).replace("{0}", (i + 1).toString()) + if (showCheck) ", " + ctx.getString(if (out) R.string.sc_left_out else R.string.sc_chosen) else ""; selected = picked || (showCheck && !out) }, contentAlignment = Alignment.Center) {
        img?.let { Image(it, null, contentScale = ContentScale.Fit, alpha = if (out) 0.35f else 1f, modifier = Modifier.fillMaxSize().padding(4.dp)) } ?: CircularProgressIndicator(color = Accent, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
        Text("${i + 1}", color = Color.White, fontSize = 12.sp, modifier = Modifier.align(Alignment.BottomStart).padding(6.dp).clip(CircleShape).background(Color(0xAA000000)).padding(horizontal = 7.dp, vertical = 2.dp))
        if (showCheck) Box(Modifier.align(Alignment.TopStart).padding(6.dp).size(24.dp).clip(CircleShape).background(if (out) Color(0xAA000000) else Accent).border(1.5.dp, Color.White, CircleShape), contentAlignment = Alignment.Center) {
            if (!out) Text("✓", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold) }
        if (!p.auto) Text("!", color = Bg, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.align(Alignment.TopEnd).padding(6.dp).clip(CircleShape).background(Warn).padding(horizontal = 8.dp, vertical = 1.dp))
    }
}
private fun sigOf(ctx: Context): Bitmap? = ScanActivity.signatureFile(ctx).takeIf { it.isFile }?.let { BitmapFactory.decodeFile(it.path) }

// ---- camera -------------------------------------------------------------------------------------------------------------
/** how long the page must hold still before Auto takes the picture */
private const val HOLD_MS = 1300L

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CameraScreen(onShot: (Bitmap) -> Unit, count: Int, last: ScanPage?, onDone: () -> Unit, onGallery: () -> Unit) {
    val ctx = LocalContext.current; val owner = LocalLifecycleOwner.current; val hostView = LocalView.current
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, v -> r = r.replace("{$i}", v.toString()) }; r }
    fun allowed() = ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    var granted by remember { mutableStateOf(allowed()) }
    /** "don't ask again" was chosen: only the phone's settings can turn the camera back on */
    var blocked by remember { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> granted = ok
        blocked = !ok && (ctx as? android.app.Activity)?.let { !androidx.core.app.ActivityCompat.shouldShowRequestPermissionRationale(it, Manifest.permission.CAMERA) } == true }
    LaunchedEffect(Unit) { if (!granted) ask.launch(Manifest.permission.CAMERA) }
    // back from the phone's settings with the camera allowed: start it without another tap
    DisposableEffect(owner) { val obs = androidx.lifecycle.LifecycleEventObserver { _, e -> if (e == androidx.lifecycle.Lifecycle.Event.ON_RESUME && !granted && allowed()) { granted = true; blocked = false } }
        owner.lifecycle.addObserver(obs); onDispose { owner.lifecycle.removeObserver(obs) } }
    var outline by remember { mutableStateOf<Array<DoubleArray>?>(null) }; var frameAspect by remember { mutableStateOf(0.75f) }
    var torch by remember { mutableStateOf(false) }; var shooting by remember { mutableStateOf(false) }; var flashAt by remember { mutableStateOf(0L) }
    var failed by remember { mutableStateOf(false) }; var retry by remember { mutableIntStateOf(0) }; var hold by remember { mutableFloatStateOf(0f) }
    // "Page N added" for a moment after each new page, with a light tap of the phone
    var added by remember { mutableIntStateOf(0) }; var seen by remember { mutableIntStateOf(count) }
    LaunchedEffect(count) { val prev = seen; seen = count; if (count > prev) { added = count; hostView.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP); delay(1300); added = 0 } }
    val capture = remember { ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY).setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).build()).build() }
    var camera by remember { mutableStateOf<Camera?>(null) }
    val exec = remember { Executors.newSingleThreadExecutor() }; val shotExec = remember { Executors.newSingleThreadExecutor() }
    // steadiness for the automatic shot: the outline must hold still for a moment, and after a shot it must change before the next
    val steady = remember { object { var last: Array<DoubleArray>? = null; var since = 0L; var armed = true } }
    fun shoot() {
        if (shooting) return; shooting = true; flashAt = System.currentTimeMillis()
        capture.takePicture(shotExec, object : ImageCapture.OnImageCapturedCallback() {
            override fun onCaptureSuccess(image: ImageProxy) {
                try { val rot = image.imageInfo.rotationDegrees; val raw = image.toBitmap(); image.close()
                    val m = Matrix().apply { postRotate(rot.toFloat()) }; val k = min(1f, ScanImage.MAX_SRC.toFloat() / max(raw.width, raw.height)); m.postScale(k, k)
                    val up = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true); if (up !== raw) raw.recycle(); onShot(up); up.recycle()
                } catch (_: Throwable) { } finally { Handler(Looper.getMainLooper()).post { shooting = false } }
            }
            override fun onError(e: ImageCaptureException) { Handler(Looper.getMainLooper()).post { shooting = false } }
        })
    }
    val main = remember { Handler(Looper.getMainLooper()) }
    val previewView = remember { PreviewView(ctx).apply { scaleType = PreviewView.ScaleType.FIT_CENTER; implementationMode = PreviewView.ImplementationMode.COMPATIBLE } }
    DisposableEffect(granted, retry) {
        var provider: ProcessCameraProvider? = null
        if (granted) {
            val f = ProcessCameraProvider.getInstance(ctx)
            f.addListener({
                try {
                    val p = f.get(); provider = p
                    val sel = if (p.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA
                    val analysis = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).setResolutionStrategy(ResolutionStrategy(Size(640, 480), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build()).build()
                    analysis.setAnalyzer(exec) { img ->
                        try {
                            val pl = img.planes[0]; val buf = pl.buffer; val bytes = ByteArray(buf.remaining()); buf.get(bytes); val rot = img.imageInfo.rotationDegrees
                            val q = ScanImage.detectLuma(bytes, pl.rowStride, img.width, img.height, rot); val asp = if (rot % 180 != 0) img.height.toFloat() / img.width else img.width.toFloat() / img.height
                            main.post {
                                outline = q; frameAspect = asp; val now = System.currentTimeMillis(); val last = steady.last
                                if (q == null) { steady.last = null; steady.armed = true; hold = 0f }
                                else { if (last == null || ScanCore.moved(q, last) > 0.025) { steady.last = q; steady.since = now; if (last == null || ScanCore.moved(q, last) > 0.12) steady.armed = true }
                                    hold = if (ScanSession.auto && steady.armed && !shooting) ((now - steady.since) / HOLD_MS.toFloat()).coerceIn(0f, 1f) else 0f
                                    if (ScanSession.auto && steady.armed && !shooting && now - steady.since > HOLD_MS) { steady.armed = false; hold = 0f; shoot() } }
                            }
                        } catch (_: Throwable) { } finally { img.close() }
                    }
                    val preview = Preview.Builder().setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).build()).build()
                    preview.setSurfaceProvider(previewView.surfaceProvider)
                    p.unbindAll(); camera = p.bindToLifecycle(owner, sel, preview, capture, analysis)
                } catch (_: Throwable) { failed = true; camera = null }
            }, ContextCompat.getMainExecutor(ctx))
        }
        onDispose { try { provider?.unbindAll() } catch (_: Throwable) { } }
    }
    DisposableEffect(Unit) { onDispose { exec.shutdown(); shotExec.shutdown() } }
    LaunchedEffect(torch, camera) { try { camera?.cameraControl?.enableTorch(torch) } catch (_: Throwable) { } }


    Box(Modifier.fillMaxSize().background(Color.Black)) {
        if (!granted || failed) Column(Modifier.safeDrawingPadding().padding(24.dp).align(Alignment.Center).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            val noCamera = failed && !ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)
            Text(stringResource(when { noCamera -> R.string.sc_cam_none; failed -> R.string.sc_cam_error; blocked -> R.string.sc_cam_off; else -> R.string.sc_cam_denied }), color = Color.White, fontSize = 16.sp, lineHeight = 23.sp,
                modifier = Modifier.padding(bottom = 6.dp).semantics { liveRegion = LiveRegionMode.Polite })
            when {
                failed && !noCamera -> Big(stringResource(R.string.sc_retry), Modifier.fillMaxWidth(), primary = true) { failed = false; retry++ }
                !granted && blocked -> Big(stringResource(R.string.sc_open_settings), Modifier.fillMaxWidth(), primary = true) {
                    try { ctx.startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", ctx.packageName, null))) } catch (_: Exception) { } }
                !granted -> Big(stringResource(R.string.sc_allow), Modifier.fillMaxWidth(), primary = true) { ask.launch(Manifest.permission.CAMERA) }
            }
            Big(stringResource(R.string.sc_use_photos), Modifier.fillMaxWidth(), primary = false, onClick = onGallery)
            TextButton(onClick = onDone, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.lib_back), color = Color.White) }
        } else {
            BoxWithConstraints(Modifier.fillMaxSize().safeDrawingPadding()) {
                AndroidView(factory = { previewView }, modifier = Modifier.fillMaxSize())
                // the outline over the picture: the frame is shown whole (fit), so its rectangle is centred in the view
                Canvas(Modifier.fillMaxSize()) {
                    val vw = size.width; val vh = size.height; val fw: Float; val fh: Float
                    if (vw / vh > frameAspect) { fh = vh; fw = vh * frameAspect } else { fw = vw; fh = vw / frameAspect }
                    val ox = (vw - fw) / 2; val oy = (vh - fh) / 2
                    outline?.let { q -> val path = Path().apply { moveTo(ox + q[0][0].toFloat() * fw, oy + q[0][1].toFloat() * fh); for (k in 1..3) lineTo(ox + q[k][0].toFloat() * fw, oy + q[k][1].toFloat() * fh); close() }
                        drawPath(path, Accent.copy(alpha = 0.22f)); drawPath(path, Accent, style = Stroke(width = 3.dp.toPx(), join = StrokeJoin.Round)) }
                    if (System.currentTimeMillis() - flashAt < 180) drawRect(Color.White.copy(alpha = 0.6f))
                }
                if (camera == null) CircularProgressIndicator(color = Color.White, strokeWidth = 3.dp, modifier = Modifier.align(Alignment.Center).size(40.dp))
                // what is happening now, and how to get the shot: status first, then the two choices that change it
                Column(Modifier.align(Alignment.TopCenter).padding(top = 10.dp, start = 12.dp, end = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    val found = outline != null && camera != null
                    val status = when { camera == null -> s(R.string.sc_starting); shooting -> s(R.string.sc_capturing); added > 0 -> s(R.string.sc_added, added)
                        found -> s(if (ScanSession.auto) R.string.sc_hold else R.string.sc_tap); else -> s(R.string.sc_point) }
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clip(RoundedCornerShape(16.dp)).background(Color(0xB3000000)).padding(horizontal = 14.dp, vertical = 8.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
                        Box(Modifier.size(8.dp).clip(CircleShape).background(if (added > 0) Good else if (found) Accent else Color(0x99FFFFFF)))
                        Text(status, color = Color.White, fontSize = 14.sp, modifier = Modifier.padding(start = 8.dp)) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 10.dp)) {
                        val modeLabel = stringResource(R.string.sc_mode)
                        Row(Modifier.clip(RoundedCornerShape(22.dp)).background(Color(0xB3000000)).border(1.dp, Color(0x55FFFFFF), RoundedCornerShape(22.dp)).semantics { contentDescription = modeLabel }) {
                            for ((on, label) in listOf(true to R.string.sc_mode_auto, false to R.string.sc_mode_manual)) {
                                val chosen = ScanSession.auto == on
                                Box(Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(22.dp)).background(if (chosen) Accent else Color.Transparent).clickable(role = Role.RadioButton) { ScanSession.auto = on; steady.armed = true; steady.since = System.currentTimeMillis() }
                                    .semantics { selected = chosen }.padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
                                    Text(stringResource(label), color = Color.White, fontSize = 14.sp, fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal) }
                            }
                        }
                        if (camera?.cameraInfo?.hasFlashUnit() == true) Box(Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(22.dp)).background(if (torch) Accent else Color(0xB3000000)).border(1.dp, Color(0x55FFFFFF), RoundedCornerShape(22.dp))
                            .clickable(role = Role.Switch) { torch = !torch }.semantics { selected = torch }.padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                            Text(stringResource(if (torch) R.string.sc_flash_on else R.string.sc_flash_off), color = Color.White, fontSize = 14.sp) }
                    }
                }
                // last page (opens the review), shutter (its ring fills while Auto waits for the page to hold still), done
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Color(0x99000000)).padding(horizontal = 16.dp, vertical = 14.dp)) {
                    Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) { if (last != null) LastPage(last, count, onDone) }
                    Box(Modifier.size(80.dp), contentAlignment = Alignment.Center) {
                        Canvas(Modifier.fillMaxSize()) { drawCircle(Color.White, radius = size.minDimension / 2 - 3.dp.toPx(), style = Stroke(4.dp.toPx()))
                            if (hold > 0f) drawArc(Accent, -90f, 360f * hold, false, style = Stroke(5.dp.toPx(), cap = StrokeCap.Round)) }
                        Box(Modifier.size(62.dp).clip(CircleShape).background(if (shooting || camera == null) Dim else Color.White).clickable(role = Role.Button, enabled = !shooting && camera != null) { shoot() }.semantics { contentDescription = ctx.getString(R.string.sc_shot) })
                    }
                    Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
                        TextButton(onClick = onDone, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.sc_done) + (if (count > 0) " ($count)" else ""), color = Color.White, fontWeight = FontWeight.SemiBold) } }
                }
            }
        }
    }
}
/** the newest page as a small picture with the page count: a tap opens the pages to review */
@Composable private fun LastPage(p: ScanPage, count: Int, onClick: () -> Unit) {
    val ctx = LocalContext.current; var img by remember(p) { mutableStateOf<ImageBitmap?>(null) }; val v = ScanSession.version
    LaunchedEffect(p, v) { img = withContext(Dispatchers.Default) { runCatching { ScanImage.render(p, 200, null).asImageBitmap() }.getOrNull() } }
    Box(Modifier.size(width = 52.dp, height = 64.dp).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = ctx.getString(R.string.sc_review).replace("{0}", count.toString()) }) {
        Box(Modifier.padding(top = 6.dp, end = 6.dp).fillMaxSize().clip(RoundedCornerShape(8.dp)).background(Panel).border(1.5.dp, Color.White, RoundedCornerShape(8.dp))) {
            img?.let { Image(it, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) } }
        Text("$count", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.align(Alignment.TopEnd).clip(CircleShape).background(Accent).padding(horizontal = 7.dp, vertical = 1.dp))
    }
}

// ---- editing one page ---------------------------------------------------------------------------------------------------
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EditScreen(p: ScanPage, index: Int, total: Int, onMove: (Int) -> Unit, onDelete: () -> Unit, onDuplicate: () -> Unit, onReplace: () -> Unit, onSign: () -> Unit, onDone: () -> Unit) {
    val ctx = LocalContext.current; val v = ScanSession.version
    var photo by remember(p) { mutableStateOf<Bitmap?>(null) }; var preview by remember { mutableStateOf(false) }; var done by remember(p, v, preview) { mutableStateOf<ImageBitmap?>(null) }
    var q by remember(p) { mutableStateOf(p.copyQ()) }; var bend by remember(p) { mutableStateOf(p.copyBend()) }
    var found by remember(p) { mutableStateOf<Array<DoubleArray>?>(null) }; var tab by remember { mutableIntStateOf(0) }
    val undo = remember(p) { ArrayList<ScanPage.State>() }; val redo = remember(p) { ArrayList<ScanPage.State>() }; var last by remember(p) { mutableStateOf(p.state()) }
    LaunchedEffect(p) { photo = withContext(Dispatchers.IO) { BitmapFactory.decodeFile(p.src.path, BitmapFactory.Options().apply { inSampleSize = if (max(p.sw, p.sh) > 1600) 2 else 1 }) }
        found = withContext(Dispatchers.Default) { photo?.let { ScanImage.detect(it) } } }
    LaunchedEffect(p, v, preview) { if (preview) done = withContext(Dispatchers.Default) { runCatching { ScanImage.render(p, 1100, sigOf(ctx)).asImageBitmap() }.getOrNull() } }
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, x -> r = r.replace("{$i}", x.toString()) }; r }
    /** every change goes through here: what the page was is kept for undo, and the pictures of it are made again */
    fun changed() { p.q = q; p.bend = bend; val now = p.state(); if (now != last) { undo.add(last); if (undo.size > 60) undo.removeAt(0); redo.clear(); last = now }; ScanSession.version++ }
    fun back(from: ArrayList<ScanPage.State>, to: ArrayList<ScanPage.State>) { if (from.isEmpty()) return; to.add(p.state()); val st = from.removeAt(from.size - 1); p.restore(st); last = st; q = p.copyQ(); bend = p.copyBend(); ScanSession.version++ }
    val shown = remember(photo) { photo?.asImageBitmap() }       // one picture object: a new one would restart the finger tracking
    Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(s(R.string.sc_page_n, index + 1) + " / $total", color = TextC, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
            TextButton(onClick = { back(undo, redo) }, enabled = undo.isNotEmpty(), modifier = Modifier.semantics { contentDescription = ctx.getString(R.string.sc_undo) }) { Text("↶", fontSize = 20.sp) }
            TextButton(onClick = { back(redo, undo) }, enabled = redo.isNotEmpty(), modifier = Modifier.semantics { contentDescription = ctx.getString(R.string.sc_redo) }) { Text("↷", fontSize = 20.sp) }
            TextButton(onClick = { preview = !preview }) { Text(stringResource(if (preview) R.string.sc_outline else R.string.sc_preview)) }
            TextButton(onClick = onDone) { Text(stringResource(R.string.sc_done)) }
        }
        if (!p.auto) Text(stringResource(R.string.sc_no_page), color = Warn, fontSize = 13.sp)
        if (p.blurry) Text(stringResource(R.string.sc_blurry), color = Warn, fontSize = 13.sp)
        Box(Modifier.weight(1f).fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
            if (preview) { done?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize()) } ?: CircularProgressIndicator(color = Accent) }
            else shown?.let { b -> OutlineEditor(b, q, bend, onChange = { nq, nb -> q = nq; bend = nb }, mirror = ScanSession.sym, onEnd = { i ->
                if (i in 0..3 && ScanSession.snap) { q = ScanCore.snap(q, i, found); if (ScanSession.sym) q = ScanCore.snap(q, i xor 1, found) }
                if (ScanCore.sane(q, bend)) { p.auto = true; changed() } else { q = p.copyQ(); bend = p.copyBend() } }) } ?: CircularProgressIndicator(color = Accent)
        }
        if (!preview && tab == 0) Text(stringResource(R.string.sc_bend_hint), color = Dim, fontSize = 12.sp, lineHeight = 16.sp, modifier = Modifier.padding(bottom = 6.dp))
        val tabs = listOf(R.string.sc_tab_crop, R.string.sc_look, R.string.sc_paper, R.string.sc_tab_page, R.string.sc_sign)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { for ((k, l) in tabs.withIndex()) Chip(stringResource(l), tab == k) { tab = k } }
        Column(Modifier.heightIn(max = 190.dp).verticalScroll(rememberScrollState()).padding(top = 10.dp, bottom = 8.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                when (tab) {
                    0 -> {
                        Chip("⟲ " + stringResource(R.string.sc_turn_l), false) { p.rot = (p.rot + 270) % 360; changed() }
                        Chip("⟳ " + stringResource(R.string.sc_turn_r), false) { p.rot = (p.rot + 90) % 360; changed() }
                        Chip(stringResource(R.string.sc_auto), false) { val b = photo ?: return@Chip; bend = ScanPage.straight(); (found ?: ScanImage.detect(b))?.let { q = it; p.auto = true } ?: run { q = ScanCore.FULL; p.auto = false }; changed() }
                        Chip(stringResource(R.string.sc_full), false) { q = arrayOf(doubleArrayOf(0.0, 0.0), doubleArrayOf(1.0, 0.0), doubleArrayOf(1.0, 1.0), doubleArrayOf(0.0, 1.0)); bend = ScanPage.straight(); p.auto = true; changed() }
                        Chip(stringResource(R.string.sc_rectify), false) { q = ScanCore.rectify(q); bend = ScanPage.straight(); p.auto = true; changed() }
                        Chip(stringResource(R.string.sc_snap), ScanSession.snap) { ScanSession.snap = !ScanSession.snap }
                        Chip(stringResource(R.string.sc_sym), ScanSession.sym) { ScanSession.sym = !ScanSession.sym }
                        if (ScanCore.bent(bend)) Chip(stringResource(R.string.sc_straight), false) { bend = ScanPage.straight(); changed() }
                    }
                    1 -> {
                        for ((k, l) in FILTERS) Chip(stringResource(l), p.filter == k) { p.filter = k; changed() }
                        Chip(stringResource(R.string.sc_apply_all), false) { for (o in ScanSession.pages) o.filter = p.filter; ScanSession.version++ }
                    }
                    2 -> {
                        for ((k, _) in ScanCore.PAPERS) Chip(when (k) { "auto" -> stringResource(R.string.sc_p_auto); "a4" -> "A4"; "letter" -> "Letter"; "a5" -> "A5"; "id" -> stringResource(R.string.sc_p_id); "receipt" -> stringResource(R.string.sc_p_receipt); "sq" -> stringResource(R.string.sc_p_sq); else -> "16:9" }, p.paper == k) { p.paper = k; changed() }
                        if (p.paper != "auto" && p.paper != "sq") Chip("⟳ " + stringResource(if (p.land) R.string.sc_portrait else R.string.sc_landscape), p.land) { p.land = !p.land; changed() }
                    }
                    3 -> {
                        if (index > 0) Chip("◀ " + stringResource(R.string.sc_earlier), false) { onMove(-1) }
                        if (index < total - 1) Chip(stringResource(R.string.sc_later) + " ▶", false) { onMove(1) }
                        Chip(stringResource(R.string.sc_duplicate), false) { onDuplicate() }
                        Chip(stringResource(R.string.sc_replace), false) { onReplace() }
                        Chip("🗑 " + stringResource(R.string.sc_delete), false) { onDelete() }
                    }
                    else -> {
                        Chip("✎ " + stringResource(R.string.sc_sign), p.sig != null) { onSign() }
                        if (p.sig != null) Chip(stringResource(R.string.sc_sign_remove), false) { p.sig = null; changed() }
                    }
                }
            }
        }
    }
}

/**
 * The photo with the page's outline. Corners move on their own. Each edge's middle point moves on its own too (1.7): pulling
 * it bends that edge into a curve, so a bent or wavy page can be followed exactly (before, the middle moved the whole edge and
 * was tied to the corners at its ends). Moving a whole edge is still there: drag the line itself, away from the points.
 * A magnifier shows what is under the finger.
 */
@Composable
private fun OutlineEditor(img: ImageBitmap, q: Array<DoubleArray>, bend: Array<DoubleArray>, onChange: (Array<DoubleArray>, Array<DoubleArray>) -> Unit, mirror: Boolean = false, onEnd: (Int) -> Unit) {
    val density = LocalDensity.current; val reach = with(density) { 36.dp.toPx() }; val lineReach = with(density) { 22.dp.toPx() }; val loupeR = with(density) { 54.dp.toPx() }
    var drag by remember { mutableIntStateOf(-1) }; var finger by remember { mutableStateOf(Offset.Zero) }
    val cur = remember { object { var q = q; var bend = bend } }; cur.q = q; cur.bend = bend
    val ctx = LocalContext.current
    DisposableEffect(Unit) { onDispose { drag = -1 } }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val vw = constraints.maxWidth.toFloat(); val vh = constraints.maxHeight.toFloat(); val k = min(vw / img.width, vh / img.height)
        val fw = img.width * k; val fh = img.height * k; val ox = (vw - fw) / 2; val oy = (vh - fh) / 2
        fun toView(p: DoubleArray) = Offset(ox + p[0].toFloat() * fw, oy + p[1].toFloat() * fh)
        /** the middle of edge i: on the straight line plus its bend */
        fun mid(qq: Array<DoubleArray>, bb: Array<DoubleArray>, i: Int): Offset { val a = qq[i]; val b = qq[(i + 1) % 4]; return toView(doubleArrayOf((a[0] + b[0]) / 2 + bb[i][0], (a[1] + b[1]) / 2 + bb[i][1])) }
        fun handles(qq: Array<DoubleArray>, bb: Array<DoubleArray>): List<Offset> = (0 until 4).map { toView(qq[it]) } + (0 until 4).map { mid(qq, bb, it) }
        /** a point on edge i's curve, t in 0..1 */
        fun onEdge(qq: Array<DoubleArray>, bb: Array<DoubleArray>, i: Int, t: Double): Offset { val a = qq[i]; val b = qq[(i + 1) % 4]; val f = 4 * t * (1 - t)
            return toView(doubleArrayOf(a[0] + (b[0] - a[0]) * t + bb[i][0] * f, a[1] + (b[1] - a[1]) * t + bb[i][1] * f)) }
        Canvas(Modifier.fillMaxSize().semantics { contentDescription = ctx.getString(R.string.sc_outline_help) }.pointerInput(img, vw, vh) {
            detectDragGestures(onDragStart = { at ->
                    val hs = handles(cur.q, cur.bend); var best = -1; var bd = reach; for ((i, h) in hs.withIndex()) { val d = hypot(h.x - at.x, h.y - at.y); if (d < bd) { bd = d; best = i } }
                    if (best < 0) { var ld = lineReach; for (i in 0 until 4) for (s in 1..19) { val p = onEdge(cur.q, cur.bend, i, s / 20.0); val d = hypot(p.x - at.x, p.y - at.y); if (d < ld) { ld = d; best = 8 + i } } }
                    drag = best; finger = at },
                onDragEnd = { if (drag >= 0) onEnd(drag); drag = -1 }, onDragCancel = { drag = -1 }) { change, amount ->
                if (drag < 0) return@detectDragGestures
                change.consume(); finger = change.position
                val dx = amount.x / fw.toDouble(); val dy = amount.y / fh.toDouble(); val n = Array(4) { cur.q[it].copyOf() }; val nb = Array(4) { cur.bend[it].copyOf() }
                fun mv(i: Int) { n[i][0] = (n[i][0] + dx).coerceIn(0.0, 1.0); n[i][1] = (n[i][1] + dy).coerceIn(0.0, 1.0) }
                when {
                    drag < 4 -> if (mirror) { val m = ScanCore.mirrored(cur.q, drag, doubleArrayOf(cur.q[drag][0] + dx, cur.q[drag][1] + dy)); for (z in 0 until 4) { n[z][0] = m[z][0]; n[z][1] = m[z][1] } } else mv(drag)
                    drag < 8 -> { // bend: the middle point follows the finger, kept inside the photo
                        val i = drag - 4; val a = n[i]; val b = n[(i + 1) % 4]; val cx = (a[0] + b[0]) / 2; val cy = (a[1] + b[1]) / 2
                        nb[i][0] = (cx + nb[i][0] + dx).coerceIn(0.0, 1.0) - cx; nb[i][1] = (cy + nb[i][1] + dy).coerceIn(0.0, 1.0) - cy }
                    else -> { mv(drag - 8); mv((drag - 7) % 4) }   // the whole edge, as before 1.7
                }
                onChange(n, nb)
            }
        }) {
            drawImage(img, dstOffset = IntOffset(ox.roundToInt(), oy.roundToInt()), dstSize = IntSize(fw.roundToInt(), fh.roundToInt()))
            val pts = (0 until 4).map { toView(q[it]) }
            // shade what will be cut away; each edge is drawn as its curve (a straight line when it is not bent)
            val page = Path().apply {
                moveTo(pts[0].x, pts[0].y)
                for (i in 0 until 4) { val a = pts[i]; val b = pts[(i + 1) % 4]; val m = mid(q, bend, i); val cx = 2 * m.x - (a.x + b.x) / 2; val cy = 2 * m.y - (a.y + b.y) / 2; quadraticTo(cx, cy, b.x, b.y) }
                close()
            }
            val outside = Path().apply { addRect(Rect(ox, oy, ox + fw, oy + fh)); op(this, page, androidx.compose.ui.graphics.PathOperation.Difference) }
            drawPath(outside, Color(0x88000000)); drawPath(page, Accent, style = Stroke(width = 2.5.dp.toPx(), join = StrokeJoin.Round))
            for ((i, h) in handles(q, bend).withIndex()) {
                val r = if (i < 4) 11.dp.toPx() else 8.5.dp.toPx(); drawCircle(Color.White, r, h); drawCircle(Accent, r - 2.5.dp.toPx(), h)
                if (i >= 4 && (drag == i)) drawCircle(Color.White, r + 4.dp.toPx(), h, style = Stroke(2.dp.toPx()))
            }
            if (drag >= 0) {
                // the magnifier sits away from the finger (top corner on the other side), 2.5x
                val c = Offset(if (finger.x < size.width / 2) size.width - loupeR - 12f else loupeR + 12f, loupeR + 12f); val z = 2.5f
                val clip = Path().apply { addOval(Rect(c.x - loupeR, c.y - loupeR, c.x + loupeR, c.y + loupeR)) }
                clipPath(clip) {
                    drawRect(Bg)
                    val ix = ((finger.x - ox) / k).roundToInt(); val iy = ((finger.y - oy) / k).roundToInt(); val half = (loupeR / (k * z)).roundToInt()
                    drawImage(img, srcOffset = IntOffset(ix - half, iy - half), srcSize = IntSize(half * 2, half * 2), dstOffset = IntOffset((c.x - loupeR).roundToInt(), (c.y - loupeR).roundToInt()), dstSize = IntSize((loupeR * 2).roundToInt(), (loupeR * 2).roundToInt()))
                    drawLine(Accent, Offset(c.x - 10, c.y), Offset(c.x + 10, c.y), 2f); drawLine(Accent, Offset(c.x, c.y - 10), Offset(c.x, c.y + 10), 2f)
                }
                drawCircle(Color.White, loupeR, c, style = Stroke(3f))
            }
        }
    }
}

// ---- signature ----------------------------------------------------------------------------------------------------------
@Composable
private fun SignScreen(p: ScanPage, onDone: () -> Unit) {
    val ctx = LocalContext.current; var have by remember { mutableStateOf(ScanActivity.signatureFile(ctx).isFile) }; var drawing by remember { mutableStateOf(!have) }
    val strokes = remember { mutableStateListOf<List<Offset>>() }; var curStroke by remember { mutableStateOf<List<Offset>>(emptyList()) }; var padSize by remember { mutableStateOf(IntSize(1, 1)) }
    var place by remember { mutableStateOf(p.sig ?: doubleArrayOf(0.7, 0.85, 0.32)) }
    var pagePic by remember { mutableStateOf<ImageBitmap?>(null) }; var sigPic by remember { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(drawing) { if (!drawing) { sigPic = sigOf(ctx)?.asImageBitmap(); val keep = p.sig; p.sig = null; pagePic = withContext(Dispatchers.Default) { runCatching { ScanImage.render(p, 1000, null).asImageBitmap() }.getOrNull() }; p.sig = keep } }
    Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(if (drawing) R.string.sc_sign_title else R.string.sc_place), color = TextC, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
            TextButton(onClick = onDone) { Text(stringResource(R.string.lib_back)) }
        }
        if (drawing) {
            Box(Modifier.fillMaxWidth().aspectRatio(2.2f).padding(top = 10.dp).clip(RoundedCornerShape(14.dp)).background(Color.White)) {
                Canvas(Modifier.fillMaxSize().pointerInput(Unit) {
                    padSize = size
                    detectDragGestures(onDragStart = { curStroke = listOf(it) }, onDragEnd = { if (curStroke.size > 1) strokes.add(curStroke); curStroke = emptyList() }) { ch, _ -> ch.consume(); curStroke = curStroke + ch.position }
                }) {
                    for (st in strokes + listOf(curStroke)) if (st.size > 1) { val path = Path().apply { moveTo(st[0].x, st[0].y); for (pt in st.drop(1)) lineTo(pt.x, pt.y) }; drawPath(path, Color(0xFF14204A), style = Stroke(width = 3.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)) }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 14.dp)) {
                Big(stringResource(R.string.sc_sign_clear), Modifier.weight(1f), false) { strokes.clear() }
                Big(stringResource(R.string.sc_sign_save), Modifier.weight(1f), strokes.isNotEmpty()) {
                    if (strokes.isEmpty()) return@Big
                    saveSignature(ctx, strokes, padSize); have = true; drawing = false }
            }
            if (have) TextButton(onClick = { drawing = false }, modifier = Modifier.padding(top = 8.dp)) { Text(stringResource(R.string.sc_sign_keep)) }
        } else {
            Box(Modifier.weight(1f).fillMaxWidth().padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
                pagePic?.let { pic ->
                    BoxWithConstraints(Modifier.fillMaxSize()) {
                        val vw = constraints.maxWidth.toFloat(); val vh = constraints.maxHeight.toFloat(); val k = min(vw / pic.width, vh / pic.height); val fw = pic.width * k; val fh = pic.height * k; val ox = (vw - fw) / 2; val oy = (vh - fh) / 2
                        Canvas(Modifier.fillMaxSize().pointerInput(pic) {
                            fun at(o: Offset) { place = doubleArrayOf(((o.x - ox) / fw).toDouble().coerceIn(0.05, 0.95), ((o.y - oy) / fh).toDouble().coerceIn(0.05, 0.95), place[2]) }
                            detectTapGestures { at(it) }
                        }.pointerInput(pic, "drag") { detectDragGestures { ch, _ -> ch.consume(); place = doubleArrayOf(((ch.position.x - ox) / fw).toDouble().coerceIn(0.05, 0.95), ((ch.position.y - oy) / fh).toDouble().coerceIn(0.05, 0.95), place[2]) } }) {
                            drawImage(pic, dstOffset = IntOffset(ox.roundToInt(), oy.roundToInt()), dstSize = IntSize(fw.roundToInt(), fh.roundToInt()))
                            sigPic?.let { sp -> val w = (place[2] * fw).toFloat(); val h = w * sp.height / sp.width; val cx = ox + place[0].toFloat() * fw; val cy = oy + place[1].toFloat() * fh
                                drawImage(sp, dstOffset = IntOffset((cx - w / 2).roundToInt(), (cy - h / 2).roundToInt()), dstSize = IntSize(w.roundToInt(), h.roundToInt()))
                                drawRect(Accent, androidx.compose.ui.geometry.Offset(cx - w / 2, cy - h / 2), androidx.compose.ui.geometry.Size(w, h), style = Stroke(1.5.dp.toPx())) }
                        }
                    }
                } ?: CircularProgressIndicator(color = Accent)
            }
            Text(stringResource(R.string.sc_size), color = Dim, fontSize = 13.sp)
            Slider(value = place[2].toFloat(), onValueChange = { place = doubleArrayOf(place[0], place[1], it.toDouble()) }, valueRange = 0.12f..0.7f, colors = SliderDefaults.colors(thumbColor = Accent, activeTrackColor = Accent))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                Big(stringResource(R.string.sc_sign_new), Modifier.weight(1f), false) { strokes.clear(); drawing = true }
                Big(stringResource(R.string.sc_done), Modifier.weight(1f), true) { p.sig = place; onDone() }
            }
        }
    }
}
/** the drawn signature as a PNG with a transparent background, cut to its ink */
private fun saveSignature(ctx: Context, strokes: List<List<Offset>>, size: IntSize) {
    val all = strokes.flatten(); val x0 = all.minOf { it.x } - 12; val y0 = all.minOf { it.y } - 12; val x1 = all.maxOf { it.x } + 12; val y1 = all.maxOf { it.y } + 12
    val w = max(8, (x1 - x0).roundToInt()); val h = max(8, (y1 - y0).roundToInt()); val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); val c = android.graphics.Canvas(b)
    val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF14204A.toInt(); style = android.graphics.Paint.Style.STROKE; strokeWidth = max(3f, size.width / 140f); strokeCap = android.graphics.Paint.Cap.ROUND; strokeJoin = android.graphics.Paint.Join.ROUND }
    for (st in strokes) { val path = android.graphics.Path(); path.moveTo(st[0].x - x0, st[0].y - y0); for (pt in st.drop(1)) path.lineTo(pt.x - x0, pt.y - y0); c.drawPath(path, paint) }
    ScanActivity.signatureFile(ctx).outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }; b.recycle()
}

// ---- making the PDF -----------------------------------------------------------------------------------------------------
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ExportScreen(io: FileIo, firstLang: String, onDone: (PdfTools.Out) -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    fun s(id: Int, vararg a: Any) = ctx.getString(id).let { var r = it; a.forEachIndexed { i, x -> r = r.replace("{$i}", x.toString()) }; r }
    var name by remember { mutableStateOf(s(R.string.sc_default_name, SimpleDateFormat("yyyy-MM-dd HH.mm", Locale.US).format(Date()))) }
    var ocr by remember { mutableStateOf(true) }; var lang by remember { mutableStateOf(LANGS.firstOrNull { it.first == firstLang }?.first ?: Ocr.LANGS) }
    var busy by remember { mutableStateOf(false) }; var step by remember { mutableStateOf("") }; var error by remember { mutableStateOf<String?>(null) }; var quality by remember { mutableIntStateOf(1) }
    var frac by remember { mutableFloatStateOf(0f) }; var advanced by remember { mutableStateOf(false) }
    /** "add to a PDF on the phone": the PDF picked (its pages first, the scan after); null makes a new PDF */
    var addTo by remember { mutableStateOf<Pair<Uri, String>?>(null) }
    val pickPdf = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { u: Uri? -> if (u != null) addTo = u to io.displayName(u) }
    val stop = remember { AtomicBoolean(false) }
    fun build() {
        if (busy) return; busy = true; error = null; stop.set(false)
        val list = ScanSession.chosen(); val title = name.trim().ifEmpty { "Scan" }; val target = addTo
        if (list.isEmpty()) { busy = false; error = s(R.string.sc_none_chosen); return }
        scope.launch {
            try {
                val out = withContext(Dispatchers.IO) {
                    val sig = sigOf(ctx); val safe = title.replace(Regex("[\\\\/:*?\"<>|]+"), " ").trim().take(120).ifEmpty { "Scan" }
                    // added to another PDF: the scan is made in the session folder first, then joined after that PDF's pages
                    val outDir = if (target != null) ScanSession.dir(ctx) else io.incomingDir
                    var f = File(outDir, "$safe.pdf"); var n = 2; while (f.exists()) f = File(outDir, "$safe ($n).pdf").also { n++ }
                    val (qSide, qJpeg) = QUALITY[quality].let { it.second to it.third }; val text = StringBuilder(); var confSum = 0.0; var confN = 0; var low = 0
                    ScanPdf(ctx).use { pdf ->
                        for ((i, p) in list.withIndex()) {
                            if (stop.get()) throw InterruptedException()
                            withContext(Dispatchers.Main) { step = s(R.string.sc_progress, i + 1, list.size); frac = i / list.size.toFloat() }
                            // the words are read on a picture of at least the high size, then laid over the (possibly smaller) picture the PDF keeps
                            val big = ScanImage.render(p, max(qSide, ScanImage.MAX_OUT), sig) { stop.get() }
                            val read = if (ocr) try { Ocr.read(ctx, big, lang) } catch (e: Ocr.Unavailable) { null } else null
                            if (stop.get()) throw InterruptedException()
                            val k = qSide.toFloat() / max(big.width, big.height)
                            val bmp = if (k < 1f) Bitmap.createScaledBitmap(big, max(1, (big.width * k).roundToInt()), max(1, (big.height * k).roundToInt()), true).also { big.recycle() } else big
                            val words = if (read != null && k < 1f) read.scaled(k) else read
                            if (read != null) { text.append(read.text.trim()).append("\n\n"); val cs = read.words.map { it.conf.toDouble() }; confSum += cs.sum(); confN += cs.size; if (cs.isNotEmpty() && cs.average() < LOW_CONF) low++ }
                            pdf.add(bmp, words, p.filter == "bw" || p.filter == "hc", qJpeg); bmp.recycle()
                        }
                        withContext(Dispatchers.Main) { step = s(R.string.sc_saving); frac = 1f }
                        val part = File(f.path + ".part")   // complete and not empty before it gets its name (no 0 KB scans)
                        try { pdf.save(part, title); if (part.length() <= 0L || !part.renameTo(f)) throw java.io.IOException("not saved") } catch (e: Throwable) { part.delete(); throw e }
                        Triple(f, pdf.pages, pdf.words)
                    }.also { lastText = text.toString().trim(); lastConf = if (confN > 0) (confSum / confN).roundToInt() else -1; lastLow = low; lastPages = it.second }
                }
                lastWords = out.third
                if (target == null) onDone(PdfTools.Out(out.first, out.first.name, true, false))
                else {
                    step = s(R.string.sc_joining)
                    val joined = withContext(Dispatchers.IO) {
                        val base = io.importShared(target.first)
                        try {
                            val src = (base as? com.ahmetefe.lumen.ImportResult.Ok)?.file ?: throw java.io.IOException(ctx.getString(R.string.sc_dest_unreadable))
                            val baseName = target.second.substringBeforeLast('.').ifBlank { "PDF" }
                            try { PdfTools(ctx, src, io.incomingDir, baseName) { _, _, _ -> null }.also { t -> t.cancelled = { stop.get() } }.merge(out.first, title) }
                            catch (e: PdfTools.Problem) { throw java.io.IOException(ctx.getString(if (e.kind == PdfTools.Problem.Kind.LOCKED) R.string.sc_dest_locked else R.string.sc_dest_unreadable)) }
                            finally { src.delete() }
                        } finally { out.first.delete() }
                    }
                    onDone(PdfTools.Out(joined.file, joined.file.name, true, false))
                }
            } catch (e: InterruptedException) { } catch (e: Throwable) { error = s(R.string.sc_failed, e.message ?: e.javaClass.simpleName) } finally { busy = false; step = "" }
        }
    }
    Column(Modifier.safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.sc_make), color = TextC, fontSize = 24.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
            TextButton(onClick = { stop.set(true); Ocr.stop(); onBack() }) { Text(stringResource(R.string.lib_back)) }
        }
        val chosen = ScanSession.chosen()
        Text(if (chosen.size == ScanSession.pages.size) s(R.string.sc_pages, chosen.size) else s(R.string.sc_sel_pages, ScanChoice.label(ScanSession.keys(), ScanSession.off), chosen.size), color = Dim, fontSize = 13.sp)
        OutlinedTextField(value = name, onValueChange = { name = it.take(120) }, singleLine = true, label = { Text(stringResource(R.string.sc_name)) },
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel, focusedLabelColor = Accent, unfocusedLabelColor = Dim),
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 14.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(role = Role.Switch) { ocr = !ocr }) {
            Text(stringResource(R.string.sc_ocr), color = TextC, fontSize = 15.sp, modifier = Modifier.weight(1f)); Switch(checked = ocr, onCheckedChange = { ocr = it }, colors = SwitchDefaults.colors(checkedTrackColor = Accent)) }
        Text(stringResource(R.string.sc_ocr_note), color = Dim, fontSize = 13.sp, lineHeight = 18.sp)
        // where the pages go: a new PDF, or the end of a PDF already on the phone (that PDF is not changed; the result is a new book)
        Text(stringResource(R.string.sc_dest), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 14.dp, bottom = 6.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Chip(stringResource(R.string.sc_dest_new), addTo == null) { addTo = null }
            Chip(addTo?.let { s(R.string.sc_dest_picked, it.second) } ?: stringResource(R.string.sc_dest_add), addTo != null) { pickPdf.launch(arrayOf("application/pdf")) } }
        if (addTo != null) Text(stringResource(R.string.sc_dest_add_note), color = Dim, fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 6.dp))
        // quality and the reading language are kept out of the way until asked for
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 12.dp).fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) { advanced = !advanced }.semantics { contentDescription = ctx.getString(R.string.sc_advanced) }) {
            Text(stringResource(R.string.sc_advanced), color = TextC, fontSize = 15.sp, modifier = Modifier.weight(1f)); Text(if (advanced) "▴" else "▾", color = Dim, fontSize = 16.sp) }
        if (advanced) {
            Text(stringResource(R.string.sc_quality), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp, bottom = 6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { for ((k, t) in QUALITY.withIndex()) Chip(stringResource(t.first), quality == k) { quality = k } }
            if (ocr) { Text(stringResource(R.string.sc_lang), color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp, bottom = 6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { for ((k, l) in LANGS) Chip(l, lang == k) { lang = k } } }
        } else Text(stringResource(QUALITY[quality].first) + (if (ocr) " · " + (LANGS.firstOrNull { it.first == lang }?.second ?: lang) else ""), color = Dim, fontSize = 13.sp)
        Box(Modifier.padding(top = 18.dp).fillMaxWidth().heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(if (busy) Accent.copy(alpha = 0.4f) else Accent).clickable(enabled = !busy, role = Role.Button) { build() }, contentAlignment = Alignment.Center) {
            Text(stringResource(R.string.sc_build), color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 16.sp) }
        if (busy) LinearProgressIndicator(progress = { frac }, color = Accent, trackColor = Line, modifier = Modifier.padding(top = 14.dp).fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)))
        if (busy) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
            CircularProgressIndicator(color = Accent, strokeWidth = 2.dp, modifier = Modifier.size(18.dp)); Text("  $step", color = Dim, fontSize = 14.sp, modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
            TextButton(onClick = { stop.set(true); Ocr.stop() }) { Text(stringResource(R.string.sc_stop)) } }
        error?.let { Text(it, color = Warn, fontSize = 15.sp, modifier = Modifier.padding(top = 14.dp).semantics { liveRegion = LiveRegionMode.Assertive }) }
    }
}
/** every page of the scan as a JPEG in the share folder (named after the PDF, numbered); empty when nothing could be made */
private fun shareImages(io: FileIo, name: String): List<File> = ScanSession.chosen().mapIndexedNotNull { i, p ->
    try { val b = ScanImage.render(p, ScanImage.MAX_OUT, null); val f = File(io.sharedDir, "$name ${i + 1}.jpg"); f.outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 90, it) }; b.recycle(); f } catch (_: Throwable) { null } }
private var lastWords = 0; private var lastText = ""; private var lastConf = -1; private var lastLow = 0; private var lastPages = 0

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DoneScreen(io: FileIo, out: PdfTools.Out, onOpen: () -> Unit, onShare: () -> Unit, onOpenWith: () -> Unit, onMore: () -> Unit, onShareText: () -> Unit, onShareImages: () -> Unit, onAgain: () -> Unit, onBack: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    /** where the copy went ("Download/Pagae/Notes.pdf"), or a problem, said under the buttons */
    var saved by remember { mutableStateOf<String?>(null) }; var saveBad by remember { mutableStateOf(false) }
    val saveAs = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { u: Uri? ->
        if (u != null) scope.launch { val ok = withContext(Dispatchers.IO) { io.saveTo(out.file, u) }; saveBad = !ok; saved = if (ok) ctx.getString(R.string.sc_saved_at).replace("{0}", io.displayName(u)) else ctx.getString(R.string.sc_save_failed) } }
    fun toDownloads() = scope.launch {
        val where = withContext(Dispatchers.IO) { io.saveToDownloads(out.file, out.name, "application/pdf") }
        if (where == null) saveAs.launch(out.name) else { saveBad = false; saved = ctx.getString(R.string.sc_saved_at).replace("{0}", where) } }
    Column(Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(Modifier.height(24.dp))
        Text("✓", color = Good, fontSize = 54.sp)
        Text(stringResource(R.string.sc_ready), color = TextC, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp).semantics { heading() })
        Text(out.name, color = TextC, fontSize = 15.sp, modifier = Modifier.padding(top = 10.dp))
        val pages = if (lastPages > 0) lastPages else ScanSession.chosen().size
        Text(ctx.getString(if (lastWords > 0) R.string.sc_ready_info else R.string.sc_ready_pages).replace("{0}", pages.toString()).replace("{1}", lastWords.toString()), color = Dim, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
        if (lastConf >= 0) Text(ctx.getString(R.string.sc_conf_avg).replace("{0}", lastConf.toString()), color = Dim, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
        if (lastLow > 0) Text(ctx.getString(R.string.sc_conf_low).replace("{0}", lastLow.toString()), color = Warn, fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 4.dp))
        Text(stringResource(R.string.sc_lib_vs_phone), color = Dim, fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 6.dp))
        Spacer(Modifier.height(20.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Big(stringResource(R.string.sc_share), Modifier.width(140.dp), false, onShare); Big(stringResource(R.string.sc_open), Modifier.width(140.dp), true, onOpen) }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 12.dp)) {
            Chip(stringResource(R.string.sc_save_phone), false) { toDownloads() }
            Chip(stringResource(R.string.sc_save_as), false) { saveAs.launch(out.name) }
            Chip(stringResource(R.string.sc_open_with), false, onOpenWith)
            if (lastText.isNotBlank()) { Chip(stringResource(R.string.sc_share_text), false, onShareText)
                Chip(stringResource(R.string.sc_copy_text), false) { val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager; cm.setPrimaryClip(android.content.ClipData.newPlainText("scan", lastText)); android.widget.Toast.makeText(ctx, ctx.getString(R.string.sc_copied), android.widget.Toast.LENGTH_SHORT).show() } }
            Chip(stringResource(R.string.sc_share_images), false, onShareImages) }
        saved?.let { Text(it, color = if (saveBad) Warn else Good, fontSize = 14.sp, modifier = Modifier.padding(top = 12.dp).semantics { liveRegion = LiveRegionMode.Polite }) }
        if (ScanSession.pages.size > 1) TextButton(onClick = onMore, modifier = Modifier.padding(top = 10.dp)) { Text(stringResource(R.string.sc_more_from)) }
        TextButton(onClick = onAgain) { Text(stringResource(R.string.sc_again)) }
        TextButton(onClick = onBack) { Text(stringResource(R.string.lib_back)) }
    }
}
