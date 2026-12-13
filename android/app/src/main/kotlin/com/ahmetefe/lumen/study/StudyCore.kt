package com.ahmetefe.lumen.study

import java.text.Normalizer
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * One thing to learn: a multiple-choice or true/false question ("q"), a flashcard ("c") or a short-answer question ("s"),
 * with where it stands in spaced repetition. Field names are the web app's (the deck is its data).
 */
class StudyItem(
    val id: String, val t: String, val q: String, val o: List<String>, val a: Int, val e: String, val k: List<String>,
    val tp: String, val p: Int, val kind: String, val quote: String, val why: String, val src: String, val fig: Boolean,
    var box: Int = 0, var n: Int = 0, var ok: Int = 0, var bad: Int = 0, var due: Long = 0, var last: Long = 0,
) { val topic get() = tp.ifEmpty { "-" } }

class StudyCounts(val total: Int, val q: Int, val c: Int, val s: Int, val due: Int, val fresh: Int, val mastered: Int)
class TopicStat(val topic: String, val n: Int, val seen: Int, val ok: Int, val bad: Int, val box: Int) {
    /** share of right answers, or null when nothing was answered yet */
    val acc: Double? get() = if (ok + bad > 0) ok.toDouble() / (ok + bad) else null
    val mastery: Double get() = if (n > 0) box.toDouble() / (n * 6) else 0.0
}

/**
 * The logic of study mode that does not need the screen: spaced repetition in Leitner boxes, what a session contains,
 * checking a typed answer by its key words, and the numbers shown on the deck. A port of the web app's study_core.js; the
 * two are compared value by value in StudyCoreTest. Pure Kotlin.
 */
object StudyCore {
    const val DAY = 86_400_000L
    val BOX_DAYS = intArrayOf(0, 1, 3, 7, 16, 35, 80)

    /** lower case without accents, the Turkish dotted and dotless i both as "i" */
    fun fold(s: String): String = Normalizer.normalize(s.replace("İ", "i").lowercase(java.util.Locale.ROOT).replace("ı", "i"), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "")
    fun norm(s: String): String = fold(s).replace(Regex("[^a-z0-9]+"), " ").trim()

    /** [g] 0 again, 1 hard, 2 good, 3 easy (answers to questions use 0 and 2) */
    fun grade(it: StudyItem, g: Int, now: Long): StudyItem {
        val b = it.box; it.n += 1; it.last = now; if (g >= 2) it.ok += 1 else if (g == 0) it.bad += 1
        it.box = when (g) { 0 -> 0; 1 -> max(1, min(b, 2)); else -> min(6, b + if (g == 3) 2 else 1) }
        it.due = if (it.box == 0) now else now + BOX_DAYS[it.box] * DAY
        return it
    }
    fun usable(it: StudyItem) = it.t == "c" || it.t == "s" || (it.a >= 0 && (it.o.size >= 3 || (it.kind == "tf" && it.o.size == 2)))
    fun counts(items: List<StudyItem>, now: Long): StudyCounts { val u = items.filter(::usable)
        return StudyCounts(u.size, u.count { it.t == "q" }, u.count { it.t == "c" }, u.count { it.t == "s" }, u.count { it.n > 0 && it.due <= now }, u.count { it.n == 0 }, u.count { it.box >= 4 }) }
    /** topics, the weakest first; untouched topics last */
    fun topicStats(items: List<StudyItem>): List<TopicStat> {
        val m = LinkedHashMap<String, IntArray>()                           // n, seen, ok, bad, box
        for (it in items) { val r = m.getOrPut(it.topic) { IntArray(5) }; r[0]++; if (it.n > 0) { r[1]++; r[2] += it.ok; r[3] += it.bad }; r[4] += it.box }
        return m.map { (k, r) -> TopicStat(k, r[0], r[1], r[2], r[3], r[4]) }.sortedBy { it.acc ?: 2.0 }
    }
    private fun <T> shuffle(a: List<T>, random: () -> Double): List<T> { val l = a.toMutableList(); for (i in l.size - 1 downTo 1) { val k = floor(random() * (i + 1)).toInt(); val x = l[i]; l[i] = l[k]; l[k] = x }; return l }
    /**
     * What a session contains. Study: mostly what is due, then new items, then what is known to be weak, then whatever comes
     * due soonest - shuffled. Exam: questions only, shuffled. [random] gives numbers in [0, 1).
     */
    fun buildSession(items: List<StudyItem>, mode: String, n: Int, topic: String?, only: String?, now: Long, random: () -> Double): List<StudyItem> {
        var pool = items.filter(::usable); if (!topic.isNullOrEmpty()) pool = pool.filter { it.topic == topic }; if (!only.isNullOrEmpty()) pool = pool.filter { it.t == only }
        if (mode == "exam") return shuffle(pool.filter { it.t == "q" }, random).take(n)
        val due = pool.filter { it.n > 0 && it.due <= now }.sortedBy { it.due }; val fresh = shuffle(pool.filter { it.n == 0 }, random)
        val weak = pool.filter { it.n > 0 && it.due > now && it.bad > it.ok }; val out = ArrayList<StudyItem>()
        fun take(arr: List<StudyItem>, k: Int) { for (x in arr) { if (out.size >= k) break; if (out.none { it === x }) out.add(x) } }
        take(due, ceil(n * 0.7).toInt()); take(fresh, max(out.size, ceil(n * 0.7).toInt()) + if (due.isNotEmpty()) 0 else n); take(weak, n)
        take(pool.filter { x -> out.none { it === x } }.sortedBy { it.due }, n)
        return shuffle(out.take(n), random)
    }
    /** how much of the expected answer a typed answer contains, 0..1: each key phrase counts when most of its words (by their stems) are there */
    fun checkShort(user: String, it: StudyItem): Double {
        val u = " " + norm(user) + " "; val ks = (if (it.k.isNotEmpty()) it.k else listOf(it.e)).map(::norm).filter { it.isNotEmpty() }; if (ks.isEmpty() || u.isBlank()) return 0.0
        var hit = 0
        for (k in ks) { val w = k.split(' ').filter { it.isNotEmpty() }; val ok = w.count { x -> u.contains(" " + x.take(max(4, x.length - 3))) }.toDouble() / w.size; if (ok >= 0.6) hit++ }
        return hit.toDouble() / ks.size
    }
}

/**
 * One run through a set of items, as the web app plays it: an answer is graded at once; outside an exam a wrong answer
 * comes back once at the end of the run; the result counts each item's first answer only.
 */
class StudySession(val mode: String, items: List<StudyItem>, private val clock: () -> Long) {
    class Answer(val id: String, val ok: Boolean, val pick: Int, val card: Boolean)
    class Result(val asked: Int, val right: Int, val seconds: Int, val wrong: List<Pair<StudyItem, Int>>)
    private val queue = ArrayList(items); private val answers = ArrayList<Answer>(); private val retried = HashSet<String>(); private val t0 = clock()
    var index = 0; private set
    /** the option picked for the current question, or null */
    var picked: Int? = null; private set
    /** the answer / explanation is on show */
    var shown = false; private set
    var typed = ""; private set
    var score = 0.0; private set
    val exam get() = mode == "exam"
    val size get() = queue.size
    val current: StudyItem? get() = queue.getOrNull(index)
    val finished get() = index >= queue.size
    /** every item whose state changed, for handing back to the deck's owner */
    val touched = LinkedHashMap<String, StudyItem>()

    /** answers a question with option [k]; returns whether it was right (null when it was already answered) */
    fun pick(k: Int): Boolean? {
        val it = current ?: return null; if (picked != null || it.t != "q") return null; picked = k; val ok = k == it.a
        answers.add(Answer(it.id, ok, k, false)); StudyCore.grade(it, if (ok) 2 else 0, clock()); touched[it.id] = it
        if (!exam) { shown = true; if (!ok && retried.add(it.id)) queue.add(it) }
        return ok
    }
    /** turns a flashcard over */
    fun reveal() { if (current != null) shown = true }
    /** checks a typed short answer by key words; the reader then rates how it went */
    fun check(text: String) { val it = current ?: return; typed = text.trim(); score = StudyCore.checkShort(text, it); shown = true }
    /** the reader's own verdict on a card or short answer: 0 again, 1 hard, 2 good, 3 easy; moves on */
    fun rate(g: Int) { val it = current ?: return; StudyCore.grade(it, g, clock()); touched[it.id] = it; answers.add(Answer(it.id, g >= 2, g, true)); if (g == 0 && retried.add(it.id)) queue.add(it); next() }
    fun next() { index++; picked = null; shown = false; typed = ""; score = 0.0 }
    fun result(): Result {
        val first = LinkedHashMap<String, Answer>(); for (r in answers) first.putIfAbsent(r.id, r); val byId = queue.associateBy { it.id }
        return Result(first.size, first.values.count { it.ok }, ((clock() - t0) / 1000).toInt(), first.values.filter { !it.ok && !it.card }.mapNotNull { r -> byId[r.id]?.let { it to r.pick } })
    }
}
