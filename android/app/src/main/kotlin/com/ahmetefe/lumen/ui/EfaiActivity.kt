package com.ahmetefe.lumen.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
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
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.runtime.produceState
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.efai.EfaiClient
import com.ahmetefe.lumen.efai.EfaiAsk
import com.ahmetefe.lumen.efai.EfaiCards
import com.ahmetefe.lumen.efai.EfaiData
import com.ahmetefe.lumen.efai.EfaiFormat
import com.ahmetefe.lumen.efai.EfaiMarkdown
import com.ahmetefe.lumen.efai.MdBlock
import com.ahmetefe.lumen.efai.TexText
import com.ahmetefe.lumen.efai.EfaiSession
import com.ahmetefe.lumen.efai.Seg
import com.ahmetefe.lumen.efai.Turn
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.text.NumberFormat
import java.util.Locale

/**
 * Native "Ask Efai" (Jetpack Compose): questions about the open book, answered from passages the phone finds itself (the web
 * app's BM25 index, ported in EfaiCore.kt) by Groq through Pagae's proxy - the app holds no key - or by Claude with the reader's
 * own key. Answers stream in; page citations become buttons that take the reader to the page. The conversation is the web
 * app's own (it keeps it per book); the screen gets a copy and hands back the new one when it closes.
 */
class EfaiActivity : ComponentActivity() {
    private var session: EfaiSession? = null; private var jump = -1; private var consent = ""; private var study = false; private val cards = org.json.JSONArray()
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang
        if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val s = held ?: EfaiSession(EfaiData.parse(pendingData), EfaiClient()).also { held = it }; pendingData = null; session = s
        setContent { PagaeTheme(content = { EfaiScreen(s, onConsent = { consent = it }, onJump = { p -> jump = p; finish() }, onBack = { finish() }, onStudy = { study = true; finish() },
            onCards = { l -> for ((f, b, p) in l) if (cards.length() < 200) cards.put(JSONObject().put("f", f).put("b", b).put("p", p)) }) }) }
    }
    override fun finish() {
        val s = session
        if (s != null && (s.changed || consent.isNotEmpty() || jump >= 0 || study || cards.length() > 0)) {
            stash = JSONObject().put("book", s.data.book).put("hist", if (s.changed) s.histJson() else null).put("consent", consent).put("page", jump).put("study", study).put("cards", if (cards.length() > 0) cards else null).toString()
            setResult(RESULT_OK)
        } else setResult(RESULT_CANCELED)
        held = null; super.finish()
    }
    companion object {
        @Volatile var pendingLang: String? = null; @Volatile var pendingData: String? = null
        /** the conversation while the screen lives (kept across a rotation; the book text can be large) */
        private var held: EfaiSession? = null
        /** what the screen hands back, waiting for the main screen to collect it (can be too large for an intent) */
        @Volatile var stash: String? = null
    }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent
private val Warn = Color(0xFFFF9AA5)

/** a line the screen shows: a turn of the conversation, or an error for the last question (with the question, to try again) */
private sealed class Line2 { class T(val t: Turn) : Line2(); class Err(val msg: String, val retry: String?) : Line2(); class Found(val topic: String, val hits: List<Pair<Int, String>>) : Line2()
    class Cards(val cards: List<Triple<String, String, Int>>) : Line2() { var saved = false } }

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EfaiScreen(s: EfaiSession, onConsent: (String) -> Unit, onJump: (Int) -> Unit, onBack: () -> Unit, onStudy: () -> Unit = {}, onCards: (List<Triple<String, String, Int>>) -> Unit = {}) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope(); val listState = rememberLazyListState()
    var reporting by remember { mutableStateOf<String?>(null) }
    reporting?.let { ans -> val sent = stringResource(R.string.ef_report_sent); val saved = stringResource(R.string.ef_report_saved)
        androidx.compose.material3.AlertDialog(onDismissRequest = { reporting = null }, title = { Text(stringResource(R.string.ef_report_title)) }, text = {
            Column { for ((r, id) in listOf("wrong" to R.string.ef_r_wrong, "harmful" to R.string.ef_r_harmful, "offensive" to R.string.ef_r_offensive, "other" to R.string.ef_r_other))
                TextButton(onClick = { reporting = null; val rep = com.ahmetefe.lumen.efai.EfaiReport.make(r, ans, s.data.version, s.data.installId, s.data.mode, java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }.format(java.util.Date()))
                    if (rep != null) scope.launch { val ok = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { com.ahmetefe.lumen.efai.EfaiReport.send(ctx, rep) }; android.widget.Toast.makeText(ctx, if (ok) sent else saved, android.widget.Toast.LENGTH_LONG).show() } },
                    modifier = Modifier.fillMaxWidth()) { Text(stringResource(id), modifier = Modifier.fillMaxWidth()) } } },
            confirmButton = {}, dismissButton = { TextButton(onClick = { reporting = null }) { Text(stringResource(R.string.vm_cancel)) } }) }
    var rev by remember { mutableIntStateOf(0) }
    val extra = remember { ArrayList<Line2>() }                                     // errors and "which pages" results, after the turns
    var input by remember { mutableStateOf("") }; var busy by remember { mutableStateOf(false) }; var phase by remember { mutableStateOf(EfaiSession.Phase.SEARCHING) }
    var live by remember { mutableStateOf("") }; var asking by remember { mutableStateOf<Pair<String, String>?>(null) }; var lastTokens by remember { mutableStateOf<String?>(null) }
    var consentAsk by remember { mutableStateOf<(() -> Unit)?>(null) }; var consentOk by remember { mutableStateOf(s.data.consent) }; var clearAsk by remember { mutableStateOf(false) }
    var stop by remember { mutableStateOf<(() -> Unit)?>(null) }
    // the conversation as shown: a copy taken on the main thread, so the worker thread can add to the session while it answers
    var shownHist by remember { mutableStateOf(s.hist.toList()) }
    val rest = remember { FocusRequester() }; LaunchedEffect(Unit) { runCatching { rest.requestFocus() } }
    val provider = if (s.data.mode == "claude") "Claude" else "Groq"
    fun words(e: Throwable): String = when (e) {
        is EfaiClient.Failure -> when (e.kind) {
            EfaiClient.Failure.Kind.OFFLINE -> ctx.getString(R.string.ef_e_offline); EfaiClient.Failure.Kind.UNAVAILABLE -> ctx.getString(R.string.ef_e_unavail)
            EfaiClient.Failure.Kind.DAILY_USER -> ctx.getString(R.string.ef_e_daily_user); EfaiClient.Failure.Kind.DAILY_ALL -> ctx.getString(R.string.ef_e_daily_all)
            EfaiClient.Failure.Kind.BUSY -> ctx.getString(R.string.ef_e_busy); EfaiClient.Failure.Kind.TOO_LONG -> ctx.getString(R.string.ef_e_long)
            EfaiClient.Failure.Kind.EMPTY -> ctx.getString(R.string.ef_e_empty); EfaiClient.Failure.Kind.CLAUDE_KEY -> ctx.getString(R.string.ef_e_key)
            EfaiClient.Failure.Kind.CREDITS -> ctx.getString(R.string.cr_out)
            else -> ctx.getString(R.string.ef_e_other).replace("{0}", e.status.toString())
        }
        is EfaiSession.Stop -> ctx.getString(if (e.why == EfaiSession.Stop.Why.NO_TEXT) R.string.ef_e_notext else R.string.ef_e_nothing)
        else -> ctx.getString(R.string.ef_e_other).replace("{0}", e.javaClass.simpleName)
    }
    // Efai questions, as the server counts them; watching a rewarded ad adds them (the server does, after Google's callback)
    var credits by remember { mutableStateOf(com.ahmetefe.lumen.efai.Credits.balance) }; var earning by remember { mutableStateOf(false) }
    DisposableEffect(Unit) { val off = com.ahmetefe.lumen.efai.Credits.listen { credits = it }; onDispose { off() } }
    LaunchedEffect(Unit) { kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { com.ahmetefe.lumen.efai.Credits.fetch(s.data.installId, s.data.version) } }
    fun earn() {
        val act = ctx as? android.app.Activity ?: return; if (earning) return; earning = true
        val before = com.ahmetefe.lumen.efai.Credits.info?.ads ?: 0
        com.ahmetefe.lumen.ads.Ads.showRewarded(act, s.data.installId) { st ->
            if (st != "earned") { earning = false; android.widget.Toast.makeText(ctx, ctx.getString(when (st) { "closed" -> R.string.cr_closed; "noad" -> R.string.cr_noad; else -> R.string.cr_failed }), android.widget.Toast.LENGTH_LONG).show(); return@showRewarded }
            scope.launch {
                var got: com.ahmetefe.lumen.efai.Credits.Info? = null
                for (k in 0 until 18) { got = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { com.ahmetefe.lumen.efai.Credits.fetch(s.data.installId, s.data.version) }; if (got != null && got.ads > before) break; got = null; kotlinx.coroutines.delay(1500) }
                earning = false
                if (got == null) { android.widget.Toast.makeText(ctx, ctx.getString(R.string.cr_wait), android.widget.Toast.LENGTH_LONG).show(); return@launch }
                extra.removeAll { it is Line2.Err }; rev++
                (act.window.decorView as? android.widget.FrameLayout)?.let { root -> com.ahmetefe.lumen.lightbook.LightBook.reward(act, root, got.reward, before == 0, ctx.getString(R.string.cr_earned), true, true) }
            }
        }
    }
    // scrolling waits for the list to hold the new line: it runs after the screen has drawn the change
    var scrollAsk by remember { mutableIntStateOf(0) }; fun scrollEnd() { scrollAsk++ }
    LaunchedEffect(scrollAsk) { if (scrollAsk > 0) { val n = listState.layoutInfo.totalItemsCount; if (n > 0) listState.animateScrollToItem(n - 1) } }
    LaunchedEffect(live.length / 120) { if (live.isNotEmpty()) { val n = listState.layoutInfo.totalItemsCount; if (n > 0) listState.scrollToItem(n - 1, 100_000) } }   // follow a streaming answer
    fun run(q: String, shown: String, langLine: String?) {
        if (busy || q.isBlank()) return
        if (s.cloud && !consentOk) { consentAsk = { run(q, shown, langLine) }; return }
        extra.removeAll { it is Line2.Err }; busy = true; live = ""; asking = q to shown.ifBlank { q }; lastTokens = null; phase = EfaiSession.Phase.SEARCHING
        val cancel = java.util.concurrent.atomic.AtomicBoolean(false); val client = EfaiClient()
        val job = scope.launch {
            try {
                val t = withContext(Dispatchers.IO) {
                    s.answer(q, shown, s.data.page, langLine, ctx.getString(R.string.ef_device_msg), ctx.getString(R.string.ef_key_msg), { cancel.get() }, { p -> scope.launch { phase = p } }) { d -> scope.launch { live = d; } }
                }
                if (!t.offline && t.tokens > 0) lastTokens = ctx.getString(R.string.ef_tokens).replace("{0}", NumberFormat.getIntegerInstance().format(t.tokens)).replace("{1}", provider).replace("{2}", if (s.data.mode == "claude") s.data.claudeModel else s.data.groqModel)
            } catch (e: Throwable) {
                if (!(e is EfaiClient.Failure && e.kind == EfaiClient.Failure.Kind.CANCELLED) && !cancel.get()) extra.add(Line2.Err(words(e), if (e is EfaiSession.Stop) null else q))
            } finally { shownHist = s.hist.toList(); busy = false; asking = null; live = ""; stop = null; rev++; scrollEnd() }
        }
        stop = { cancel.set(true); client.abort(); job.cancel() }
        rev++; scrollEnd()
    }
    val uiLangLine = EfaiAsk.ANS[s.data.lang]?.let { "Answer in $it." } ?: "Answer in ${s.data.uiLang}."
    // ---- a chosen part of the book (chat.js: selection / this page / chapter / page range / whole book) ----------------------
    var kind by remember { mutableStateOf(if (s.data.start == "sel" && s.data.sel != null) "sel" else s.data.start.takeIf { it != "sel" } ?: "doc") }
    var range by remember { mutableStateOf<Triple<Int, Int, String?>?>(null) }; var tab by remember { mutableStateOf("understand") }; var rangeAsk by remember { mutableStateOf(false) }; var chapAsk by remember { mutableStateOf(false) }
    val outline by produceState<List<com.ahmetefe.lumen.viewer.PdfOutline.Entry>>(emptyList(), s.data.doc) { value = withContext(Dispatchers.IO) { if (s.data.doc.isEmpty()) emptyList() else com.ahmetefe.lumen.PdfEngine.fileOf(s.data.doc)?.let { com.ahmetefe.lumen.viewer.PdfOutline.read(it) } ?: emptyList() } }
    fun ctxNow(): EfaiSession.Ctx? = when (kind) { "sel" -> s.data.sel?.let { EfaiSession.Ctx.Sel(it.first, it.second) }; "page" -> EfaiSession.Ctx.Page; "range" -> range?.let { EfaiSession.Ctx.Range(it.first, it.second, it.third) }; else -> null }
    /** the page as a JPEG data URL small enough for the proxy (at most ~1.9 MB), drawn by the PDF engine */
    fun pageJpeg(p: Int): String? { val sz = com.ahmetefe.lumen.PdfEngine.pageSizes(s.data.doc)?.getOrNull(p) ?: return null; val w = 1500; val h = (w * sz[1] / sz[0]).toInt().coerceIn(200, 3000)
        val b = com.ahmetefe.lumen.PdfEngine.renderTile(s.data.doc, p, w, h, 0, 0, w, h) ?: return null; var q = 85
        while (true) { val out = java.io.ByteArrayOutputStream(); b.compress(android.graphics.Bitmap.CompressFormat.JPEG, q, out); val u = "data:image/jpeg;base64," + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
            if (u.length <= 1_900_000 || q <= 40) return u.takeIf { it.length <= 2_000_000 }; q -= 15 } }
    var wantCards by remember { mutableStateOf(false) }
    fun runCtx(q: String, shown: String, vision: Boolean, cards: Boolean) {
        if (busy || q.isBlank()) return
        if (vision && (!s.cloud || s.data.doc.isEmpty())) { extra.add(Line2.Err(ctx.getString(R.string.ef_x_vision_cloud), null)); rev++; scrollEnd(); return }
        if (s.cloud && !consentOk) { consentAsk = { runCtx(q, shown, vision, cards) }; return }
        val c = ctxNow() ?: return; extra.removeAll { it is Line2.Err }; busy = true; live = ""; asking = q to shown.ifBlank { q }; lastTokens = null; phase = EfaiSession.Phase.THINKING; wantCards = cards
        val cancel = java.util.concurrent.atomic.AtomicBoolean(false); val cur = s.data.page
        val job = scope.launch {
            try {
                val t = withContext(Dispatchers.IO) {
                    fun look(prompt: String): Turn { val jpeg = pageJpeg(cur) ?: throw EfaiSession.Stop(EfaiSession.Stop.Why.NO_TEXT); return s.vision(cur, jpeg, prompt, shown.ifBlank { q }, uiLangLine, { cancel.get() }) { d -> scope.launch { live = d } } }
                    if (vision) look(q) else try { s.askCtx(c, q, shown, cur, uiLangLine, ctx.getString(R.string.ef_x_device), { cancel.get() }) { d -> scope.launch { live = d } } }
                        catch (_: EfaiSession.Scan) { if (s.data.doc.isEmpty()) throw EfaiSession.Stop(EfaiSession.Stop.Why.NO_TEXT); look(q + "\nThis page has no text layer (it is a scan or a photo). Answer from what is visible on the page.") }
                }
                if (!t.offline && t.tokens > 0) lastTokens = ctx.getString(R.string.ef_tokens).replace("{0}", NumberFormat.getIntegerInstance().format(t.tokens)).replace("{1}", provider).replace("{2}", if (s.data.mode == "claude") s.data.claudeModel else s.data.groqModel)
                if (cards && !t.offline) { val cs = EfaiCards.parse(t.text, t.pages.firstOrNull()?.minus(1) ?: cur); if (cs.isNotEmpty()) { shownHist = s.hist.toList(); extra.add(Line2.Cards(cs)) } }
            } catch (e: Throwable) {
                if (!(e is EfaiClient.Failure && e.kind == EfaiClient.Failure.Kind.CANCELLED) && !cancel.get()) extra.add(Line2.Err(if (e is EfaiSession.Stop) ctx.getString(R.string.ef_x_notext) else words(e), if (e is EfaiSession.Stop) null else q))
            } finally { shownHist = s.hist.toList(); busy = false; asking = null; live = ""; stop = null; rev++; scrollEnd() }
        }
        stop = { cancel.set(true); job.cancel() }; rev++; scrollEnd()
    }
    val quick = listOf(
        Triple(R.string.ef_q_book, "Give a short summary of this book.", true), Triple(R.string.ef_q_concepts, "What are the most important concepts in this book?", true),
        Triple(R.string.ef_q_concl, "What are the conclusions?", true), Triple(R.string.ef_q_simple, "Explain this page like I am a beginner.", true), Triple(R.string.ef_q_page, "Summarize this page", true))
    BackHandler(enabled = busy) { stop?.invoke() }

    @Suppress("UNUSED_VARIABLE") val r = rev
    val lines = shownHist.map { Line2.T(it) as Line2 } + extra
    Surface(color = Bg, modifier = Modifier.fillMaxSize().focusRequester(rest).focusable()) {
        Column(Modifier.safeDrawingPadding().imePadding()) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp, top = 8.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.ef_title), color = TextC, fontSize = 24.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
                    if (s.data.title.isNotEmpty()) Text(s.data.title, color = Dim, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                credits?.let { n -> Box(Modifier.padding(end = 4.dp).border(1.dp, if (n <= 0) Accent.copy(alpha = 0.6f) else Line, RoundedCornerShape(15.dp)).padding(horizontal = 10.dp, vertical = 6.dp).semantics(mergeDescendants = true) {}) {
                    Row(verticalAlignment = Alignment.CenterVertically) { Text(stringResource(R.string.cr_label) + ": ", color = Dim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.6.sp)
                        Text("$n", color = if (n <= 1) Accent else TextC, fontSize = 14.sp, fontWeight = FontWeight.Bold) } } }
                IconButton(onClick = { if (shownHist.isNotEmpty() && !busy) clearAsk = true }) { Icon(Icons.Filled.Delete, stringResource(R.string.ef_clear), tint = Dim) }
                TextButton(onClick = { stop?.invoke(); onBack() }) { Text(stringResource(R.string.lib_back)) }
            }
            Text(if (s.cloud) stringResource(R.string.ef_note_cloud).replace("{0}", provider) else stringResource(if (s.data.mode == "claude") R.string.ef_key_msg else R.string.ef_note_device), color = Dim, fontSize = 12.sp, lineHeight = 16.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
            LazyColumn(state = listState, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f).fillMaxWidth()) {
                if (lines.isEmpty() && asking == null) item { Bubble(false) { Text(stringResource(R.string.ef_hello), color = TextC, fontSize = 15.sp, lineHeight = 21.sp) } }
                itemsIndexed(lines) { i, l ->
                    when (l) {
                        is Line2.T -> if (l.t.role == "user") Bubble(true) { Text(l.t.text, color = TextC, fontSize = 15.sp, lineHeight = 21.sp) }
                            else Answer(l.t, onJump, if (i == shownHist.size - 1 && extra.isEmpty()) lastTokens else null) { reporting = it }
                        is Line2.Err -> Bubble(false, Warn.copy(alpha = 0.14f)) {
                            Text(l.msg, color = TextC, fontSize = 15.sp, lineHeight = 21.sp, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive })
                            if (l.msg == stringResource(R.string.cr_out) && com.ahmetefe.lumen.ads.Ads.on) TextButton(enabled = !earning, onClick = { earn() }) { Text(stringResource(if (earning) R.string.cr_preparing else R.string.cr_earn), color = Accent, fontWeight = FontWeight.SemiBold) }
                            else if (l.retry != null) TextButton(onClick = { val q = l.retry; extra.remove(l); rev++; run(q, "", null) }) { Text(stringResource(R.string.ef_retry)) }
                        }
                        is Line2.Cards -> Bubble(false) { var saved by remember(l) { mutableStateOf(l.saved) }
                            TextButton(enabled = !saved, onClick = { l.saved = true; saved = true; onCards(l.cards) }) { Text(if (saved) stringResource(R.string.ef_x_cards_saved).replace("{0}", "${l.cards.size}") else stringResource(R.string.ef_x_cards_save).replace("{0}", "${l.cards.size}")) } }
                        is Line2.Found -> Bubble(false) {
                            Text(stringResource(R.string.ef_which) + " “" + l.topic + "”", color = Dim, fontSize = 13.sp)
                            if (l.hits.isEmpty()) Text(stringResource(R.string.ef_not_found), color = TextC, fontSize = 15.sp, modifier = Modifier.padding(top = 6.dp))
                            else { Text(stringResource(R.string.ef_found), color = TextC, fontSize = 15.sp, modifier = Modifier.padding(top = 6.dp))
                                for ((p, t) in l.hits) Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.Top) { CiteChip(p + 1) { onJump(p) }; Text("$t…", color = TextC, fontSize = 14.sp, lineHeight = 19.sp, modifier = Modifier.padding(start = 8.dp)) } }
                        }
                    }
                }
                val a = asking
                if (a != null) {
                    item { Bubble(true) { Text(a.second, color = TextC, fontSize = 15.sp, lineHeight = 21.sp) } }
                    item { Bubble(false) {
                        if (live.isEmpty()) Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(color = Accent, strokeWidth = 2.dp, modifier = Modifier.size(18.dp)); Text(stringResource(if (phase == EfaiSession.Phase.SEARCHING) R.string.ef_searching else R.string.ef_thinking), color = Dim, fontSize = 14.sp, modifier = Modifier.padding(start = 10.dp)) }
                        else MdView(live, emptySet(), {})
                    } }
                }
            }
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp), contentPadding = PaddingValues(horizontal = 12.dp), modifier = Modifier.padding(bottom = 6.dp).semantics { contentDescription = ctx.getString(R.string.ef_x_context) }) {
                val chips = listOf(Triple("sel", ctx.getString(R.string.ef_x_sel), s.data.sel != null), Triple("page", ctx.getString(R.string.ef_x_page).replace("{0}", "${s.data.page + 1}"), true),
                    Triple("chap", range?.third ?: ctx.getString(R.string.ef_x_chap), outline.any { it.page >= 0 }), Triple("range", range?.takeIf { it.third == null }?.let { ctx.getString(R.string.ef_x_pages).replace("{0}", "${it.first}–${it.second}") } ?: ctx.getString(R.string.ef_x_range), true),
                    Triple("doc", ctx.getString(R.string.ef_x_doc), true))
                items(chips) { (id, label, ok) -> val on = if (id == "chap") kind == "range" && range?.third != null else if (id == "range") kind == "range" && range?.third == null else kind == id
                    Box(Modifier.heightIn(min = 36.dp).clip(RoundedCornerShape(18.dp)).background(if (on) Accent else Panel).border(1.dp, if (on) Accent else Line, RoundedCornerShape(18.dp))
                        .clickable(enabled = ok && !busy, role = Role.RadioButton) { when (id) { "chap" -> chapAsk = true; "range" -> rangeAsk = true; else -> kind = id } }.semantics { selected = on }.padding(horizontal = 12.dp, vertical = 7.dp), contentAlignment = Alignment.Center) {
                        Text(label, color = if (on) Skin.onAccent else if (ok) TextC else Dim, fontSize = 13.sp, maxLines = 1) } }
            }
            if (kind != "doc") LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(horizontal = 12.dp), modifier = Modifier.padding(bottom = 6.dp)) {
                items(listOf("understand" to R.string.ef_x_t_understand, "analyze" to R.string.ef_x_t_analyze, "study" to R.string.ef_x_t_study)) { (id, label) -> val on = tab == id
                    Box(Modifier.clip(RoundedCornerShape(10.dp)).background(if (on) Accent.copy(alpha = 0.25f) else Color.Transparent).clickable(role = Role.Tab) { tab = id }.padding(horizontal = 10.dp, vertical = 6.dp)) { Text(stringResource(label), color = if (on) TextC else Dim, fontSize = 13.sp, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal) } }
                items(EfaiActions.of(tab).filter { !(it.vision && kind == "sel") }) { a -> val l = stringResource(a.label)
                    Chip(l, enabled = !busy) { if (a.study) onStudy() else runCtx(a.prompt.replace("{LANG}", s.data.uiLang), l, a.vision, a.id == "cards") } }
            }
            if (kind == "doc") LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(horizontal = 12.dp), modifier = Modifier.padding(bottom = 6.dp)) {
                items(quick) { (label, prompt, _) -> val l = stringResource(label); Chip(l, enabled = !busy) { run(prompt, l, uiLangLine) } }
                item { Chip(stringResource(R.string.ef_q_find), enabled = !busy) {
                    val topic = input.trim(); if (topic.isEmpty()) { extra.add(Line2.Err(ctx.getString(R.string.ef_find_hint), null)); rev++; scrollEnd(); return@Chip }
                    input = ""; extra.removeAll { it is Line2.Err }; extra.add(Line2.Found(topic, s.findPages(topic))); rev++; scrollEnd() } }
            }
            Row(verticalAlignment = Alignment.Bottom, modifier = Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, bottom = 10.dp)) {
                OutlinedTextField(value = input, onValueChange = { input = it.take(2000) }, maxLines = 4, placeholder = { Text(stringResource(R.string.ef_input), color = Dim, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel), modifier = Modifier.weight(1f))
                Box(Modifier.padding(start = 8.dp).heightIn(min = 56.dp).clip(RoundedCornerShape(14.dp)).background(if (busy) Warn.copy(alpha = 0.85f) else Accent)
                    .clickable(role = Role.Button) { if (busy) stop?.invoke() else { val q = input; input = ""; if (kind == "doc") run(q, "", null) else runCtx(q, "", false, false) } }.padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
                    Text(stringResource(if (busy) R.string.ef_stop else R.string.ef_send), color = Color.White, fontWeight = FontWeight.SemiBold) }
            }
        }
    }
    if (rangeAsk) { var v by remember { mutableStateOf("") }; val n = s.data.pages.size
        AlertDialog(onDismissRequest = { rangeAsk = false }, containerColor = Panel, titleContentColor = TextC, title = { Text(stringResource(R.string.ef_x_range)) },
            text = { OutlinedTextField(v, { v = it.take(12) }, singleLine = true, placeholder = { Text("12-18") }, keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number)) },
            confirmButton = { TextButton(onClick = { val m = Regex("^\\s*(\\d+)\\s*(?:[-–]\\s*(\\d+))?\\s*$").find(v); if (m != null) { var a = m.groupValues[1].toInt().coerceIn(1, maxOf(1, n)); var b = (m.groupValues[2].toIntOrNull() ?: a).coerceIn(1, maxOf(1, n)); if (b < a) { val t = a; a = b; b = t }
                if (b - a > 29) { b = a + 29; android.widget.Toast.makeText(ctx, ctx.getString(R.string.ef_x_long), android.widget.Toast.LENGTH_LONG).show() }; range = Triple(a, b, null); kind = "range"; rangeAsk = false } }) { Text(stringResource(R.string.ef_x_use)) } },
            dismissButton = { TextButton(onClick = { rangeAsk = false }) { Text(stringResource(R.string.lib_back)) } }) }
    if (chapAsk) { val n = s.data.pages.size; val top = outline.filter { it.page >= 0 && it.level <= 1 }
        val chs = top.mapIndexed { i, x -> val nx = top.drop(i + 1).firstOrNull { it.level <= x.level && it.page > x.page }; Triple(x, x.page + 1, maxOf(x.page + 1, nx?.page ?: n)) }
        AlertDialog(onDismissRequest = { chapAsk = false }, containerColor = Panel, titleContentColor = TextC, title = { Text(stringResource(R.string.ef_x_chap)) },
            text = { LazyColumn(Modifier.heightIn(max = 420.dp)) { items(chs) { (e, a, b0) -> Row(Modifier.fillMaxWidth().clickable { var b = b0; if (b - a > 29) { b = a + 29; android.widget.Toast.makeText(ctx, ctx.getString(R.string.ef_x_long), android.widget.Toast.LENGTH_LONG).show() }
                range = Triple(a, b, if (e.title.length > 26) e.title.take(25) + "…" else e.title); kind = "range"; chapAsk = false }.padding(start = (8 + e.level * 14).dp, top = 10.dp, bottom = 10.dp, end = 8.dp)) {
                Text(e.title, color = TextC, fontSize = 15.sp, modifier = Modifier.weight(1f)); Text("$a–$b0", color = Dim, fontSize = 13.sp) } } } },
            confirmButton = {}, dismissButton = { TextButton(onClick = { chapAsk = false }) { Text(stringResource(R.string.lib_back)) } }) }
    val ask = consentAsk
    if (ask != null) AlertDialog(onDismissRequest = { consentAsk = null }, containerColor = Panel, titleContentColor = TextC, textContentColor = TextC,
        title = { Text(stringResource(R.string.ef_c_title)) },
        text = { Column {
            Text(stringResource(R.string.ef_c_body), fontSize = 15.sp, lineHeight = 21.sp)
            for (k in listOf(R.string.ef_c_1, R.string.ef_c_2)) Row(Modifier.padding(top = 8.dp)) { Text("•  ", color = Accent); Text(stringResource(k), fontSize = 14.sp, lineHeight = 20.sp) }
            Text(stringResource(R.string.ef_c_note) + " " + stringResource(if (s.data.mode == "claude") R.string.ef_c_claude else R.string.ef_c_groq), color = Dim, fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 10.dp))
            Text(stringResource(R.string.ef_c_later), color = Dim, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
        } },
        confirmButton = { TextButton(onClick = { consentOk = true; onConsent("yes"); consentAsk = null; ask() }) { Text(stringResource(R.string.ef_c_yes), fontWeight = FontWeight.SemiBold) } },
        dismissButton = { TextButton(onClick = { s.deviceOnly = true; onConsent("no"); consentAsk = null; ask() }) { Text(stringResource(R.string.ef_c_no)) } })
    if (clearAsk) AlertDialog(onDismissRequest = { clearAsk = false }, containerColor = Panel, titleContentColor = TextC,
        title = { Text(stringResource(R.string.ef_clear_q)) },
        confirmButton = { TextButton(onClick = { s.clear(); shownHist = emptyList(); extra.clear(); lastTokens = null; clearAsk = false; rev++ }) { Text(stringResource(R.string.ef_clear_yes), color = Warn, fontWeight = FontWeight.SemiBold) } },
        dismissButton = { TextButton(onClick = { clearAsk = false }) { Text(stringResource(R.string.lib_back)) } })
}

@Composable private fun Bubble(mine: Boolean, color: Color = if (mine) Accent.copy(alpha = 0.22f) else Panel, content: @Composable () -> Unit) =
    Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Column(Modifier.widthIn(max = 620.dp).clip(RoundedCornerShape(16.dp)).background(color).padding(horizontal = 14.dp, vertical = 11.dp)) { content() } }

@Composable private fun Chip(text: String, enabled: Boolean, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 40.dp).clip(RoundedCornerShape(20.dp)).background(Panel).border(1.dp, Line, RoundedCornerShape(20.dp)).clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 9.dp), contentAlignment = Alignment.Center) {
        Text(text, color = if (enabled) TextC else Dim, fontSize = 14.sp, maxLines = 1) }

@Composable private fun CiteChip(page: Int, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 32.dp).clip(RoundedCornerShape(10.dp)).background(Accent.copy(alpha = 0.22f)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 10.dp, vertical = 6.dp), contentAlignment = Alignment.Center) {
        Text("p.$page", color = Color(0xFFC9CEFF), fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }

@OptIn(ExperimentalLayoutApi::class)
@Composable private fun Answer(t: Turn, onJump: (Int) -> Unit, foot: String?, onReport: (String) -> Unit = {}) {
    val ctx = LocalContext.current; val allowed = t.pages.toSet(); var copied by remember(t) { mutableStateOf(false) }
    Bubble(false) {
        MdView(t.text, allowed, onJump)
        val shown = (if (t.offline) t.pages else t.cited.ifEmpty { t.pages }).take(8)
        if (shown.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 10.dp)) {
            Text(stringResource(if (t.offline) R.string.ef_closest else R.string.ef_pages_used) + ":", color = Dim, fontSize = 12.sp, modifier = Modifier.padding(top = 7.dp))
            for (p in shown) CiteChip(p) { onJump(p - 1) }
        }
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
            if (foot != null) Text(foot, color = Dim, fontSize = 11.sp, modifier = Modifier.weight(1f)) else Box(Modifier.weight(1f))
            TextButton(onClick = { (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Efai", EfaiMarkdown.plain(t.text))); copied = true }) {
                Text(stringResource(if (copied) R.string.ef_copied else R.string.ef_copy), fontSize = 13.sp) }
            if (!t.offline) TextButton(onClick = { onReport(t.text) }) { Text(stringResource(R.string.ef_report), fontSize = 13.sp, color = Dim) }
        }
    }
}

private val ITALIC = Regex("(?<![*\\w])\\*(?!\\s)(.+?)(?<!\\s)\\*(?![*\\w])|(?<!\\w)_(?!\\s)(.+?)(?<!\\s)_(?!\\w)|`([^`]+)`")
/** one line of an answer: bold / italic / `code` / formulas read as text / page citations as links to the page */
private fun inlineText(src: String, allowed: Set<Int>, onJump: (Int) -> Unit, linkStyle: TextLinkStyles): AnnotatedString = buildAnnotatedString {
    fun styled(s: String, bold: Boolean) {
        var last = 0
        for (m in ITALIC.findAll(s)) {
            if (m.range.first > last) withStyle(SpanStyle(fontWeight = if (bold) FontWeight.Bold else null)) { append(s.substring(last, m.range.first)) }
            val code = m.groupValues[3]
            if (code.isNotEmpty()) withStyle(SpanStyle(fontFamily = FontFamily.Monospace, background = Color(0x33FFFFFF), fontSize = 14.sp)) { append("\u2009" + code + "\u2009") }
            else withStyle(SpanStyle(fontStyle = FontStyle.Italic, fontWeight = if (bold) FontWeight.Bold else null)) { append(m.groupValues[1].ifEmpty { m.groupValues[2] }) }
            last = m.range.last + 1
        }
        if (last < s.length) withStyle(SpanStyle(fontWeight = if (bold) FontWeight.Bold else null)) { append(s.substring(last)) }
    }
    for (sg in EfaiFormat.segments(TexText.inline(src), allowed)) when (sg) {
        is Seg.Txt -> styled(sg.s, sg.bold)
        is Seg.Cite -> { if (length > 0 && !this.toAnnotatedString().text.endsWith(" ")) append(" "); withLink(LinkAnnotation.Clickable("p" + sg.page, linkStyle) { onJump(sg.page - 1) }) { append("\u2009p.${sg.page}\u2009") } }
        Seg.Para -> append("\n\n")
    }
}

/** Efai 2.0: an answer as a student reads it (EfaiMarkdown): headings, lists, quotes, code with a copy button, tables as a
 *  grid, formulas as readable text; never raw "|", "#", "<br>" or "\\frac" */
@Composable private fun MdView(text: String, allowed: Set<Int>, onJump: (Int) -> Unit) {
    val ctx = LocalContext.current
    val linkStyle = TextLinkStyles(SpanStyle(color = Color(0xFFC9CEFF), background = Accent.copy(alpha = 0.22f), fontWeight = FontWeight.SemiBold))
    val blocks = remember(text) { EfaiMarkdown.blocks(text) }
    SelectionContainer { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (b in blocks) when (b) {
            is MdBlock.Heading -> Text(inlineText(b.text, allowed, onJump, linkStyle), color = TextC, fontSize = if (b.level <= 2) 18.sp else 16.sp, fontWeight = FontWeight.Bold, lineHeight = 24.sp, modifier = Modifier.semantics { heading() })
            is MdBlock.Para -> Text(inlineText(b.text, allowed, onJump, linkStyle), color = TextC, fontSize = 15.sp, lineHeight = 22.sp)
            is MdBlock.Item -> Row(Modifier.padding(start = (b.depth * 16).dp)) {
                Text(b.marker, color = Accent, fontSize = 15.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.width(22.dp))
                Text(inlineText(b.text, allowed, onJump, linkStyle), color = TextC, fontSize = 15.sp, lineHeight = 22.sp) }
            is MdBlock.Quote -> Row(Modifier.height(IntrinsicSize.Min)) {
                Box(Modifier.width(3.dp).fillMaxHeight().background(Accent.copy(alpha = 0.6f)))
                Text(inlineText(b.text, allowed, onJump, linkStyle), color = Dim, fontSize = 15.sp, lineHeight = 22.sp, fontStyle = FontStyle.Italic, modifier = Modifier.padding(start = 10.dp)) }
            is MdBlock.Math -> Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Accent.copy(alpha = 0.12f)).horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 10.dp)) {
                Text(b.text, color = TextC, fontSize = 17.sp, fontFamily = FontFamily.Serif) }
            is MdBlock.Code -> Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Color(0xFF0E1017))) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(start = 12.dp)) {
                    Text(b.lang.ifEmpty { "code" }, color = Dim, fontSize = 12.sp, modifier = Modifier.weight(1f))
                    var done by remember(b) { mutableStateOf(false) }
                    TextButton(onClick = { (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("code", b.text)); done = true }) {
                        Text(stringResource(if (done) R.string.ef_copied else R.string.ef_copy), fontSize = 12.sp) } }
                Box(Modifier.horizontalScroll(rememberScrollState()).padding(start = 12.dp, end = 12.dp, bottom = 10.dp)) {
                    Text(b.text, color = Color(0xFFE6E8F2), fontSize = 13.sp, lineHeight = 19.sp, fontFamily = FontFamily.Monospace, softWrap = false) } }
            is MdBlock.Table -> {
                val cols = b.head.size
                val widths = remember(b) { (0 until cols).map { c -> ((listOf(b.head) + b.rows).maxOf { r -> EfaiMarkdown.inlinePlain(r.getOrElse(c) { "" }).length }.coerceIn(4, 28) * 8 + 24).dp } }
                Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).border(1.dp, Line, RoundedCornerShape(10.dp)).horizontalScroll(rememberScrollState())) { Column {
                    (listOf(b.head) + b.rows).forEachIndexed { ri, r -> Row(Modifier.background(if (ri == 0) Accent.copy(alpha = 0.18f) else if (ri % 2 == 0) Color(0x0DFFFFFF) else Color.Transparent)) {
                        for (c in 0 until cols) Text(inlineText(r.getOrElse(c) { "" }, allowed, onJump, linkStyle), color = TextC, fontSize = 14.sp, lineHeight = 19.sp,
                            fontWeight = if (ri == 0) FontWeight.SemiBold else null, modifier = Modifier.width(widths[c]).padding(horizontal = 10.dp, vertical = 7.dp)) } }
                } }
            }
            MdBlock.Rule -> Box(Modifier.fillMaxWidth().height(1.dp).background(Line))
        }
    } }
}

/** the actions of the chosen-part panel (chat.js ACTIONS): what to do, its label, whether it looks at the page picture */
private object EfaiActions {
    class A(val id: String, val label: Int, val prompt: String, val vision: Boolean = false, val study: Boolean = false)
    fun of(tab: String): List<A> = when (tab) {
        "analyze" -> listOf(A("image", R.string.ef_a_image, "Look at this page. Describe and explain the images, diagrams or figures on it: what they show and what the reader should learn from them.", vision = true),
            A("chart", R.string.ef_a_chart, "Interpret the chart or graph on this page: what is measured, the trend, the key numbers and the conclusion.", vision = true),
            A("table", R.string.ef_a_table, "Explain the table in this text: what the columns mean and what the important values show."),
            A("formula", R.string.ef_a_formula, "Find the formulas or equations here. Explain each symbol and what the formula means. If values are given, solve it step by step."),
            A("facts", R.string.ef_a_facts, "Extract the most important facts, numbers, dates and names as a short list."))
        "study" -> listOf(A("quiz", R.string.ef_a_quiz, "Write 5 multiple-choice questions (A–D) about this text, then an answer key with a one-line explanation for each."),
            A("cards", R.string.ef_a_cards, "Write 8 flashcards as \"Q: … / A: …\" pairs covering the key ideas of this text."),
            A("concepts", R.string.ef_a_concepts, "List the key concepts and terms in this text, each with a one-line definition."),
            A("notes", R.string.ef_a_notes, "Write compact revision notes for this text with short headings and bullet points."), A("studymode", R.string.ef_a_studymode, "STUDY", study = true))
        else -> listOf(A("explain", R.string.ef_a_explain, "Explain this clearly, step by step."), A("simplify", R.string.ef_a_simplify, "Explain this to a complete beginner, in simple everyday words."),
            A("summary", R.string.ef_a_summary, "Summarize this in 3 to 5 short bullet points."), A("examples", R.string.ef_a_examples, "Give 2 or 3 concrete examples that make this easier to understand."),
            A("translate", R.string.ef_a_translate, "Translate this text into {LANG}. Keep the meaning exact. Output only the translation."))
    }
}
