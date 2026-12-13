package com.ahmetefe.lumen.book

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cover's title fitting and leather choice, and the light that follows the phone. */
class CoverTest {
    /** every character half as wide as the type is tall */
    private val measure = { s: String, size: Float -> s.length * size * 0.5f }
    private fun fit(text: String, w: Float = 600f, h: Float = 500f) = CoverArt.fitText(text, 76, 30, 1.24f, w, h, measure)

    @Test fun a_short_title_keeps_the_largest_type_on_one_line() { val f = fit("Kuantum"); assertEquals(76f, f.size); assertEquals(listOf("Kuantum"), f.lines) }
    @Test fun a_longer_title_wraps_at_spaces_before_it_shrinks() {
        val f = fit("Kuantum Fiziğine Giriş ve Temel Kavramlar"); assertEquals(76f, f.size); assertTrue(f.lines.size in 2..5)
        assertEquals("Kuantum Fiziğine Giriş ve Temel Kavramlar", f.lines.joinToString(" ")); for (l in f.lines) assertTrue(measure(l, f.size) <= 600f)
        assertTrue(f.lines.size * f.lineH <= 500f)
    }
    @Test fun a_very_long_title_gets_smaller_type_and_still_fits() {
        val t = (1..40).joinToString(" ") { "kelime$it" }; val f = fit(t); assertTrue(f.size < 76f && f.size >= 30f); assertTrue(f.lines.size * f.lineH <= 500f); for (l in f.lines) assertTrue(measure(l, f.size) <= 600f)
        assertEquals(t, f.lines.joinToString(" "))
    }
    @Test fun a_word_wider_than_the_box_is_broken_with_a_hyphen_only_as_a_last_resort() {
        val f = fit("Elektroensefalografikarakterizasyonyöntemleri", w = 300f); assertTrue(f.lines.size > 1); assertTrue(f.lines.first().endsWith("-")); for (l in f.lines) assertTrue(measure(l, f.size) <= 300f)
        assertEquals("Elektroensefalografikarakterizasyonyöntemleri", f.lines.joinToString("") { it.removeSuffix("-") })
    }
    @Test fun what_cannot_fit_ends_in_an_ellipsis() { val f = fit((1..400).joinToString(" ") { "söz" }, w = 200f, h = 120f); assertEquals(30f, f.size); assertTrue(f.lines.last().endsWith("…")); assertTrue(f.lines.size * f.lineH <= 120f) }
    @Test fun scripts_without_spaces_break_between_characters() { val f = fit("量子物理学入门与基本概念和实例解析教程第一卷", w = 200f); assertTrue(f.lines.size > 1); assertEquals("量子物理学入门与基本概念和实例解析教程第一卷", f.lines.joinToString("")); assertFalse(f.lines.any { it.endsWith("-") }) }
    @Test fun every_line_of_a_long_title_fits_the_box_in_any_script() {
        for (t in listOf("Donaudampfschifffahrtsgesellschaftskapitänsmütze und andere Geschichten", "Çağdaş Türkiye'nin Sosyoekonomik Dönüşümü Üzerine Kapsamlı Bir İnceleme: 1923'ten Günümüze",
                "مقدمة في الفيزياء الكمومية والميكانيكا الإحصائية للطلاب الجامعيين", "Введение в теорию вероятностей и её приложения, том первый", "A")) {
            val f = fit(t, w = 300f, h = 260f)
            assertTrue(t, f.lines.isNotEmpty()); assertTrue(t, f.lines.all { measure(it, f.size) <= 300.5f }); assertTrue(t, f.lines.size * f.lineH <= 260.5f)
        }
    }
    @Test fun an_empty_title_draws_nothing_and_does_not_fail() { assertTrue(fit("").lines.isEmpty()); assertTrue(fit("   ").lines.isEmpty()) }
    @Test fun a_book_always_wears_the_same_leather() {
        assertEquals(CoverArt.palette("book-42"), CoverArt.palette("book-42")); assertEquals(0x811c9dc5.toInt(), CoverArt.hash(""))
        assertEquals("the same hash as the web reader's (FNV-1a)", 0xe40c292c.toInt(), CoverArt.hash("a")); assertTrue((1..40).map { CoverArt.palette("id$it") }.toSet().size >= 4)
    }
    @Test fun the_light_ignores_small_shakes_and_eases_to_a_real_lean() {
        val t = Tilt(); assertFalse(t.have); assertTrue(t.aim(13.0, 55.0, false)); assertTrue(t.have); assertEquals(0.5, t.tx, 1e-9); assertEquals(0.5, t.ty, 1e-9)
        assertFalse("a tremble is ignored", t.aim(13.2, 55.2, false)); assertEquals(0.5, t.tx, 1e-9)
        var n = 0; while (t.step(1.0 / 60) && n++ < 2000) { /* ease */ }; assertTrue(n in 20..400); assertEquals(0.5, t.x, 0.01); assertEquals(0.5, t.y, 0.01); assertFalse(t.step(1.0 / 60))
        assertTrue(t.aim(-90.0, -90.0, false)); assertEquals(-1.0, t.tx, 1e-9); assertEquals(-1.0, t.ty, 1e-9)
        val l = Tilt(); l.aim(10.0, 20.0, true); assertEquals(20.0 / 26, l.tx, 1e-9); assertEquals(-10.0 / 30, l.ty, 1e-9); assertNotEquals(0.0, l.tx, 1e-9)
    }
    @Test fun the_battery_saver_preset_draws_no_reflection_and_no_moving_light() {
        val low = BookLook.parse("""{"quality":"low"}"""); assertFalse(low.reflectOn); assertFalse(low.tiltOn); assertTrue(low.cover)
        val off = BookLook.parse("""{"quality":"high","id":"b7","cover":{"on":false,"reflect":false,"tilt":true,"reflectK":9,"material":"gloss"}}"""); assertFalse(off.cover); assertFalse(off.reflectOn); assertTrue(off.tiltOn); assertEquals(2.0, off.reflectK, 1e-9); assertEquals(110.0, off.materialValues[4], 1e-9); assertEquals("b7", off.id)
        assertEquals("leather", BookLook.parse("""{"cover":{"material":"plastic"}}""").material)
        // light shafts: half strength unless the reader says otherwise, off with the switch, the moving light or the battery saver
        assertEquals(0.5 * 0.15, BookLook.parse("""{"quality":"high"}""").shaftStrength, 1e-9); assertEquals(1.5 * 0.18, BookLook.parse("""{"quality":"ultra","cover":{"shaftK":7}}""").shaftStrength, 1e-9)
        assertEquals(0.0, BookLook.parse("""{"cover":{"shafts":false}}""").shaftStrength, 1e-9); assertEquals(0.0, BookLook.parse("""{"cover":{"tilt":false}}""").shaftStrength, 1e-9); assertEquals(0.0, low.shaftStrength, 1e-9)
    }
}
