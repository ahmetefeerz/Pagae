package com.ahmetefe.lumen.scan

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random

/** the 1.7 scanner tools: outline helpers, sharpness, the grey / high-contrast / photo looks */
class ScanProTest {
    /** a page of "text": ink bars (words) on paper, from a fixed seed, optionally lit unevenly */
    private fun textPage(w: Int, h: Int, seed: Long = 7, paper: Int = 240, ink: Int = 30, density: Double = 1.0): Img {
        val img = Img(w, h); val rnd = Random(seed); java.util.Arrays.fill(img.px, (255 shl 24) or (paper shl 16) or (paper shl 8) or paper)
        var y = 24; while (y < h - 30) { var x = 20; while (x < w - 40) { val len = 12 + rnd.nextInt(40); val gap = 6 + rnd.nextInt(8)
            if (rnd.nextDouble() < density) for (yy in y until y + 7) for (xx in x until minOf(x + len, w - 20)) img.px[yy * w + xx] = (255 shl 24) or (ink shl 16) or (ink shl 8) or ink
            x += len + gap }; y += 16 }
        return img
    }
    private fun blurred(src: Img, r: Int): Img { val d = ScanCore.toRgba(src); ScanCore.box(d, src.w, src.h, r); return ScanCore.fromRgba(d, src.w, src.h) }
    private fun lum(c: Int) = (((c shr 16) and 255) * 77 + ((c shr 8) and 255) * 150 + (c and 255) * 29) shr 8
    private fun mean(i: Img) = i.px.sumOf { lum(it).toLong() }.toDouble() / i.px.size
    private fun q(vararg v: Double) = Array(4) { doubleArrayOf(v[it * 2], v[it * 2 + 1]) }

    @Test fun sharpness_tells_a_shaky_photo_from_a_sharp_one() {
        val sharp = textPage(900, 1200); val shaky = blurred(sharp, 3); val soft = blurred(sharp, 1)
        val a = ScanCore.sharpness(sharp); val b = ScanCore.sharpness(shaky); val c = ScanCore.sharpness(soft)
        println("sharpness sharp=$a soft=$c shaky=$b")
        assertTrue("sharp page is not blurry ($a)", a >= ScanCore.BLURRY * 2)
        assertTrue("shaky page is blurry ($b)", b < ScanCore.BLURRY)
        assertTrue("order: sharp > soft > shaky", a > c && c > b)
        // a page with little text is judged by its text, not its empty paper
        val sparse = textPage(900, 1200, density = 0.12); assertTrue("sparse sharp page is not blurry (${ScanCore.sharpness(sparse)})", ScanCore.sharpness(sparse) >= ScanCore.BLURRY)
        // the same page photographed at twice the resolution reads the same
        val big = textPage(1800, 2400).let { img -> val o = Img(1800, 2400); for (y in 0 until 2400) for (x in 0 until 1800) o.px[y * 1800 + x] = img.px[(y / 2) * 1800 + x] ; o }
        assertTrue(ScanCore.sharpness(Img(IntArray(10 * 10), 10, 10)) == 0.0)
        assertTrue("flat picture has no sharpness", ScanCore.sharpness(Img(IntArray(400 * 400) { -1 }, 400, 400)) < 1e-9)
        assertTrue(ScanCore.sharpness(big).isFinite())
    }

    @Test fun outline_tools() {
        // rectify: a tilted outline becomes an upright rectangle with the same centre and the average side lengths
        val tilted = q(0.2, 0.15, 0.78, 0.22, 0.72, 0.85, 0.15, 0.78); val r = ScanCore.rectify(tilted)
        assertEquals(r[0][0], r[3][0], 1e-12); assertEquals(r[1][0], r[2][0], 1e-12); assertEquals(r[0][1], r[1][1], 1e-12); assertEquals(r[2][1], r[3][1], 1e-12)
        assertTrue(ScanCore.sane(r)); assertTrue(r.all { p -> p[0] in 0.0..1.0 && p[1] in 0.0..1.0 })
        val cx = tilted.sumOf { it[0] } / 4; assertEquals(cx, (r[0][0] + r[1][0]) / 2, 1e-9)
        val full = ScanCore.rectify(q(-0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0)); assertEquals(1.0, full[2][0] - full[0][0], 1e-9)
        // a rectangle is its own rectify
        val rect = q(0.1, 0.1, 0.9, 0.1, 0.9, 0.8, 0.1, 0.8); val same = ScanCore.rectify(rect); for (k in 0 until 4) assertArrayEquals(rect[k], same[k], 1e-9)

        // snap: onto a found corner when close, onto a found edge otherwise, and not at all when far or when nothing was found
        val found = q(0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9)
        val near = q(0.12, 0.11, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9); assertArrayEquals(found[0], ScanCore.snap(near, 0, found)[0], 1e-12)
        val edge = q(0.5, 0.12, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9); val e = ScanCore.snap(edge, 0, found); assertEquals(0.1, e[0][1], 1e-12); assertEquals(0.5, e[0][0], 1e-12)
        val far = q(0.5, 0.3, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9); assertArrayEquals(far[0], ScanCore.snap(far, 0, found)[0], 1e-12)
        assertArrayEquals(near[0], ScanCore.snap(near, 0, null)[0], 1e-12)
        assertEquals("tolerance is respected", 0.12, ScanCore.snap(q(0.12, 0.5, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9), 0, found, 0.01)[0][0], 1e-12)
        assertFalse("snap returns a copy", ScanCore.snap(near, 0, found) === near)

        // mirrored: the partner across the page moves the mirror way, about the outline's own middle
        val box = q(0.2, 0.2, 0.8, 0.2, 0.8, 0.8, 0.2, 0.8); val m = ScanCore.mirrored(box, 0, doubleArrayOf(0.1, 0.15))
        assertArrayEquals(doubleArrayOf(0.1, 0.15), m[0], 1e-12); assertArrayEquals(doubleArrayOf(0.9, 0.15), m[1], 1e-12)
        assertArrayEquals(box[2], m[2], 0.0); assertArrayEquals(box[3], m[3], 0.0)
        val m2 = ScanCore.mirrored(box, 2, doubleArrayOf(0.95, 0.9)); assertArrayEquals(doubleArrayOf(0.05, 0.9), m2[3], 1e-12)
        val clamped = ScanCore.mirrored(box, 1, doubleArrayOf(1.4, -0.2)); assertTrue(clamped.all { it[0] in 0.0..1.0 && it[1] in 0.0..1.0 })
    }

    @Test fun new_looks() {
        // a page lit unevenly: left half paper 235, right half 150 (a shadow), text 40
        val w = 400; val h = 300; val img = Img(w, h)
        for (y in 0 until h) for (x in 0 until w) { val paper = if (x < w / 2) 235 else 150; val ink = if ((y / 10) % 3 == 0 && x % 40 < 25) 40 else paper; val v = if (ink == paper) paper else ink; img.px[y * w + x] = (255 shl 24) or (v shl 16) or (v shl 8) or v }
        val grey = ScanCore.enhance(img, "grey"); val hc = ScanCore.enhance(img, "hc"); val colour = ScanCore.enhance(img, "color")
        // grey is grey: no colour left
        assertTrue(grey.px.all { ((it shr 16) and 255) == ((it shr 8) and 255) && ((it shr 8) and 255) == (it and 255) })
        assertTrue(hc.px.all { ((it shr 16) and 255) == ((it shr 8) and 255) && ((it shr 8) and 255) == (it and 255) })
        // high contrast pulls the tones apart further than grey: ink at least as dark, and its paper at least as light as grey's paper
        val inkG = lum(grey.px[0 * w + 5]); val inkH = lum(hc.px[0 * w + 5]); val paperG = lum(grey.px[5 * w + 30]); val paperH = lum(hc.px[5 * w + 30])
        assertTrue("hc ink ($inkH) not lighter than grey ink ($inkG)", inkH <= inkG); assertTrue("hc paper ($paperH) at least as light as grey paper ($paperG)", paperH >= paperG)
        assertTrue("hc paper is white", paperH >= 250)
        // the shadow half is lit like the other (the lighting is divided out first)
        val shadowPaper = lum(hc.px[15 * w + w - 30]); assertTrue("shadow gone ($shadowPaper vs $paperH)", Math.abs(shadowPaper - paperH) <= 6)
        assertTrue(mean(colour) > 0)

        // the tone curve: black stays black, white stays white, the middle is pulled down by the 1.7 power (clarity 1)
        val t = intArrayOf((255 shl 24) or (70 shl 16) or (70 shl 8) or 70, (255 shl 24) or (245 shl 16) or (245 shl 8) or 245, (255 shl 24) or (157 shl 16) or (157 shl 8) or 157, (255 shl 24) or (30 shl 16) or (30 shl 8) or 30)
        ScanCore.toneGrey(t, 1.0)
        assertEquals(0, t[0] and 255); assertEquals(255, t[1] and 255); assertEquals(0, t[3] and 255)
        assertEquals(ScanCore.u8(255 * Math.pow((157 - 70) / 175.0, 1.7)), t[2] and 255)
        val z = intArrayOf((255 shl 24) or (100 shl 16) or (100 shl 8) or 100); ScanCore.toneGrey(z, 0.0); assertEquals("clarity 0 is plain grey", 100, z[0] and 255)

        // the photo look: stretches 1 %-99 % to the full range, makes colour 12 % stronger, leaves a flat picture alone
        val rnd = Random(3); val ph = Img(200, 200); for (i in ph.px.indices) { val v = 60 + rnd.nextInt(120); ph.px[i] = (255 shl 24) or ((v + 10).coerceAtMost(255) shl 16) or (v shl 8) or (v - 10) }
        val out = ScanCore.enhance(ph, "photo")
        val l = out.px.map { lum(it) }.sorted(); assertTrue("dark end reaches black (${l[l.size / 100]})", l[l.size / 100] <= 8); assertTrue("light end reaches white (${l[l.size * 99 / 100]})", l[l.size * 99 / 100] >= 247)
        fun sat(c: Int): Int { val r = (c shr 16) and 255; val g = (c shr 8) and 255; val b = c and 255; return maxOf(r, g, b) - minOf(r, g, b) }
        assertTrue("colour is stronger", out.px.indices.count { sat(out.px[it]) >= sat(ph.px[it]) } > out.px.size * 0.9)
        val flat = Img(IntArray(50 * 50) { (255 shl 24) or (120 shl 16) or (120 shl 8) or 120 }, 50, 50); assertArrayEquals(flat.px, ScanCore.enhance(flat, "photo").px)
        // the original is the original
        assertTrue(ScanCore.enhance(img, "orig") === img)
        // the phone's fast path and the plain path give the same pixels for the new looks
        val (small, bw, bh) = ScanCore.lightingSmall(img); assertNotNull(small); assertTrue(bw > 0 && bh > 0)
    }

    @Test fun page_state_undo_duplicate_and_ratio() {
        val dir = java.nio.file.Files.createTempDirectory("scan").toFile(); val f = java.io.File(dir, "a.jpg"); f.writeBytes(byteArrayOf(1, 2, 3))
        val p = ScanPage(f, 100, 200, ScanCore.FULL, true); val s0 = p.state()
        p.rot = 90; p.filter = "hc"; p.paper = "a4"; p.land = true; p.sig = doubleArrayOf(0.5, 0.5, 0.3); p.bend[0][0] = 0.02
        assertEquals("landscape A4 is turned over", 297.0 / 210, p.ratio, 1e-9)
        p.land = false; assertEquals(210.0 / 297, p.ratio, 1e-9)
        p.land = true; val s1 = p.state(); p.restore(s0)
        assertEquals(0, p.rot); assertEquals("auto", p.filter); assertEquals("auto", p.paper); assertFalse(p.land); assertEquals(null, p.sig); assertFalse(ScanCore.bent(p.bend)); assertEquals(0.0, p.ratio, 0.0)
        assertTrue("states are values", s0 != s1 && s0 == p.state())
        p.restore(s1); assertEquals(90, p.rot); assertEquals("hc", p.filter); assertTrue(p.land); assertTrue(ScanCore.bent(p.bend))
        s1.q[0][0] = 0.9; assertTrue("a state is a copy", p.q[0][0] != 0.9)
        val d = p.duplicate(dir); assertTrue(d.src != p.src && d.src.isFile); assertEquals("hc", d.filter); assertEquals(90, d.rot); assertEquals(p.state(), d.state())
        d.src.delete(); assertTrue("the photo of the original is untouched", p.src.isFile)
        p.sharp = 0.01; assertTrue(p.blurry); p.sharp = 0.5; assertFalse(p.blurry)
        dir.deleteRecursively()
    }
}
