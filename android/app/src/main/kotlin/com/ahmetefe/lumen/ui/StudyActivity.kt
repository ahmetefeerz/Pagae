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
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ahmetefe.lumen.R
import com.ahmetefe.lumen.study.StudyCore
import com.ahmetefe.lumen.study.StudyDeck
import com.ahmetefe.lumen.study.StudyDecks
import com.ahmetefe.lumen.study.StudyItem
import com.ahmetefe.lumen.study.StudySession
import org.json.JSONObject
import java.util.Locale
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/**
 * Native study mode (Jetpack Compose): the reader's decks, a deck's numbers and topics, and the sessions themselves -
 * multiple choice, true/false, flashcards and typed answers, as a review or as an exam - with the same spaced repetition as
 * the web app (StudyCore.kt). Decks are a copy the web app sends; what a session changes goes back when the screen closes.
 * Writing new questions with AI stays in the web app for now.
 */
class StudyActivity : ComponentActivity() {
    private val changed = LinkedHashMap<String, LinkedHashMap<String, StudyItem>>(); private val history = ArrayList<JSONObject>()
    override fun attachBaseContext(base: Context) {
        val lang = pendingLang
        if (lang.isNullOrEmpty()) { super.attachBaseContext(base); return }
        val cfg = Configuration(base.resources.configuration); cfg.setLocale(Locale.forLanguageTag(lang)); super.attachBaseContext(base.createConfigurationContext(cfg))
    }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); edgeToEdge()
        val decks = held ?: StudyDecks.parse(pendingDecks).also { held = it }; pendingDecks = null
        val first = pendingBook
        setContent { PagaeTheme(content = { StudyScreen(decks, first, record = ::record, onBack = { finish() }) }) }
    }
    private fun record(book: String, items: Collection<StudyItem>, line: JSONObject?) { val m = changed.getOrPut(book) { LinkedHashMap() }; for (x in items) m[x.id] = x; if (line != null) history.add(line) }
    override fun finish() { if (changed.isNotEmpty() || history.isNotEmpty()) setResult(RESULT_OK, Intent().also { stash = StudyDecks.ops(changed.mapValues { it.value.values }, history) }) else setResult(RESULT_CANCELED); held = null; super.finish() }
    companion object {
        @Volatile var pendingLang: String? = null; @Volatile var pendingDecks: String? = null; @Volatile var pendingBook: String? = null
        /** the decks while the screen lives (kept across a rotation; they can be far too large for a saved-state bundle) */
        private var held: List<StudyDeck>? = null
        /** what the last study screen changed, waiting to be collected by the main screen (it can be too large for an intent) */
        @Volatile var stash: String? = null
    }
}

private val Bg get() = Skin.bg; private val Panel get() = Skin.panel; private val Line get() = Skin.line; private val TextC get() = Skin.text; private val Dim get() = Skin.dim; private val Accent get() = Skin.accent
private val Good = Color(0xFF2E7D5B); private val Bad = Color(0xFF9C3B48); private const val LETTERS = "ABCDEF"

@Composable private fun Pill(text: String, modifier: Modifier = Modifier, color: Color = Accent, enabled: Boolean = true, pad: Int = 18, size: Int = 16, onClick: () -> Unit) =
    Box(modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(14.dp)).background(color).alpha(if (enabled) 1f else 0.45f).clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = pad.dp, vertical = 12.dp), contentAlignment = Alignment.Center) {
        Text(text, color = Color.White, fontSize = size.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis) }

/** after an answer the way on (Next, or the grades) can sit below the fold on a small screen: scroll it into view */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable private fun Modifier.showMe(): Modifier { val r = remember { BringIntoViewRequester() }; LaunchedEffect(Unit) { delay(60); runCatching { r.bringIntoView() } }; return bringIntoViewRequester(r) }

@Composable
fun StudyScreen(decks: List<StudyDeck>, firstBook: String?, record: (String, Collection<StudyItem>, JSONObject?) -> Unit, onBack: () -> Unit) {
    var deck by remember { mutableStateOf(decks.firstOrNull { it.book == firstBook } ?: decks.singleOrNull()) }
    var session by remember { mutableStateOf<StudySession?>(null) }; var tick by remember { mutableIntStateOf(0) }       // [tick] redraws after the session object changed
    var result by remember { mutableStateOf<StudySession.Result?>(null) }
    var topic by remember { mutableStateOf<String?>(null) }; var examN by remember { mutableIntStateOf(10) }
    val rest = remember { FocusRequester() }; LaunchedEffect(session == null, deck) { runCatching { rest.requestFocus() } }
    fun start(d: StudyDeck, mode: String, n: Int, only: String? = null) {
        val items = StudyCore.buildSession(d.items, mode, n, topic, only, System.currentTimeMillis()) { Math.random() }
        if (items.isNotEmpty()) { result = null; session = StudySession(mode, items) { System.currentTimeMillis() }; tick++ }
    }
    fun close(d: StudyDeck, s: StudySession, finished: Boolean) {
        val r = s.result(); record(d.book, s.touched.values, if (r.asked > 0) StudyDecks.historyLine(d.book, s.mode, r, System.currentTimeMillis()) else null)
        session = null; result = if (finished) r else null
    }
    BackHandler(enabled = deck != null && decks.size > 1 || session != null || result != null) {
        val s = session; val d = deck
        if (s != null && d != null) close(d, s, false) else if (result != null) result = null else deck = null
    }
    Surface(color = Bg, modifier = Modifier.fillMaxSize().focusRequester(rest).focusable()) {
        Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp)) {
            val s = session; val d = deck; val r = result
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Text(when { s != null -> stringResource(if (s.exam) R.string.st_exam else R.string.st_study); r != null -> stringResource(R.string.st_result); else -> stringResource(R.string.st_title) },
                    color = TextC, fontSize = 26.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
                TextButton(onClick = { if (s != null && d != null) close(d, s, false) else if (r != null) result = null else if (d != null && decks.size > 1) deck = null else onBack() }) { Text(stringResource(R.string.lib_back)) }
            }
            if (d != null) Text(d.title, color = Dim, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(bottom = 10.dp))
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                when {
                    decks.isEmpty() -> Text(stringResource(R.string.st_no_decks), color = Dim, fontSize = 15.sp, modifier = Modifier.padding(top = 40.dp))
                    d == null -> for (x in decks) DeckRow(x) { deck = x; topic = null }
                    s != null -> key(s, tick) { Play(s, onChange = { tick++ }, onDone = { close(d, s, true) }) }
                    r != null -> ResultView(r, onAgain = { start(d, "study", 10) }, onDone = { result = null })
                    else -> DeckHome(d, topic, examN, setTopic = { topic = if (topic == it) null else it }, setExamN = { examN = it }, start = { mode, n, only -> start(d, mode, n, only) })
                }
                Spacer(Modifier.height(28.dp))
            }
        }
    }
}

@Composable private fun DeckRow(d: StudyDeck, open: () -> Unit) {
    val c = remember(d) { StudyCore.counts(d.items, System.currentTimeMillis()) }
    Column(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(RoundedCornerShape(14.dp)).background(Panel).clickable(role = Role.Button, onClick = open).padding(16.dp)) {
        Text(d.title, color = TextC, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text("${c.due} ${stringResource(R.string.st_due)} · ${c.fresh} ${stringResource(R.string.st_new)} · ${c.total}", color = Dim, fontSize = 13.sp, modifier = Modifier.padding(top = 2.dp, bottom = 8.dp))
        LinearProgressIndicator(progress = { if (c.total > 0) c.mastered.toFloat() / c.total else 0f }, color = Accent, trackColor = Color.White.copy(alpha = 0.12f), drawStopIndicator = {}, gapSize = 0.dp, modifier = Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(4.dp)))
    }
}

@Composable private fun DeckHome(d: StudyDeck, topic: String?, examN: Int, setTopic: (String) -> Unit, setExamN: (Int) -> Unit, start: (String, Int, String?) -> Unit) {
    val now = System.currentTimeMillis(); val c = StudyCore.counts(d.items, now); val topics = remember(d) { StudyCore.topicStats(d.items.filter(StudyCore::usable)) }
    val chip = FilterChipDefaults.filterChipColors(containerColor = Panel, labelColor = Dim, selectedContainerColor = Accent.copy(alpha = 0.25f), selectedLabelColor = TextC)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 14.dp)) {
        for ((n, label) in listOf(c.due to R.string.st_due, c.fresh to R.string.st_new, c.mastered to R.string.st_mastered))
            Column(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(Panel).padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) { Text("$n", color = TextC, fontSize = 22.sp, fontWeight = FontWeight.SemiBold); Text(stringResource(label), color = Dim, fontSize = 12.sp) }
    }
    Pill(stringResource(R.string.st_review), Modifier.fillMaxWidth(), enabled = c.total > 0) { start("study", 10, null) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
        Pill(stringResource(R.string.st_cards), Modifier.weight(1f), color = Panel, enabled = c.c > 0) { start("study", 10, "c") }
        Pill(stringResource(R.string.st_exam), Modifier.weight(1f), color = Panel, enabled = c.q > 0) { start("exam", examN, null) }
    }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 10.dp)) {
        Text(stringResource(R.string.st_exam_len), color = Dim, fontSize = 13.sp, modifier = Modifier.weight(1f))
        for (n in listOf(10, 20, 40)) FilterChip(selected = examN == n, onClick = { setExamN(n) }, label = { Text("$n") }, colors = chip)
    }
    if (topics.size > 1 || (topics.size == 1 && topics[0].topic != "-")) {
        Text(stringResource(R.string.st_topics), color = Dim, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 20.dp, bottom = 8.dp).semantics { heading() })
        for (t in topics.take(14)) { val on = topic == t.topic; val acc = t.acc
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp).clip(RoundedCornerShape(12.dp)).background(if (on) Accent.copy(alpha = 0.22f) else Panel).clickable(role = Role.Button) { setTopic(t.topic) }.padding(horizontal = 14.dp, vertical = 12.dp)) {
                Text(if (t.topic == "-") stringResource(R.string.st_general) else t.topic, color = TextC, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(if (acc == null) "—" else "${(acc * 100).roundToInt()}%", color = Dim, fontSize = 13.sp, modifier = Modifier.padding(start = 10.dp)) } }
    }
    Text(stringResource(R.string.st_note), color = Dim, fontSize = 12.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 18.dp))
}

/**
 * One step of a session. The session is a plain object (StudyCore.kt stays free of Compose so it can be parity-tested on the
 * JVM), so Compose cannot see it change; the caller wraps this in key(session, tick) and bumps [tick] through [onChange], which
 * throws the old step away and draws it again from the session. (An unused "revision" parameter does not work: the Compose
 * compiler leaves unused parameters out of its skip check.)
 */
@Composable private fun Play(s: StudySession, onChange: () -> Unit, onDone: () -> Unit) {
    val it = s.current; if (it == null) { LaunchedEffect(Unit) { onDone() }; return }
    fun advance() { s.next(); if (s.finished) onDone() else onChange() }
    Text("${minOf(s.index + 1, s.size)} / ${s.size}", color = Dim, fontSize = 13.sp)
    LinearProgressIndicator(progress = { s.index.toFloat() / maxOf(s.size, 1) }, color = Accent, trackColor = Color.White.copy(alpha = 0.12f), drawStopIndicator = {}, gapSize = 0.dp, modifier = Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 14.dp).height(4.dp).clip(RoundedCornerShape(4.dp)))
    Text(it.q, color = TextC, fontSize = 18.sp, lineHeight = 25.sp, modifier = Modifier.padding(bottom = 14.dp).semantics { liveRegion = LiveRegionMode.Polite })
    if (it.src == "ai-solved") Text(stringResource(R.string.st_ai_answer), color = Color(0xFFFFC46B), fontSize = 12.sp, modifier = Modifier.padding(bottom = 10.dp))
    val right = stringResource(R.string.st_right_word); val wrong = stringResource(R.string.st_wrong_word)
    when (it.t) {
        "q" -> {
            val picked = s.picked
            it.o.forEachIndexed { k, o ->
                val bg = when { picked == null -> Panel; s.exam -> if (k == picked) Accent.copy(alpha = 0.35f) else Panel; k == it.a -> Good; k == picked -> Bad; else -> Panel }
                val state = if (picked != null && !s.exam) (if (k == it.a) right else if (k == picked) wrong else "") else ""
                Row(Modifier.fillMaxWidth().padding(bottom = 8.dp).heightIn(min = 52.dp).clip(RoundedCornerShape(14.dp)).background(bg).border(1.dp, Line, RoundedCornerShape(14.dp)).alpha(if (picked != null && !s.exam && k != it.a && k != picked) 0.55f else 1f)
                    .clickable(enabled = picked == null, role = Role.Button) { s.pick(k); onChange() }.semantics { if (state.isNotEmpty()) stateDescription = state }.padding(horizontal = 14.dp, vertical = 13.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(LETTERS[k].toString(), color = TextC, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, modifier = Modifier.padding(end = 12.dp)); Text(o, color = TextC, fontSize = 16.sp, lineHeight = 22.sp) }
            }
            if (picked != null) {
                if (!s.exam) { Text(if (picked == it.a) right else wrong, color = if (picked == it.a) Color(0xFF7BE0B0) else Color(0xFFFF9AA5), fontSize = 16.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp).semantics { liveRegion = LiveRegionMode.Assertive })
                    if (it.e.isNotBlank()) Text(it.e, color = TextC, fontSize = 15.sp, lineHeight = 21.sp, modifier = Modifier.padding(top = 6.dp)) }
                Pill(stringResource(if (s.index + 1 >= s.size) R.string.st_finish else R.string.book_next), Modifier.fillMaxWidth().padding(top = 14.dp).showMe()) { advance() }
            }
        }
        "s" -> {
            var text by remember(s.index) { mutableStateOf("") }
            if (!s.shown) {
                OutlinedTextField(value = text, onValueChange = { text = it.take(600) }, minLines = 2, placeholder = { Text(stringResource(R.string.st_type), color = Dim) }, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedTextColor = TextC, unfocusedTextColor = TextC, cursorColor = Accent, focusedContainerColor = Panel, unfocusedContainerColor = Panel), modifier = Modifier.fillMaxWidth())
                Pill(stringResource(R.string.st_check), Modifier.fillMaxWidth().padding(top = 12.dp)) { s.check(text); onChange() }
            } else {
                val sc = s.score
                Text(stringResource(if (sc >= 0.6) R.string.st_looks_right else if (sc > 0) R.string.st_partly else R.string.st_not_quite), color = if (sc >= 0.6) Color(0xFF7BE0B0) else Color(0xFFFFC46B), fontSize = 16.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive })
                Text(stringResource(R.string.st_your_answer) + ": " + s.typed.ifEmpty { "—" }, color = Dim, fontSize = 14.sp, modifier = Modifier.padding(top = 6.dp))
                Text(stringResource(R.string.st_model_answer) + ": " + it.e, color = TextC, fontSize = 15.sp, lineHeight = 21.sp, modifier = Modifier.padding(top = 6.dp))
                if (it.why.isNotBlank()) Text(it.why, color = Dim, fontSize = 14.sp, modifier = Modifier.padding(top = 6.dp))
                Grades(listOf(0 to R.string.st_g_wrong, 1 to R.string.st_g_hard, 2 to R.string.st_g_right, 3 to R.string.st_g_easy)) { g -> s.rate(g); if (s.finished) onDone() else onChange() }
            }
        }
        else -> {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Panel).padding(18.dp)) {
                if (!s.shown) Text("?", color = Dim, fontSize = 28.sp, modifier = Modifier.align(Alignment.CenterHorizontally))
                else { Text(it.e, color = TextC, fontSize = 17.sp, lineHeight = 24.sp, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                    if (it.quote.isNotBlank()) Text("“" + it.quote + "”", color = Dim, fontSize = 14.sp, fontStyle = FontStyle.Italic, lineHeight = 20.sp, modifier = Modifier.padding(top = 10.dp)) }
            }
            if (!s.shown) Pill(stringResource(R.string.st_show), Modifier.fillMaxWidth().padding(top = 14.dp)) { s.reveal(); onChange() }
            else Grades(listOf(0 to R.string.st_g_forgot, 1 to R.string.st_g_hard, 2 to R.string.st_g_good, 3 to R.string.st_g_easy)) { g -> s.rate(g); if (s.finished) onDone() else onChange() }
        }
    }
}

/** the four verdicts share the width evenly, so none is pushed off a narrow screen */
@Composable private fun Grades(labels: List<Pair<Int, Int>>, rate: (Int) -> Unit) = Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().padding(top = 14.dp).showMe()) {
    for ((g, label) in labels) Pill(stringResource(label), Modifier.weight(1f), color = when (g) { 0 -> Bad; 1 -> Color(0xFF7A5A2A); 2 -> Good; else -> Accent }, pad = 4, size = 14) { rate(g) } }

@Composable private fun ResultView(r: StudySession.Result, onAgain: () -> Unit, onDone: () -> Unit) {
    val pct = if (r.asked > 0) (100.0 * r.right / r.asked).roundToInt() else 0
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Panel).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text("$pct%", color = TextC, fontSize = 40.sp, fontWeight = FontWeight.SemiBold); Text("${r.right} / ${r.asked} · ${r.seconds / 60}:${(r.seconds % 60).toString().padStart(2, '0')}", color = Dim, fontSize = 14.sp) }
    if (r.wrong.isNotEmpty()) {
        Text(stringResource(R.string.st_to_review) + " (${r.wrong.size})", color = Dim, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 18.dp, bottom = 8.dp).semantics { heading() })
        for ((it, pick) in r.wrong.take(30)) Column(Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(12.dp)).background(Panel).padding(14.dp)) {
            Text(it.q, color = TextC, fontSize = 15.sp, lineHeight = 21.sp)
            Text(stringResource(R.string.st_your_answer) + ": " + (it.o.getOrNull(pick) ?: "—"), color = Color(0xFFFF9AA5), fontSize = 14.sp, modifier = Modifier.padding(top = 6.dp))
            Text(stringResource(R.string.st_answer) + ": " + (it.o.getOrNull(it.a) ?: it.e), color = Color(0xFF7BE0B0), fontSize = 14.sp, modifier = Modifier.padding(top = 2.dp)) }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 16.dp)) { Pill(stringResource(R.string.st_review), Modifier.weight(1f)) { onAgain() }; Pill(stringResource(R.string.lib_back), Modifier.weight(1f), color = Panel) { onDone() } }
}
