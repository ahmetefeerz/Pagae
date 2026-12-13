package com.ahmetefe.lumen.lightbook

import android.opengl.GLES30 as G
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.min

/**
 * Draws [LightBookScene] with OpenGL ES 3.0: the book's meshes lit by a soft key light and by the light inside it, a soft
 * shadow under it, and a volumetric beam rising from the gutter (ray-marched through drifting haze at half resolution,
 * blurred, laid over the picture with a screen blend so it never clips to white). The pages are blank: paper texture only.
 * Every resource is made in [init] and freed in [release], on the GL thread.
 */
class LightBookRenderer(private val scene: LightBookScene, private val dark: Boolean, private val cover: Cover = Cover.NIGHT) {
    /**
     * The cover's cloth and the small "PAGAE" imprint on it, one per app theme family. [cloth] is the albedo (linear),
     * [sheen] the colour of the grazing light on the cloth, [ink] the imprint's colour and [foil] how metallic it is (1 a
     * champagne foil that catches the light, 0 a matte blind print pressed into the cloth). A new theme adds one here and
     * films its opening (tools/make_intro_film.sh).
     */
    class Cover(val cloth: FloatArray, val sheen: FloatArray, val ink: FloatArray, val foil: Float) {
        companion object {
            /** dark themes: Pagae's own night-navy cover (the reader's book cover) with champagne foil */
            val NIGHT = Cover(floatArrayOf(0.030f, 0.040f, 0.088f), floatArrayOf(0.30f, 0.34f, 0.48f), floatArrayOf(0.92f, 0.76f, 0.48f), 1f)
            /** light themes: ivory stone cloth with a warm, matte pressed imprint */
            val IVORY = Cover(floatArrayOf(0.66f, 0.59f, 0.46f), floatArrayOf(0.36f, 0.34f, 0.31f), floatArrayOf(0.09f, 0.065f, 0.04f), 0f)
        }
    }
    private var sigTex = 0
    /** stars behind the book (opening only): offsets from the light's birth point, size, reveal threshold; phase, twinkle, warmth, depth */
    private val starA = FloatArray(STARS * 4); private val starB = FloatArray(STARS * 4)
    private var W = 1; private var H = 1
    private var bgP = 0; private var bookP = 0; private var shP = 0; private var volP = 0; private var blurP = 0; private var compP = 0; private var mulP = 0
    private var quad = 0; private var meshVbo = 0; private var sheetVbo = 0; private var vao = 0; private var sheetVao = 0; private var quadVao = 0
    private val parts = ArrayList<Part>()
    private var sheetCount = 0
    private val fbo = IntArray(2); private val tex = IntArray(2); private var vw = 1; private var vh = 1
    private val proj = FloatArray(16); private val view = FloatArray(16); private val vp = FloatArray(16); private val ivp = FloatArray(16)
    private val model = FloatArray(16); private val tmp = FloatArray(16); private val half = FloatArray(16); private val inv = FloatArray(16); private val cam = FloatArray(3)
    private val f = LightBookScene.Frame()
    var lite = scene.lite
    /** for the film made ahead of time (the opening): the light at full resolution with more samples */
    var offline = false
    /** the reward filmed on the same dark stage as the opening (no see-through background) */
    var stage = false

    /** a static mesh range and which half of the book it belongs to */
    private class Part(val first: Int, val count: Int, val kind: Int)   // 0 stays, 1 turns over the hinge, 2 the spine

    fun init() {
        bgP = prog(VS_QUAD, FS_BG); bookP = prog(VS_BOOK, FS_BOOK); shP = prog(VS_QUAD, FS_SHADOW); volP = prog(VS_QUAD, FS_VOL)
        blurP = prog(VS_QUAD, FS_BLUR); compP = prog(VS_QUAD, FS_COMP); mulP = prog(VS_QUAD, FS_MUL)
        val q = floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)
        quadVao = genVao(); quad = buffer(q); G.glBindVertexArray(quadVao); G.glBindBuffer(G.GL_ARRAY_BUFFER, quad); G.glEnableVertexAttribArray(0); G.glVertexAttribPointer(0, 2, G.GL_FLOAT, false, 8, 0)
        buildBook(); buildSheets(); G.glBindVertexArray(0)
        sigTex = signature(); placeStars()
    }

    /** the imprint, drawn once into a small single-channel texture: thin, widely spaced capitals like a publisher's mark */
    private fun signature(): Int {
        val bw = 512; val bh = 96; val bmp = android.graphics.Bitmap.createBitmap(bw, bh, android.graphics.Bitmap.Config.ALPHA_8)
        val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            // foil reads by its shine even in hairline letters; a matte print on a pale cloth needs a little more weight to be read
            typeface = android.graphics.Typeface.create(if (cover.foil > 0.5f) "sans-serif-light" else "sans-serif", android.graphics.Typeface.NORMAL)
            letterSpacing = 0.42f; textAlign = android.graphics.Paint.Align.CENTER; textSize = 58f }
        // letter spacing also trails the last letter: shift by half of it so the word sits in the middle
        android.graphics.Canvas(bmp).drawText("PAGAE", bw / 2f + p.letterSpacing * p.textSize / 2f, bh / 2f - (p.descent() + p.ascent()) / 2f, p)
        val t = IntArray(1); G.glGenTextures(1, t, 0); G.glBindTexture(G.GL_TEXTURE_2D, t[0])
        G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_MIN_FILTER, G.GL_LINEAR_MIPMAP_LINEAR); G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_MAG_FILTER, G.GL_LINEAR)
        G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_WRAP_S, G.GL_CLAMP_TO_EDGE); G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_WRAP_T, G.GL_CLAMP_TO_EDGE)
        val buf = ByteBuffer.allocateDirect(bw * bh); bmp.copyPixelsToBuffer(buf); buf.position(0); bmp.recycle()
        G.glPixelStorei(G.GL_UNPACK_ALIGNMENT, 1); G.glTexImage2D(G.GL_TEXTURE_2D, 0, G.GL_R8, bw, bh, 0, G.GL_RED, G.GL_UNSIGNED_BYTE, buf); G.glGenerateMipmap(G.GL_TEXTURE_2D)
        return t[0]
    }

    /**
     * Where the stars are: a fixed, seeded layout (the same every time), most of them above the book where the light rises,
     * a few low at its sides, three inside the beam. Each one waits for the light to reach its distance: near ones first.
     */
    private fun placeStars() {
        val rnd = java.util.Random(0x9A6AE); var k = 0
        fun put(x: Float, y: Float, near: Boolean) {
            val depth = rnd.nextFloat()                                                     // 0 far .. 1 near
            val d = kotlin.math.sqrt(x * x + y * y)
            starA[k * 4] = x; starA[k * 4 + 1] = y
            starA[k * 4 + 2] = 0.75f + 0.95f * depth * depth                                // core size in output pixels
            starA[k * 4 + 3] = if (near) 0.06f + 0.06f * rnd.nextFloat() else min(0.78f, 0.14f + 0.85f * d + 0.12f * rnd.nextFloat())
            starB[k * 4] = rnd.nextFloat() * 6.283f
            starB[k * 4 + 1] = if (rnd.nextFloat() < 0.35f) 0.25f + 0.25f * rnd.nextFloat() else 0f   // about a third twinkle, the rest hold still
            starB[k * 4 + 2] = rnd.nextFloat()                                              // 0 warm white .. 1 champagne
            starB[k * 4 + 3] = depth; k++
        }
        put(-0.012f, 0.16f, true); put(0.018f, 0.27f, true); put(-0.006f, 0.38f, true)        // born in the beam
        while (k < STARS) {
            val y = -0.08f + 0.60f * rnd.nextFloat(); val x = (rnd.nextFloat() - 0.5f) * 0.46f
            if (kotlin.math.abs(x) < 0.05f) continue                                         // the beam's core stays clear
            var ok = true; for (j in 0 until k) { val dx = starA[j * 4] - x; val dy = starA[j * 4 + 1] - y; if (dx * dx + dy * dy < 0.0036f) { ok = false; break } }
            if (ok) put(x, y, false)
        }
    }

    fun resize(w: Int, h: Int) {
        W = max(1, w); H = max(1, h); val div = if (offline) 1 else if (lite) 4 else 2; vw = max(1, W / div); vh = max(1, H / div)
        if (fbo[0] != 0) { G.glDeleteFramebuffers(2, fbo, 0); G.glDeleteTextures(2, tex, 0) }
        G.glGenFramebuffers(2, fbo, 0); G.glGenTextures(2, tex, 0)
        for (i in 0..1) {
            G.glBindTexture(G.GL_TEXTURE_2D, tex[i]); G.glTexImage2D(G.GL_TEXTURE_2D, 0, G.GL_RGBA8, vw, vh, 0, G.GL_RGBA, G.GL_UNSIGNED_BYTE, null)
            G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_MIN_FILTER, G.GL_LINEAR); G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_MAG_FILTER, G.GL_LINEAR)
            G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_WRAP_S, G.GL_CLAMP_TO_EDGE); G.glTexParameteri(G.GL_TEXTURE_2D, G.GL_TEXTURE_WRAP_T, G.GL_CLAMP_TO_EDGE)
            G.glBindFramebuffer(G.GL_FRAMEBUFFER, fbo[i]); G.glFramebufferTexture2D(G.GL_FRAMEBUFFER, G.GL_COLOR_ATTACHMENT0, G.GL_TEXTURE_2D, tex[i], 0)
        }
        G.glBindFramebuffer(G.GL_FRAMEBUFFER, 0)
        // the camera: in front of the book and above it; the book a little below the middle so the light has room to rise
        // the open spread (2 page widths) fills a set share of the screen's width (less on a wide screen, where height rules)
        val aspect = W.toFloat() / H; val fovy = 22f; val tanH = Math.tan(Math.toRadians(fovy / 2.0)).toFloat()
        val share = if (scene.mode == LightBookScene.Mode.REWARD) 0.50f else 0.64f
        val halfW = (scene.w + scene.overhang) / share
        val dist = maxOf(halfW / (tanH * aspect), halfW * 0.62f / tanH)
        Matrix.perspectiveM(proj, 0, fovy, aspect, 0.5f, dist * 3f)
        val el = Math.toRadians(40.0); val ty = if (H > W) 0.62f else 0.45f   // aim above the book: it sits below the middle, the light rises into the space
        cam[0] = 0f; cam[1] = ty + (dist * Math.sin(el)).toFloat(); cam[2] = (dist * Math.cos(el)).toFloat()
        Matrix.setLookAtM(view, 0, cam[0], cam[1], cam[2], 0f, ty, 0f, 0f, 1f, 0f)
        Matrix.multiplyMM(vp, 0, proj, 0, view, 0); Matrix.invertM(ivp, 0, vp, 0)
    }

    /** one picture at scene time [t] (see [LightBookScene.at] for [breathe]) */
    fun draw(t: Float, breathe: Float) {
        scene.at(t, f, breathe)
        // the book's own place: centred as it opens, floating, turning in slightly as it arrives, growing to its size
        Matrix.setIdentityM(model, 0)
        Matrix.translateM(model, 0, 0f, f.lift, 0f); Matrix.rotateM(model, 0, Math.toDegrees(f.yaw.toDouble()).toFloat(), 0f, 1f, 0f)
        Matrix.scaleM(model, 0, f.scale, f.scale, f.scale); Matrix.translateM(model, 0, f.shift, 0f, 0f)
        Matrix.invertM(inv, 0, model, 0)

        // 1) the light beam, ray-marched at low resolution, then blurred both ways
        G.glDisable(G.GL_DEPTH_TEST); G.glDisable(G.GL_BLEND)
        G.glBindFramebuffer(G.GL_FRAMEBUFFER, fbo[0]); G.glViewport(0, 0, vw, vh); G.glClearColor(0f, 0f, 0f, 0f); G.glClear(G.GL_COLOR_BUFFER_BIT)
        if (f.light > 0.002f) {
            G.glUseProgram(volP); uM(volP, "uIVP", ivp); uM(volP, "uInv", inv); u3(volP, "uCam", cam[0], cam[1], cam[2])
            u1(volP, "uLight", f.light); u1(volP, "uRise", f.rise); u1(volP, "uTime", f.drift); u1(volP, "uSteps", if (offline) 40f else if (lite) 12f else 26f); u1(volP, "uOct", if (lite) 1f else 3f)
            u2(volP, "uRes", vw.toFloat(), vh.toFloat()); quadDraw()
            G.glUseProgram(blurP); for (pass in 0..1) {
                G.glBindFramebuffer(G.GL_FRAMEBUFFER, fbo[1 - pass]); G.glClear(G.GL_COLOR_BUFFER_BIT); G.glActiveTexture(G.GL_TEXTURE0); G.glBindTexture(G.GL_TEXTURE_2D, tex[pass])
                u1i(blurP, "uTex", 0); u2(blurP, "uDir", if (pass == 0) 1f / vw else 0f, if (pass == 0) 0f else 1f / vh); quadDraw()
            }
        }
        // 2) the picture: background, shadow, book
        G.glBindFramebuffer(G.GL_FRAMEBUFFER, 0); G.glViewport(0, 0, W, H)
        G.glClearColor(0f, 0f, 0f, 0f); G.glClear(G.GL_COLOR_BUFFER_BIT or G.GL_DEPTH_BUFFER_BIT)
        val gp = project(0f, 0.05f, 0f)
        G.glEnable(G.GL_BLEND); G.glBlendFunc(G.GL_ONE, G.GL_ONE_MINUS_SRC_ALPHA)
        G.glUseProgram(bgP); u1(bgP, "uMode", if (scene.mode == LightBookScene.Mode.INTRO || stage) 0f else 1f); u1(bgP, "uAppear", f.appear); u1(bgP, "uDark", if (dark) 1f else 0f)
        u2(bgP, "uRes", W.toFloat(), H.toFloat()); u2(bgP, "uGp", gp[0], gp[1]); u1(bgP, "uLight", min(1f, f.light))
        // stars: none while the book is shut; they come with the opening and the light, and go into the light's last bloom
        u1(bgP, "uStar", f.stars); u1(bgP, "uTime", f.time); u1(bgP, "uPx", H / 1560f)
        G.glUniform4fv(loc(bgP, "uSA"), STARS, starA, 0); G.glUniform4fv(loc(bgP, "uSB"), STARS, starB, 0)
        quadDraw()
        G.glUseProgram(shP); uM(shP, "uIVP", ivp); uM(shP, "uInv", inv); u3(shP, "uCam", cam[0], cam[1], cam[2]); u1(shP, "uA", f.appear * (1f - f.bookFade) * (if (scene.mode == LightBookScene.Mode.INTRO) 0.6f else 0.35f))
        u3(shP, "uBox", scene.w, -scene.block / 2f - scene.coverT - 0.30f - f.lift, scene.h / 2f); u1(shP, "uOpen", f.openAmt); quadDraw()
        G.glEnable(G.GL_DEPTH_TEST); G.glDepthFunc(G.GL_LEQUAL); G.glEnable(G.GL_BLEND); G.glBlendFunc(G.GL_ONE, G.GL_ONE_MINUS_SRC_ALPHA); G.glDisable(G.GL_CULL_FACE)
        G.glUseProgram(bookP); uM(bookP, "uVP", vp); u3(bookP, "uCam", cam[0], cam[1], cam[2]); u1(bookP, "uLight", f.light); u1(bookP, "uOpenAmt", f.openAmt)
        u1(bookP, "uFade", f.bookFade); u1(bookP, "uAppear", f.appear * (1f - f.bookGone)); u1(bookP, "uTime", f.time); u1(bookP, "uW", scene.w)
        val ga = worldOf(0f, 0.015f, -scene.h / 2f); val gb = worldOf(0f, 0.015f, scene.h / 2f); u3(bookP, "uGa", ga[0], ga[1], ga[2]); u3(bookP, "uGb", gb[0], gb[1], gb[2])
        u1(bookP, "uSheet", 0f)
        u3(bookP, "uCloth", cover.cloth[0], cover.cloth[1], cover.cloth[2]); u3(bookP, "uSheen", cover.sheen[0], cover.sheen[1], cover.sheen[2])
        u3(bookP, "uInk", cover.ink[0], cover.ink[1], cover.ink[2]); u1(bookP, "uFoil", cover.foil)
        G.glActiveTexture(G.GL_TEXTURE1); G.glBindTexture(G.GL_TEXTURE_2D, sigTex); u1i(bookP, "uSig", 1); G.glActiveTexture(G.GL_TEXTURE0)
        // first the depth of the whole book (no colour), then its colour on the nearest surfaces only: a book fading in or out
        // stays a solid object instead of showing its insides
        for (pass in 0..1) {
        if (pass == 0) { G.glColorMask(false, false, false, false); G.glDepthFunc(G.GL_LESS) } else { G.glColorMask(true, true, true, true); G.glDepthFunc(G.GL_EQUAL) }
        u1(bookP, "uSheet", 0f)
        G.glBindVertexArray(vao)
        for (p in parts) {
            when (p.kind) {
                1 -> { System.arraycopy(model, 0, half, 0, 16); Matrix.rotateM(half, 0, Math.toDegrees(f.open.toDouble()).toFloat(), 0f, 0f, 1f); uM(bookP, "uModel", half); u1(bookP, "uRot", f.open) }
                2 -> { if (f.openAmt > 0.98f) continue; System.arraycopy(model, 0, half, 0, 16); val k = 1f - f.openAmt; Matrix.scaleM(half, 0, k, k, 1f); uM(bookP, "uModel", half); u1(bookP, "uRot", 0f) }   // the rounded spine tucks under as the book opens
                else -> { uM(bookP, "uModel", model); u1(bookP, "uRot", 0f) }
            }
            G.glDrawArrays(G.GL_TRIANGLES, p.first, p.count)
        }
        // the loose sheets: two-sided, bent along constant-curvature arcs in the vertex shader
        G.glBindVertexArray(sheetVao); uM(bookP, "uModel", model); u1(bookP, "uRot", 0f); u1(bookP, "uSheet", 1f)
        for (i in 0 until scene.sheets) {
            if (f.sheetBase[i] > Math.PI.toFloat() * 0.95f && kotlin.math.abs(f.sheetBend[i]) < 0.02f) continue
            val side = f.sheetBase[i] / Math.PI.toFloat()
            val order = (scene.sheets - i) * (1f - side) + (i + 1) * side
            u3(bookP, "uSh", f.sheetBase[i], f.sheetBend[i], 0.003f * order); G.glDrawArrays(G.GL_TRIANGLES, 0, sheetCount)
        }
        }
        G.glDepthFunc(G.GL_LEQUAL)
        G.glBindVertexArray(0); G.glDisable(G.GL_DEPTH_TEST)
        // 3) the light over it all (screen blend: bright stays soft), then the hand-over glow
        G.glEnable(G.GL_BLEND); G.glBlendFuncSeparate(G.GL_ONE, G.GL_ONE_MINUS_SRC_COLOR, G.GL_ONE, G.GL_ONE_MINUS_SRC_ALPHA)
        G.glUseProgram(compP); G.glActiveTexture(G.GL_TEXTURE0); G.glBindTexture(G.GL_TEXTURE_2D, tex[0]); u1i(compP, "uTex", 0)
        u2(compP, "uRes", W.toFloat(), H.toFloat()); u2(compP, "uGp", gp[0], gp[1]); u1(compP, "uLight", f.light); u1(compP, "uWiden", f.widen); u1(compP, "uHas", if (f.light > 0.002f) 1f else 0f)
        u1(compP, "uMotes", if (scene.mode == LightBookScene.Mode.INTRO) 1f else 0f); u1(compP, "uTime", f.time); u1(compP, "uPx", H / 1560f); quadDraw()
        // 4) the overlay's own opacity (premultiplied): the app shows through as it ends
        if (f.alpha < 0.999f) { G.glBlendFuncSeparate(G.GL_ZERO, G.GL_SRC_ALPHA, G.GL_ZERO, G.GL_SRC_ALPHA); G.glUseProgram(mulP); u1(mulP, "uA", f.alpha); quadDraw() }
        G.glDisable(G.GL_BLEND)
    }
    val frame get() = f

    fun release() {
        val p = intArrayOf(bgP, bookP, shP, volP, blurP, compP, mulP); for (x in p) if (x != 0) G.glDeleteProgram(x)
        G.glDeleteBuffers(3, intArrayOf(quad, meshVbo, sheetVbo), 0); G.glDeleteVertexArrays(3, intArrayOf(vao, sheetVao, quadVao), 0)
        if (fbo[0] != 0) { G.glDeleteFramebuffers(2, fbo, 0); G.glDeleteTextures(2, tex, 0) }
        if (sigTex != 0) { G.glDeleteTextures(1, intArrayOf(sigTex), 0); sigTex = 0 }
    }

    // ---- geometry ----------------------------------------------------------------------------------------------------------
    // vertex: position 3, normal 3, uv 2, material 1, dip 1 = 10 floats
    private val verts = ArrayList<Float>()
    private fun v(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float, u: Float, vv: Float, mat: Float, dip: Float) { verts.add(x); verts.add(y); verts.add(z); verts.add(nx); verts.add(ny); verts.add(nz); verts.add(u); verts.add(vv); verts.add(mat); verts.add(dip) }
    /** a face split into [nu] x [nv] cells; corners a,b,c,d counter-clockwise seen from outside */
    /** [edgeY]: vertices at that height follow the page curve too (dip 2: moved, normal kept), so a side face stays joined to it */
    private fun face(a: FloatArray, b: FloatArray, c: FloatArray, d: FloatArray, n: FloatArray, mat: Float, dip: Float, nu: Int = 1, nv: Int = 1, edgeY: Float = Float.NaN) {
        fun p(s: Float, t: Float) = FloatArray(3) { k -> (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t }
        for (i in 0 until nu) for (j in 0 until nv) {
            val s0 = i.toFloat() / nu; val s1 = (i + 1f) / nu; val t0 = j.toFloat() / nv; val t1 = (j + 1f) / nv
            val q = arrayOf(p(s0, t0) to floatArrayOf(s0, t0), p(s1, t0) to floatArrayOf(s1, t0), p(s1, t1) to floatArrayOf(s1, t1), p(s0, t1) to floatArrayOf(s0, t1))
            for (k in intArrayOf(0, 1, 2, 0, 2, 3)) { val (pt, uv) = q[k]; v(pt[0], pt[1], pt[2], n[0], n[1], n[2], uv[0], uv[1], mat, if (pt[1] == edgeY) 2f else dip) }
        }
    }
    /** a box; [mats] for +y, -y, +x, -x, +z, -z; [dips] which of those faces follow the page curve near the gutter */
    private fun box(x0: Float, x1: Float, y0: Float, y1: Float, z0: Float, z1: Float, mats: FloatArray, dipTop: Boolean = false, dipBottom: Boolean = false) {
        val p = { x: Float, y: Float, z: Float -> floatArrayOf(x, y, z) }
        face(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), floatArrayOf(0f, 1f, 0f), mats[0], if (dipTop) 1f else 0f, 40, 1)
        face(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), floatArrayOf(0f, -1f, 0f), mats[1], if (dipBottom) 1f else 0f, 40, 1)
        // the side faces' edge along a curved page face moves with it: a straight edge under a curved page left a slit that
        // showed the inside of the block as a row of dark marks (the "barcode" under the left page)
        val ey = if (dipTop) y1 else if (dipBottom) y0 else Float.NaN
        face(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), floatArrayOf(1f, 0f, 0f), mats[2], 0f, edgeY = ey)
        face(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), floatArrayOf(-1f, 0f, 0f), mats[3], 0f, edgeY = ey)
        face(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), floatArrayOf(0f, 0f, 1f), mats[4], 0f, 40, 1, edgeY = ey)
        face(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), floatArrayOf(0f, 0f, -1f), mats[5], 0f, 40, 1, edgeY = ey)
    }
    private fun buildBook() {
        val w = scene.w; val hz = scene.h / 2f; val b = scene.block / 2f; val ct = scene.coverT; val oh = scene.overhang; val e = 0.004f
        val CLOTH = 0f; val END = 1f; val PAPER = 2f; val EDGE = 3f; val FRONT = 5f   // FRONT: the front cover's outer face, which carries the imprint
        verts.clear()
        // the bottom half (stays): pages, back cover
        val s0 = verts.size / 10
        box(e, w, -b, 0f, -hz, hz, floatArrayOf(PAPER, EDGE, EDGE, EDGE, EDGE, EDGE), dipTop = true)
        box(-0.002f, w + oh, -b - ct, -b, -hz - oh, hz + oh, floatArrayOf(END, CLOTH, CLOTH, CLOTH, CLOTH, CLOTH))
        parts.add(Part(s0, verts.size / 10 - s0, 0))
        // the top half (turns over the hinge): pages (their lower face becomes the left page), front cover
        val s1 = verts.size / 10
        box(e, w, 0f, b, -hz, hz, floatArrayOf(EDGE, PAPER, EDGE, EDGE, EDGE, EDGE), dipBottom = true)
        box(-0.002f, w + oh, b, b + ct, -hz - oh, hz + oh, floatArrayOf(FRONT, END, CLOTH, CLOTH, CLOTH, CLOTH))
        parts.add(Part(s1, verts.size / 10 - s1, 1))
        // the spine: a rounded strip joining the covers under the gutter (seen at the front edge)
        val s2 = verts.size / 10; val r = b + ct; val n = 16
        for (i in 0 until n) {
            val a0 = Math.PI.toFloat() * (1.5f - 0.0f) - Math.PI.toFloat() * i / n; val a1 = Math.PI.toFloat() * 1.5f - Math.PI.toFloat() * (i + 1) / n
            val p0 = floatArrayOf(r * kotlin.math.cos(a0) * 0.35f, r * kotlin.math.sin(a0), 0f); val p1 = floatArrayOf(r * kotlin.math.cos(a1) * 0.35f, r * kotlin.math.sin(a1), 0f)
            val nn = floatArrayOf(kotlin.math.cos((a0 + a1) / 2f), kotlin.math.sin((a0 + a1) / 2f), 0f)
            face(floatArrayOf(p0[0], p0[1], hz + oh), floatArrayOf(p1[0], p1[1], hz + oh), floatArrayOf(p1[0], p1[1], -hz - oh), floatArrayOf(p0[0], p0[1], -hz - oh), nn, CLOTH, 0f)
        }
        parts.add(Part(s2, verts.size / 10 - s2, 2))
        vao = genVao(); meshVbo = buffer(verts.toFloatArray()); attribs(vao, meshVbo); verts.clear()
    }
    private fun buildSheets() {
        // one sheet as a grid in (s along the width, v along the depth); the shader bends it
        val nu = 36; val nv = 2; val hz = scene.h / 2f - 0.012f
        for (i in 0 until nu) for (j in 0 until nv) {
            val s0 = i.toFloat() / nu; val s1 = (i + 1f) / nu; val z0 = -hz + 2 * hz * j / nv; val z1 = -hz + 2 * hz * (j + 1f) / nv
            for ((s, z) in listOf(s0 to z0, s1 to z0, s1 to z1, s0 to z0, s1 to z1, s0 to z1)) v(s, 0f, z, 0f, 1f, 0f, s, (z + hz) / (2 * hz), 4f, 1f)
        }
        sheetCount = verts.size / 10; sheetVao = genVao(); sheetVbo = buffer(verts.toFloatArray()); attribs(sheetVao, sheetVbo); verts.clear()
    }

    // ---- small GL helpers --------------------------------------------------------------------------------------------------
    private fun worldOf(x: Float, y: Float, z: Float): FloatArray { val o = FloatArray(4); Matrix.multiplyMV(o, 0, model, 0, floatArrayOf(x, y, z, 1f), 0); return o }
    /** a book-space point on the screen, in 0..1 (y up) */
    private fun project(x: Float, y: Float, z: Float): FloatArray {
        val wpt = worldOf(x, y, z); val c = FloatArray(4); Matrix.multiplyMV(c, 0, vp, 0, wpt, 0)
        return floatArrayOf(c[0] / c[3] * 0.5f + 0.5f, c[1] / c[3] * 0.5f + 0.5f)
    }
    private fun quadDraw() { G.glBindVertexArray(quadVao); G.glDrawArrays(G.GL_TRIANGLE_STRIP, 0, 4) }
    private fun genVao(): Int { val a = IntArray(1); G.glGenVertexArrays(1, a, 0); return a[0] }
    private fun buffer(d: FloatArray): Int {
        val b = IntArray(1); G.glGenBuffers(1, b, 0); G.glBindBuffer(G.GL_ARRAY_BUFFER, b[0])
        val fb: FloatBuffer = ByteBuffer.allocateDirect(d.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().put(d).also { it.position(0) }
        G.glBufferData(G.GL_ARRAY_BUFFER, d.size * 4, fb, G.GL_STATIC_DRAW); return b[0]
    }
    private fun attribs(a: Int, b: Int) {
        G.glBindVertexArray(a); G.glBindBuffer(G.GL_ARRAY_BUFFER, b); val st = 40
        G.glEnableVertexAttribArray(0); G.glVertexAttribPointer(0, 3, G.GL_FLOAT, false, st, 0)
        G.glEnableVertexAttribArray(1); G.glVertexAttribPointer(1, 3, G.GL_FLOAT, false, st, 12)
        G.glEnableVertexAttribArray(2); G.glVertexAttribPointer(2, 2, G.GL_FLOAT, false, st, 24)
        G.glEnableVertexAttribArray(3); G.glVertexAttribPointer(3, 1, G.GL_FLOAT, false, st, 32)
        G.glEnableVertexAttribArray(4); G.glVertexAttribPointer(4, 1, G.GL_FLOAT, false, st, 36)
        G.glBindVertexArray(0)
    }
    private val locs = HashMap<Long, Int>()
    private fun loc(p: Int, n: String): Int = locs.getOrPut((p.toLong() shl 32) xor n.hashCode().toLong()) { G.glGetUniformLocation(p, n) }
    private fun u1(p: Int, n: String, x: Float) = G.glUniform1f(loc(p, n), x)
    private fun u1i(p: Int, n: String, x: Int) = G.glUniform1i(loc(p, n), x)
    private fun u2(p: Int, n: String, x: Float, y: Float) = G.glUniform2f(loc(p, n), x, y)
    private fun u3(p: Int, n: String, x: Float, y: Float, z: Float) = G.glUniform3f(loc(p, n), x, y, z)
    private fun uM(p: Int, n: String, m: FloatArray) = G.glUniformMatrix4fv(loc(p, n), 1, false, m, 0)
    private fun shader(type: Int, src: String): Int {
        val s = G.glCreateShader(type); G.glShaderSource(s, src); G.glCompileShader(s); val ok = IntArray(1); G.glGetShaderiv(s, G.GL_COMPILE_STATUS, ok, 0)
        if (ok[0] == 0) { val log = G.glGetShaderInfoLog(s); G.glDeleteShader(s); throw IllegalStateException("shader: $log") }; return s
    }
    private fun prog(vs: String, fs: String): Int {
        val p = G.glCreateProgram(); val a = shader(G.GL_VERTEX_SHADER, vs); val b = shader(G.GL_FRAGMENT_SHADER, fs)
        G.glAttachShader(p, a); G.glAttachShader(p, b)
        G.glBindAttribLocation(p, 0, "aPos"); G.glBindAttribLocation(p, 1, "aNrm"); G.glBindAttribLocation(p, 2, "aUv"); G.glBindAttribLocation(p, 3, "aMat"); G.glBindAttribLocation(p, 4, "aDip")
        G.glLinkProgram(p); G.glDeleteShader(a); G.glDeleteShader(b); val ok = IntArray(1); G.glGetProgramiv(p, G.GL_LINK_STATUS, ok, 0)
        if (ok[0] == 0) { val log = G.glGetProgramInfoLog(p); G.glDeleteProgram(p); throw IllegalStateException("program: $log") }; return p
    }

    companion object {
        private const val STARS = 22
        private const val HEAD = "#version 300 es\nprecision highp float;\n"
        private const val NOISE = """
float h1(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
"""
        val VS_QUAD = HEAD + "layout(location=0) in vec2 aPos; out vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }"

        /** deep anthracite with a breath of warmth where the book is; dithered so the gradient never bands */
        val FS_BG = HEAD + NOISE + """
in vec2 vUv; out vec4 o; uniform float uMode, uAppear, uDark, uLight, uStar, uTime, uPx; uniform vec2 uRes, uGp;
uniform vec4 uSA[22], uSB[22];
/** the stars: tiny warm points with a faint halo; each appears when the light reaches it, some breathe slowly */
vec3 stars(){
  if (uStar <= 0.001) return vec3(0.0);
  vec3 s = vec3(0.0); vec2 px = gl_FragCoord.xy;
  for (int i = 0; i < 22; i++) {
    vec4 A = uSA[i], B = uSB[i];
    float v = smoothstep(A.w, A.w + 0.20, uStar); if (v <= 0.0) continue;
    vec2 c = (uGp + vec2(A.x * uRes.y / uRes.x, A.y)) * uRes; c.y += B.w * 6.0 * uPx * uTime;   // near ones drift up a hair: depth
    vec2 d = px - c; float r2 = dot(d, d), sg = A.z * uPx; if (r2 > 900.0 * uPx * uPx) continue;
    float tw = 1.0 + B.y * sin(uTime * (1.3 + 1.7 * B.x / 6.283) + B.x);
    float k = exp(-r2 / (2.0 * sg * sg)) + 0.06 * exp(-r2 / (2.0 * 25.0 * sg * sg));
    vec3 col = mix(vec3(1.0, 0.96, 0.90), vec3(1.0, 0.88, 0.70), B.z);
    s += col * k * v * tw * (0.45 + 0.55 * B.w);
  }
  return s * min(uStar, 1.0) * 0.9;
}
void main(){
  vec2 a = vec2(uRes.x / uRes.y, 1.0); float d = length((vUv - uGp) * a);
  if (uMode > 0.5) { float s = 0.64 * uAppear; o = vec4(0.0, 0.0, 0.0, s); return; }
  vec3 deep = vec3(0.0030, 0.0032, 0.0042), mid = vec3(0.011, 0.0115, 0.0145);
  vec3 c = mix(mid, deep, smoothstep(0.0, 0.95, d)) * (0.35 + 0.65 * uAppear);
  c += vec3(0.0045, 0.0030, 0.0015) * uLight * exp(-d * d * 9.0);   // a breath of warm air around the book, not a wash
  c = pow(c, vec3(1.0 / 2.2)); c += stars(); c += (h2(gl_FragCoord.xy) - 0.5) / 255.0;
  o = vec4(c, 1.0);
}"""
        /** a soft contact shadow on the air below the book (wider as it opens) */
        val FS_SHADOW = HEAD + """
in vec2 vUv; out vec4 o; uniform mat4 uIVP, uInv; uniform vec3 uCam, uBox; uniform float uA, uOpen;
void main(){
  vec4 a = uIVP * vec4(vUv * 2.0 - 1.0, -1.0, 1.0), b = uIVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 ro = (uInv * vec4(uCam, 1.0)).xyz, rd = normalize((uInv * vec4(b.xyz / b.w, 1.0)).xyz - (uInv * vec4(a.xyz / a.w, 1.0)).xyz);
  float t = (uBox.y - ro.y) / rd.y; if (t <= 0.0) { o = vec4(0.0); return; }
  vec3 p = ro + rd * t; float cx = uBox.x * 0.5 * (1.0 - uOpen), hw = mix(uBox.x * 0.55, uBox.x * 1.08, uOpen);
  vec2 q = vec2((p.x - cx) / hw, p.z / (uBox.z * 1.05)); float r = length(q);
  float s = uA * (1.0 - smoothstep(0.35, 1.25, r)) * (0.75 + 0.25 * (1.0 - smoothstep(0.0, 0.6, r)));
  o = vec4(0.0, 0.0, 0.0, s);
}"""

        val VS_BOOK = HEAD + """
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in float aMat; layout(location=4) in float aDip;
uniform mat4 uVP, uModel; uniform float uOpenAmt, uSheet, uRot, uW; uniform vec3 uSh;
out vec3 vP; out vec3 vN; out vec2 vUv; out float vMat; out vec3 vL;
float dip(float x, float o){ float ax = abs(x); return o * (-0.075 * exp(-ax / 0.06) + 0.035 * sin(3.14159265 * min(1.0, ax / uW))); }
float dipD(float x, float o){ float ax = abs(x), sg = x < 0.0 ? -1.0 : 1.0; return sg * o * (0.075 / 0.06 * exp(-ax / 0.06) + (ax < uW ? 0.035 * 3.14159265 / uW * cos(3.14159265 * ax / uW) : 0.0)); }
void main(){
  vec3 p = aPos; vec3 n = aNrm; float landed = pow(uOpenAmt, 4.0);
  if (uSheet > 0.5) {
    // constant-curvature arc from the hinge: angle uSh.x at the hinge, bending by uSh.y towards the free edge
    float L = uW - 0.02, s = aPos.x, b = uSh.x, k = uSh.y; vec2 q; vec2 tg;
    if (abs(k) < 1e-4) { q = L * s * vec2(cos(b), sin(b)); tg = vec2(cos(b), sin(b)); }
    else { q = L * vec2(sin(b + k * s) - sin(b), -(cos(b + k * s) - cos(b))) / k; tg = vec2(cos(b + k * s), sin(b + k * s)); }
    p = vec3(q.x, q.y + uSh.z, aPos.z); n = vec3(-tg.y, tg.x, 0.0);
    float rest = pow(abs(cos(b)), 6.0); p.y += dip(p.x, landed) * rest;
  }
  vec4 w = uModel * vec4(p, 1.0);
  // the page faces near the gutter follow the open book's curve (in the hinge's frame, once laid down)
  vec3 wn = mat3(uModel) * n;
  if (aDip > 0.5 && uSheet < 0.5) { float hx = uRot > 0.0 ? -p.x : p.x; float k = uRot > 0.0 ? landed : 1.0; w.y += dip(hx, landed) * k; if (aDip < 1.5) { float sl = dipD(hx, landed) * k; wn = normalize(vec3(-sl, 1.0, 0.0)); } }
  vP = w.xyz; vN = normalize(wn); vUv = aUv; vMat = aMat;
  vL = vec3(uSheet > 0.5 ? p.x : (uRot > 0.0 ? -p.x : p.x), p.y, p.z);
  gl_Position = uVP * w;
}"""
        /** cloth covers, cream endpapers, blank paper with fibres, stacked page edges; lit by a soft key light and the light inside */
        val FS_BOOK = HEAD + NOISE + """
in vec3 vP; in vec3 vN; in vec2 vUv; in float vMat; in vec3 vL; out vec4 o;
uniform vec3 uCam, uGa, uGb, uCloth, uSheen, uInk; uniform float uLight, uOpenAmt, uFade, uAppear, uTime, uSheet, uFoil; uniform sampler2D uSig;
float fbm2(vec2 x){ float a = 0.0, s = 0.5; for (int i = 0; i < 3; i++) { a += s * vn(vec3(x, 1.7 * float(i))); x *= 2.03; s *= 0.5; } return a; }
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(uCam - vP); if (uSheet > 0.5 && dot(N, V) < 0.0) N = -N;
  int m = int(vMat + 0.5); vec3 alb; float rough = 0.85; float ink = 0.0; vec2 inkG = vec2(0.0);
  if (m == 0 || m == 5) { float wv = sin(vUv.x * 820.0) * sin(vUv.y * 600.0); alb = uCloth * (1.0 + 0.10 * wv + 0.06 * (fbm2(vUv * 40.0) - 0.5));
                // a blind-embossed frame on the cover
                vec2 fr = abs(vUv - 0.5); float line = smoothstep(0.004, 0.0, abs(max(fr.x, fr.y * 1.0) - 0.40)); alb *= 1.0 - 0.18 * line;
                if (m == 5) {   // the imprint: small, low on the front cover like a publisher's mark, centred between the frame's sides
                  // sampled everywhere on this face (not inside a branch): the texture's level of detail needs its neighbours
                  vec2 q = vec2((vUv.x - 0.5) / 0.27 + 0.5, (vUv.y - 0.19) / 0.0486 + 0.5), tq = clamp(vec2(q.x, 1.0 - q.y), 0.0, 1.0);
                  float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
                  vec2 e = vec2(1.5 / 512.0, 1.5 / 96.0); ink = texture(uSig, tq).r * inside;
                  inkG = inside * vec2(texture(uSig, tq + vec2(e.x, 0.0)).r - texture(uSig, tq - vec2(e.x, 0.0)).r, texture(uSig, tq - vec2(0.0, e.y)).r - texture(uSig, tq + vec2(0.0, e.y)).r);
                } }
  else if (m == 1) alb = vec3(0.74, 0.69, 0.58) * (0.96 + 0.06 * fbm2(vUv * 50.0));
  else if (m == 3) { alb = vec3(0.90, 0.86, 0.78) * (0.95 + 0.05 * fbm2(vUv * vec2(6.0, 40.0))); rough = 0.6; }   // page edges: soft, no fine lines (they alias)
  else { alb = vec3(0.96, 0.93, 0.87) * (1.0 + 0.035 * (fbm2(vUv * vec2(70.0, 95.0)) - 0.5)) ; }
  // key light from the upper left, a weak fill, sky/ground ambient
  vec3 Lk = normalize(vec3(-0.45, 1.0, 0.30)), Lf = normalize(vec3(0.6, 0.45, 0.65));
  float wrap = (m == 2 || m == 4) ? 0.25 : 0.05;
  float spread = (m == 2 || m == 4) ? 1.0 - 0.22 * smoothstep(0.2, 1.0, abs(vL.x)) : 1.0;   // light falls off towards the outer edges
  vec3 c = alb * spread * (vec3(0.80, 0.78, 0.76) * max(0.0, (dot(N, Lk) + wrap) / (1.0 + wrap)) + vec3(0.16, 0.16, 0.17) * max(0.0, dot(N, Lf)) + mix(vec3(0.06), vec3(0.12, 0.12, 0.13), N.y * 0.5 + 0.5));
  if (ink > 0.0) {
    // foil: the ink colour lit like polished metal (a broad sheen towards the key light and the gutter light);
    // pressed print: darker, with the edge of each letter catching the key light like a shallow emboss
    vec3 Ne = normalize(N + vec3(inkG.x, 0.0, -inkG.y) * 0.35);
    float spec = pow(max(0.0, dot(reflect(-Lk, Ne), V)), 18.0);
    vec3 foil = uInk * (0.55 + 0.70 * max(0.0, dot(Ne, Lk))) + uInk * spec * 1.6;
    vec3 press = mix(c, uInk, 0.86) * (1.0 - 0.25 * max(0.0, -dot(inkG, vec2(-0.45, 0.30))));
    c = mix(c, mix(press, foil, uFoil), ink);
  }
  // the light in the gutter: a warm line source, wrapped around the paper; pages glow from inside near the spine
  vec3 ab = uGb - uGa; float t = clamp(dot(vP - uGa, ab) / dot(ab, ab), 0.0, 1.0); vec3 lp = uGa + ab * t; vec3 Lg = lp - vP; float d = length(Lg); Lg /= max(d, 1e-4);
  vec3 warm = vec3(1.0, 0.84, 0.60); float att = uLight / (1.0 + (d / 0.20) * (d / 0.20));
  c += alb * warm * att * max(0.0, (dot(N, Lg) + 0.6) / 1.6) * 1.3;
  float gx = abs(vL.x);
  if (m == 2 || m == 4) { c *= 1.0 - 0.38 * exp(-gx / 0.045) * uOpenAmt * (1.0 - 0.8 * uLight);              // the gutter's shade
                          c += warm * uLight * (0.55 * exp(-gx / 0.085) + 0.22 * exp(-gx / 0.32)) * smoothstep(0.78, 0.5, abs(vL.z)); }   // and its light
  if (m == 4) c += warm * uLight * 0.22 * exp(-d / 0.35);                                                       // thin paper lets light through
  if (m == 3) c += warm * att * 0.6 * pow(max(0.0, dot(reflect(-Lg, N), V)), 12.0);                             // light catching the page edges
  if (m == 0 || m == 5) c += uSheen * pow(1.0 - max(0.0, dot(N, V)), 4.0) * 0.18;                       // cloth sheen
  c = mix(c, c * 0.5 + vec3(1.0, 0.80, 0.55) * 1.2, uFade);
  c = 1.0 - exp(-c * 1.15); c = pow(c, vec3(1.0 / 2.2));
  o = vec4(c * uAppear, uAppear);
}"""
        /** the beam: ray-marched through a widening sheet of light above the gutter, with slow rising haze and faint shafts */
        val FS_VOL = HEAD + NOISE + """
in vec2 vUv; out vec4 o; uniform mat4 uIVP, uInv; uniform vec3 uCam; uniform float uLight, uRise, uTime, uSteps, uOct; uniform vec2 uRes;
float fbm(vec3 x){ float a = 0.0, s = 0.55; for (int i = 0; i < 3; i++) { if (float(i) >= uOct) break; a += s * vn(x); x = x * 2.07 + vec3(1.3, 0.7, 2.1); s *= 0.5; } return a; }
void main(){
  vec4 a = uIVP * vec4(vUv * 2.0 - 1.0, -1.0, 1.0), b = uIVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 ro = (uInv * vec4(uCam, 1.0)).xyz, rd = normalize((uInv * vec4(b.xyz / b.w, 1.0)).xyz - (uInv * vec4(a.xyz / a.w, 1.0)).xyz);
  vec3 bmin = vec3(-1.4, 0.0, -0.78), bmax = vec3(1.4, 2.7, 0.78);
  vec3 t0 = (bmin - ro) / rd, t1 = (bmax - ro) / rd; vec3 tn = min(t0, t1), tf = max(t0, t1);
  float n = max(max(tn.x, tn.y), tn.z), f = min(min(tf.x, tf.y), tf.z); if (f <= max(n, 0.0)) { o = vec4(0.0); return; }
  n = max(n, 0.0); float steps = uSteps, dt = (f - n) / steps, j = h2(gl_FragCoord.xy + fract(uTime) * 61.0);
  vec3 acc = vec3(0.0); float H = 0.2 + 2.4 * uRise;
  for (int i = 0; i < 40; i++) { if (float(i) >= steps) break;
    vec3 p = ro + rd * (n + (float(i) + j) * dt); float y = p.y / H; if (y > 1.0 || y < 0.0) continue;
    float sx = 0.07 + 0.62 * pow(y, 1.1), core = exp(-p.x * p.x / (2.0 * sx * sx)) * (0.09 / sx) + 0.9 * exp(-p.x * p.x / 0.0012) * exp(-y * 6.0);
    float zf = smoothstep(0.74, 0.40, abs(p.z)), yf = smoothstep(0.0, 0.04, y) * (1.0 - smoothstep(0.30, 1.0, y));
    float ang = atan(p.x, p.y + 0.12), shafts = 0.78 + 0.22 * sin(ang * 26.0 + 3.0 * vn(vec3(ang * 4.0, uTime * 0.25, 0.0)));
    float haze = 0.6 + 0.55 * fbm(p * vec3(3.2, 2.0, 3.2) + vec3(0.0, -uTime * 0.32, uTime * 0.05));
    vec3 col = mix(vec3(1.0, 0.80, 0.52), vec3(1.0, 0.95, 0.86), y);
    acc += col * core * zf * yf * shafts * haze * dt;
  }
  vec3 L = acc * uLight * 2.1; o = vec4(L, max(L.r, max(L.g, L.b)));
}"""
        val FS_BLUR = HEAD + """
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uDir;
void main(){ vec4 s = texture(uTex, vUv) * 0.227; vec2 d1 = uDir * 1.385, d2 = uDir * 3.231;
  s += (texture(uTex, vUv + d1) + texture(uTex, vUv - d1)) * 0.316 + (texture(uTex, vUv + d2) + texture(uTex, vUv - d2)) * 0.070; o = s; }"""
        /** the beam over the picture, a halo where the light is born, and the warm hand-over glow (all soft-clipped) */
        val FS_COMP = HEAD + NOISE + """
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uRes, uGp; uniform float uLight, uWiden, uHas, uMotes, uTime, uPx;
/** a few motes of dust drifting up through the beam: they show only where the light is, live briefly and fade */
vec3 motes(){
  vec3 s = vec3(0.0); float asp = uRes.x / uRes.y;
  for (int i = 0; i < 10; i++) {
    float fi = float(i), r1 = h2(vec2(fi, 3.1)), r2 = h2(vec2(fi, 7.7)), r3 = h2(vec2(fi, 11.3));
    float life = 1.6 + 1.2 * r2, ph = fract(uTime / life + r1);
    vec2 p = uGp + vec2(((r3 - 0.5) * 0.11 + 0.012 * sin(uTime * 1.3 + fi)) / asp, 0.03 + ph * (0.10 + 0.12 * r2));
    vec2 d = (gl_FragCoord.xy - p * uRes) / uPx; float k = exp(-dot(d, d) / (2.0 * 1.1 * 1.1));
    s += vec3(1.0, 0.92, 0.78) * k * sin(3.14159 * ph) * (0.30 + 0.25 * r1);
  }
  return s * uMotes * clamp(uLight, 0.0, 1.0) * (1.0 - uWiden);
}
void main(){
  vec3 c = uHas > 0.5 ? texture(uTex, vUv).rgb : vec3(0.0);
  vec2 a = vec2(uRes.x / uRes.y, 1.0); vec2 q = (vUv - uGp) * a; q.y *= 0.8; float d2 = dot(q, q);
  vec3 warm = vec3(1.0, 0.86, 0.66);
  c += warm * uLight * 0.22 * exp(-d2 / 0.006) + warm * uLight * 0.10 * exp(-d2 / 0.05);
  vec3 gold = vec3(1.0, 0.80, 0.52);
  c += gold * uWiden * 1.1 * exp(-d2 / (0.012 + 0.10 * uWiden));
  if (uMotes > 0.5 && uLight > 0.002) c += motes();
  c = 1.0 - exp(-c * 1.1); c += (h2(gl_FragCoord.xy * 1.3) - 0.5) / 255.0;
  o = vec4(max(c, 0.0), max(c.r, max(c.g, c.b)));
}"""
        val FS_MUL = HEAD + "out vec4 o; uniform float uA; void main(){ o = vec4(uA); }"
    }
}
