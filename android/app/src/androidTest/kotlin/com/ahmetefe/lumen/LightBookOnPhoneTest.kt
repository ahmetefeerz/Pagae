package com.ahmetefe.lumen

import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.media.ImageReader
import android.media.MediaPlayer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.GLES30
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.ahmetefe.lumen.lightbook.LightBookRenderer
import com.ahmetefe.lumen.lightbook.LightBookScene
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * The little book on a real GL ES 3 driver: every shader compiles and links, frames are drawn at the moments that matter, the
 * light is there when it should be and gone when it should be, and the reward leaves the screen behind it visible. The frames
 * are kept as pictures (files/lb_*.png) to be looked at.
 */
@RunWith(AndroidJUnit4::class)
class LightBookOnPhoneTest {
    private val ctx get() = InstrumentationRegistry.getInstrumentation().targetContext
    private val W = 540; private val H = 1170

    private fun <T> withGl(body: () -> T): T {
        val d = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); val v = IntArray(2); EGL14.eglInitialize(d, v, 0, v, 1)
        val cfgs = arrayOfNulls<EGLConfig>(1); val n = IntArray(1)
        EGL14.eglChooseConfig(d, intArrayOf(EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8, EGL14.EGL_DEPTH_SIZE, 16,
            EGL14.EGL_RENDERABLE_TYPE, 0x40, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT, EGL14.EGL_NONE), 0, cfgs, 0, 1, n, 0)
        assertTrue("an ES3 config", n[0] > 0)
        val c = EGL14.eglCreateContext(d, cfgs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0)
        val s = EGL14.eglCreatePbufferSurface(d, cfgs[0], intArrayOf(EGL14.EGL_WIDTH, W, EGL14.EGL_HEIGHT, H, EGL14.EGL_NONE), 0)
        EGL14.eglMakeCurrent(d, s, s, c)
        try { return body() } finally { EGL14.eglMakeCurrent(d, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); EGL14.eglDestroySurface(d, s); EGL14.eglDestroyContext(d, c); EGL14.eglTerminate(d) }
    }
    /** the frame over a stand-in for the app behind it (premultiplied, as the TextureView composes it) */
    private fun grab(name: String, under: Int): IntArray {
        val buf = ByteBuffer.allocateDirect(W * H * 4).order(ByteOrder.nativeOrder()); GLES30.glReadPixels(0, 0, W, H, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
        val px = IntArray(W * H); val ur = (under shr 16) and 255; val ug = (under shr 8) and 255; val ub = under and 255
        for (y in 0 until H) for (x in 0 until W) { val i = ((H - 1 - y) * W + x) * 4
            val r = buf.get(i).toInt() and 255; val g = buf.get(i + 1).toInt() and 255; val b = buf.get(i + 2).toInt() and 255; val a = buf.get(i + 3).toInt() and 255
            px[y * W + x] = (0xFF shl 24) or ((r + ur * (255 - a) / 255).coerceAtMost(255) shl 16) or ((g + ug * (255 - a) / 255).coerceAtMost(255) shl 8) or (b + ub * (255 - a) / 255).coerceAtMost(255) }
        val bm = Bitmap.createBitmap(px, W, H, Bitmap.Config.ARGB_8888); File(ctx.filesDir, "lb_$name.png").outputStream().use { bm.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return px
    }
    private fun luma(p: Int) = (((p shr 16) and 255) * 3 + ((p shr 8) and 255) * 6 + (p and 255)) / 10
    private fun bright(px: IntArray, x0: Float, x1: Float, y0: Float, y1: Float): Int {
        var m = 0; for (y in (y0 * H).toInt() until (y1 * H).toInt()) for (x in (x0 * W).toInt() until (x1 * W).toInt()) m = maxOf(m, luma(px[y * W + x])); return m
    }

    @Test fun intro_frames() = withGl {
        val r = LightBookRenderer(LightBookScene(LightBookScene.Mode.INTRO, false, false), true); r.init(); r.resize(W, H)
        val shots = HashMap<Float, IntArray>()
        for (t in floatArrayOf(0.05f, 0.35f, 0.7f, 1.0f, 1.4f, 1.9f, 2.35f, 2.55f, 2.7f, 2.85f, 3.0f)) { r.draw(t, -1f); GLES30.glFinish(); shots[t] = grab("intro_" + (t * 100).toInt(), 0x0B0C10) }
        r.release()
        assertTrue("dark at the very start", bright(shots[0.05f]!!, 0f, 1f, 0f, 1f) < 70)
        assertTrue("the book is there by 0.35 s", bright(shots[0.35f]!!, 0.3f, 0.7f, 0.45f, 0.8f) > 40)
        // above the highest point the flying sheets reach (the brighter paper of v1.4 is in 0.4..0.5 at 0.7 s)
        assertTrue("light above the book at 1.9 s", bright(shots[1.9f]!!, 0.4f, 0.6f, 0.2f, 0.4f) > bright(shots[0.7f]!!, 0.4f, 0.6f, 0.2f, 0.4f) + 40)
        // stars: the left third above the book (away from the beam) has none while the book is shut, a few once the light is up
        fun points(px: IntArray) = run { var n = 0; for (y in (0.05f * H).toInt() until (0.45f * H).toInt()) for (x in 0 until (0.35f * W).toInt()) if (luma(px[y * W + x]) > 60) n++; n }
        assertTrue("no stars while the book is shut", points(shots[0.35f]!!) == 0)
        assertTrue("stars with the light at 1.9 s (${points(shots[1.9f]!!)} px)", points(shots[1.9f]!!) >= 3)
        assertTrue("handed over: only the app behind is left at 3.0 s", bright(shots[3.0f]!!, 0f, 1f, 0f, 1f) <= luma(0x0B0C10) + 3)
    }

    @Test fun reward_frames() = withGl {
        val r = LightBookRenderer(LightBookScene(LightBookScene.Mode.REWARD, true, false), true); r.init(); r.resize(W, H)
        val shots = HashMap<Float, IntArray>()
        for (t in floatArrayOf(0.15f, 0.6f, 1.1f, 1.6f, 2.3f)) { r.draw(t, -1f); GLES30.glFinish(); shots[t] = grab("reward_" + (t * 100).toInt(), 0x2A2D36) }
        r.release()
        assertTrue("the screen behind stays visible around it", bright(shots[1.1f]!!, 0f, 0.08f, 0f, 0.08f) in 1..60)
        assertTrue("gone at the end", bright(shots[2.3f]!!, 0f, 1f, 0f, 1f) <= luma(0x2A2D36) + 3)
    }

    @Test fun lite_frames_draw_too() = withGl {
        val r = LightBookRenderer(LightBookScene(LightBookScene.Mode.INTRO, false, true), true); r.init(); r.resize(W, H)
        r.draw(1.9f, -1f); GLES30.glFinish(); val px = grab("intro_lite_190", 0x0B0C10); r.release()
        assertTrue("light in the lighter version", bright(px, 0.4f, 0.6f, 0.15f, 0.5f) > 60)
    }

    /** the films the app plays (res/raw) decode on this phone: the player draws a first frame and reports no error. (An earlier
     *  1080x2340 film was refused by Android 7's software decoder and the opening was silently skipped.) */
    @Test fun films_play_here() {
        for ((name, id) in listOf("opening" to R.raw.opening, "opening_wide" to R.raw.opening_wide, "opening_small" to R.raw.opening_small, "reward" to R.raw.reward)) {
            val reader = ImageReader.newInstance(720, 1560, ImageFormat.PRIVATE, 2)
            val drawn = CountDownLatch(1); var error = ""; var ms = 0
            val mp = InstrumentationRegistry.getInstrumentation().let { inst -> var m: MediaPlayer? = null; inst.runOnMainSync { m = MediaPlayer() }; m!! }
            try {
                ctx.resources.openRawResourceFd(id).use { mp.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
                mp.setSurface(reader.surface); mp.setVolume(0f, 0f)
                mp.setOnInfoListener { _, what, _ -> if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) drawn.countDown(); false }
                mp.setOnErrorListener { _, w, e -> error = "$w/$e"; drawn.countDown(); true }
                mp.prepare(); ms = mp.duration; mp.start()
                assertTrue("$name: a first frame within 10 s", drawn.await(10, TimeUnit.SECONDS))
                assertTrue("$name: no decoder error ($error)", error.isEmpty())
                assertTrue("$name: about 1.5-3 s long ($ms ms)", ms in 1500..3200)
            } finally { mp.release(); reader.close() }
        }
    }
}
