package com.ahmetefe.lumen.lightbook

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs

/** the little book's timeline: lengths, a real hinge (no going back, no bounce), sheets that land, a clean hand-over */
class LightBookSceneTest {
    private fun run(s: LightBookScene, step: Float = 1f / 120f): List<LightBookScene.Frame> { val out = ArrayList<LightBookScene.Frame>(); var t = 0f; while (t <= s.end + 1e-4f) { out.add(s.at(t, LightBookScene.Frame())); t += step }; return out }

    @Test fun the_intro_lasts_two_to_three_seconds_and_the_reward_one_and_a_half_to_two_and_a_half() {
        for (first in listOf(false, true)) {
            val i = LightBookScene(LightBookScene.Mode.INTRO, first, false); assertTrue("intro ${i.end}", i.end in 2f..3f)
            val r = LightBookScene(LightBookScene.Mode.REWARD, first, false); assertTrue("reward ${r.end}", r.end in 1.5f..2.5f)
        }
    }
    @Test fun the_cover_opens_like_a_hinge_and_the_sheets_land() {
        val s = LightBookScene(LightBookScene.Mode.INTRO, false, false); val fr = run(s)
        for (k in 1 until fr.size) assertTrue("never closes again", fr[k].open >= fr[k - 1].open - 1e-6f)
        val last = fr.last(); assertTrue("open nearly flat", last.open > PI * 0.97 && last.open < PI)
        for (i in 0 until s.sheets) { assertTrue("sheet $i lands", last.sheetBase[i] > PI * 0.94); assertEquals("and lies flat", 0f, last.sheetBend[i], 1e-3f) }
        assertEquals("closed at the start", 0f, fr.first().open, 1e-6f)
        val mid = s.at(0.8f, LightBookScene.Frame()); assertTrue("sheets trail the cover", mid.sheetBase[s.sheets - 1] < mid.open)
    }
    @Test fun light_rises_after_the_opening_and_the_overlay_hands_over_without_a_flash() {
        val s = LightBookScene(LightBookScene.Mode.INTRO, false, false); val fr = run(s)
        assertEquals(0f, s.at(0.5f, LightBookScene.Frame()).light, 1e-6f)
        assertTrue(s.at(2.0f, LightBookScene.Frame()).light > 0.9f)
        assertTrue("the light never jumps (max step per 1/120 s)", fr.zipWithNext().all { (a, b) -> abs(b.light - a.light) < 0.06f && abs(b.widen - a.widen) < 0.06f })
        assertTrue("fully opaque until the hand-over", fr.filter { it.time < s.end - 0.46f }.all { it.alpha > 0.999f })
        assertEquals("gone at the end", 0f, fr.last().alpha, 1e-3f)
    }
    @Test fun waiting_for_the_app_holds_the_light_and_breathes() {
        val s = LightBookScene(LightBookScene.Mode.INTRO, false, false)
        val a = s.at(s.handover, LightBookScene.Frame(), s.handover + 0.3f); val b = s.at(s.handover, LightBookScene.Frame(), s.handover + 0.9f)
        assertTrue("still fully there", a.alpha > 0.999f && b.alpha > 0.999f); assertTrue("breathing", abs(a.light - b.light) > 0.01f)
    }
    @Test fun the_reward_words_come_with_the_light_and_leave_before_the_end() {
        val s = LightBookScene(LightBookScene.Mode.REWARD, false, false)
        assertEquals(0f, s.at(s.textAt - 0.05f, LightBookScene.Frame()).textIn, 1e-6f)
        assertTrue(s.at(s.textAt + 0.5f, LightBookScene.Frame()).textIn > 0.95f)
        assertEquals(0f, s.at(s.end, LightBookScene.Frame()).textIn, 1e-3f)
        assertTrue(s.coverSound < s.pageSound && s.pageSound < s.chimeSound && s.chimeSound <= s.textAt)
    }
    @Test fun a_loose_sheet_keeps_its_length_however_it_bends() {
        val s = LightBookScene(LightBookScene.Mode.INTRO, false, false)
        for (bend in listOf(0f, -0.4f, -0.9f)) { var len = 0.0; var p = s.sheetPoint(1.1f, bend, 0f)
            for (k in 1..200) { val q = s.sheetPoint(1.1f, bend, k / 200f); len += Math.hypot((q.first - p.first).toDouble(), (q.second - p.second).toDouble()); p = q }
            assertEquals("bend $bend", (s.w - 0.02f).toDouble(), len, 1e-3) }
    }

    @Test fun stars_only_while_the_book_opens_and_the_light_rises() {
        val sc = LightBookScene(LightBookScene.Mode.INTRO, false, false); val f = LightBookScene.Frame()
        var t = 0f; while (t <= 0.40f) { sc.at(t, f); assertEquals("no star while the book is shut (it opens at 0.40 s) (t=$t)", 0f, f.stars, 0f); t += 1f / 60f }
        sc.at(0.9f, f); val early = f.stars; sc.at(1.7f, f); val full = f.stars
        assertTrue("the first few as it opens ($early)", early > 0.03f && early < 0.5f)
        assertTrue("most of them with the light ($full)", full > 0.9f)
        sc.at(sc.end - 0.05f, f); assertTrue("gone into the light before the hand-over (${f.stars})", f.stars < 0.05f)
        assertTrue("still under 3 s", sc.end <= 3.0f)
        assertEquals(0f, LightBookScene(LightBookScene.Mode.REWARD, false, false).at(1.2f, LightBookScene.Frame()).stars, 0f)
    }

    /** 1.8: people saw the book stop for a moment as it opened and then rush into the light. Over the hand-over from opening to
     *  light, the amount of motion between two frames must never pick up again after it has eased off, and never come close to
     *  standing still. (The old timeline fails this at 1.37 s: motion fell to a quarter, then jumped 3x with the light.) */
    @Test fun no_stop_and_go_between_the_opening_and_the_light() {
        for (first in listOf(false, true)) {
            val s = LightBookScene(LightBookScene.Mode.INTRO, first, false); val a = LightBookScene.Frame(); val b = LightBookScene.Frame()
            var prev = -1f; var t = 0.9f; val dt = 1f / 60f
            while (t < 1.95f) {
                s.at(t, a); s.at(t + dt, b)
                var m = abs(b.open - a.open) + 3f * abs(b.light - a.light) + 20f * abs(b.scale - a.scale)
                for (i in 0 until s.sheets) m += abs(b.sheetBase[i] - a.sheetBase[i])
                assertTrue("moving at t=$t ($m)", m > 0.01f)
                if (prev >= 0f) assertTrue("no new push after easing off at t=$t ($prev -> $m)", m <= prev * 1.05f + 1e-4f)
                prev = m; t += dt
            }
        }
    }
    @Test fun the_scale_is_set_again_every_frame() {
        val s = LightBookScene(LightBookScene.Mode.REWARD, false, false); val f = LightBookScene.Frame()
        val once = s.at(s.end - 0.1f, LightBookScene.Frame()).scale; s.at(s.end - 0.1f, f); s.at(s.end - 0.1f, f)
        assertEquals("a reused frame does not shrink further", once, f.scale, 1e-6f)
    }
}
