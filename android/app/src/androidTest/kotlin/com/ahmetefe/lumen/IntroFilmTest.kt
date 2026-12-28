package com.ahmetefe.lumen

import android.graphics.Bitmap
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.GLES30
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.ahmetefe.lumen.lightbook.LightBookRenderer
import com.ahmetefe.lumen.lightbook.LightBookScene
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Not a check: the tool that films the light of the reward ahead of time (run with -e film 1 -e which reward; the opening has its own film since 4.5, tools/efai_universe). Every frame of the light book at 60 fps,
 * 1080 x 2340, 4x MSAA and the light at full resolution, written to files/film/f_NNN.jpg; tools/make_intro_film.sh turns
 * them into res/raw/reward.mp4. A film plays smoothly on every phone, however busy it is while the app starts.
 */
@RunWith(AndroidJUnit4::class)
class IntroFilmTest {
    @Test fun film() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("film") == "1")
        val ctx = InstrumentationRegistry.getInstrumentation().targetContext; val W = 1080; val H = 2340
        val which = InstrumentationRegistry.getArguments().getString("which") ?: "intro"
        // -e frames 30,90,120 also resumes a film that was cut off: the frames already there stay
        val only = InstrumentationRegistry.getArguments().getString("frames")?.split(',')?.mapNotNull { it.trim().toIntOrNull() }
        val dir = File(ctx.filesDir, "film").apply { if (only == null) deleteRecursively(); mkdirs() }
        val d = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); val v = IntArray(2); EGL14.eglInitialize(d, v, 0, v, 1)
        val cfgs = arrayOfNulls<EGLConfig>(1); val n = IntArray(1)
        for (samples in intArrayOf(4, 0)) { EGL14.eglChooseConfig(d, intArrayOf(EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8, EGL14.EGL_DEPTH_SIZE, 16,
            EGL14.EGL_RENDERABLE_TYPE, 0x40, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT, EGL14.EGL_SAMPLE_BUFFERS, if (samples > 0) 1 else 0, EGL14.EGL_SAMPLES, samples, EGL14.EGL_NONE), 0, cfgs, 0, 1, n, 0); if (n[0] > 0) break }
        val c = EGL14.eglCreateContext(d, cfgs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0)
        val s = EGL14.eglCreatePbufferSurface(d, cfgs[0], intArrayOf(EGL14.EGL_WIDTH, W, EGL14.EGL_HEIGHT, H, EGL14.EGL_NONE), 0)
        EGL14.eglMakeCurrent(d, s, s, c)
        val reward = which == "reward"
        val scene = LightBookScene(if (reward) LightBookScene.Mode.REWARD else LightBookScene.Mode.INTRO, false, false)
        val cover = if (which == "intro_light") LightBookRenderer.Cover.IVORY else LightBookRenderer.Cover.NIGHT
        val r = LightBookRenderer(scene, true, cover).also { it.offline = true; it.stage = reward; it.init(); it.resize(W, H) }
        val buf = ByteBuffer.allocateDirect(W * H * 4).order(ByteOrder.nativeOrder())
        // GL rows come bottom-up in RGBA, which is ARGB_8888's own byte order: copied in one go, then flipped by drawing
        val raw = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); val out = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
        val flip = android.graphics.Matrix().apply { setScale(1f, -1f, W / 2f, H / 2f) }; val canvas = android.graphics.Canvas(out)
        val frames = ((scene.end - (if (reward) 0.3f else 0.45f)) * 60f).toInt()   // the app fades the rest
        for (k in only ?: (0..frames).toList()) {
            r.draw(k / 60f, -1f); GLES30.glFinish(); buf.position(0); GLES30.glReadPixels(0, 0, W, H, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, buf)
            buf.position(0); raw.copyPixelsFromBuffer(buf); raw.setHasAlpha(false); canvas.drawBitmap(raw, flip, null)   // opaque: the alpha the shaders leave is not the picture
            val f = File(dir, "f_%03d.jpg".format(k)); val tmp = File(dir, f.name + ".part")
            tmp.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 96, it) }; tmp.renameTo(f)   // a frame cut off halfway is never taken
        }
        r.release(); EGL14.eglMakeCurrent(d, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); EGL14.eglDestroySurface(d, s); EGL14.eglDestroyContext(d, c); EGL14.eglTerminate(d)
    }
}
