package com.ahmetefe.lumen.lightbook

import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Where the little book is used: the opening of every app session ([intro]) and the moment Efai questions are earned
 * ([reward]). Both can be skipped with a tap; with the system's "remove animations" setting, or when OpenGL ES 3 is missing,
 * a quiet fade takes their place. The reward is only ever shown after the server has added the questions.
 */
object LightBook {
    private fun prefs(c: Context) = c.getSharedPreferences("pagae_intro", Context.MODE_PRIVATE)
    fun introOn(c: Context) = prefs(c).getBoolean("anim", true)
    fun setIntro(c: Context, anim: Boolean) = prefs(c).edit().putBoolean("anim", anim).apply()
    /** "remove animations" (or animations off) in the system's accessibility settings */
    fun reducedMotion(c: Context) = try { Settings.Global.getFloat(c.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f } catch (_: Exception) { false }

    /** the intro over [root]: call [ready] when the screen behind it can be shown; [onGone] runs once it has left */
    class Handle internal constructor(private val readyFn: () -> Unit, private val skipFn: () -> Unit, private val isShowing: () -> Boolean) {
        private val after = ArrayList<() -> Unit>(); private var gone = false
        fun ready() = readyFn()
        fun skip() = skipFn()
        val showing get() = !gone && isShowing()
        /** [f] now if the intro has gone, else when it goes (the welcome tour waits for it) */
        fun onGone(f: () -> Unit) { if (!showing) f() else after.add(f) }
        internal fun left() { if (gone) return; gone = true; val l = after.toList(); after.clear(); l.forEach { it() } }
    }

    /**
     * The opening: the light book, filmed ahead of time from the same scene ([LightBookRenderer] with every quality setting
     * on, see IntroFilmTest) and played as a video. A video is decoded by the phone's own hardware, so it runs at the same
     * pace on every phone however busy the app is while it starts. Its last frame (the light at its fullest) is held until
     * the app behind it is ready, then the light lets go. [dark]: the app's theme is a dark one (the night-navy cover with
     * a champagne imprint); a light theme gets the ivory cover (intro_light).
     */
    fun intro(a: Activity, root: FrameLayout, dark: Boolean): Handle {
        prefs(a).edit().putBoolean("seen", true).apply()
        if (reducedMotion(a)) return quiet(a, root)
        val main = android.os.Handler(android.os.Looper.getMainLooper()); val t0 = android.os.SystemClock.uptimeMillis()
        var leaving = false
        var gone = false
        val host = FrameLayout(a).apply { isClickable = true; contentDescription = a.getString(com.ahmetefe.lumen.R.string.lb_skip); setBackgroundColor(FILM_BG) }
        val tv = android.view.TextureView(a); var player: android.media.MediaPlayer? = null
        var ready = false; var ended = false; lateinit var h: Handle
        val release = { try { player?.release() } catch (_: Exception) { }; player = null; gone = true }
        val leave = { ms: Long ->
            if (!leaving) { leaving = true; main.removeCallbacksAndMessages(null)
                host.animate().alpha(0f).setDuration(ms).withEndAction { release(); (host.parent as? ViewGroup)?.removeView(host); h.left() } }
        }
        val tryEnd = { if (ended && ready) leave(450L) }
        h = Handle({ ready = true; tryEnd() }, { ready = true; leave(280L) }, { host.parent != null && !leaving })
        tv.surfaceTextureListener = object : android.view.TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(st: android.graphics.SurfaceTexture, w: Int, hgt: Int) {
                try {
                    val mp = android.media.MediaPlayer(); player = mp
                    a.resources.openRawResourceFd(if (dark) com.ahmetefe.lumen.R.raw.intro else com.ahmetefe.lumen.R.raw.intro_light).use { fd -> mp.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length) }
                    mp.setSurface(android.view.Surface(st)); mp.setVolume(0f, 0f)
                    mp.setOnPreparedListener { p -> fit(tv, p.videoWidth, p.videoHeight); whenCalm(main, t0) {
                        if (leaving) return@whenCalm
                        android.util.Log.d("PagaeLightBook", "film starts " + (android.os.SystemClock.uptimeMillis() - t0) + " ms after the opening")
                        p.start() } }
                    mp.setOnCompletionListener { ended = true; tryEnd() }
                    mp.setOnErrorListener { _, _, _ -> ended = true; ready = true; leave(200L); true }
                    mp.prepareAsync()
                } catch (e: Exception) { android.util.Log.w("PagaeLightBook", "intro film", e); ended = true; ready = true; leave(200L) }
            }
            override fun onSurfaceTextureSizeChanged(st: android.graphics.SurfaceTexture, w: Int, hgt: Int) { player?.let { fit(tv, it.videoWidth, it.videoHeight) } }
            override fun onSurfaceTextureDestroyed(st: android.graphics.SurfaceTexture): Boolean { release(); return true }
            override fun onSurfaceTextureUpdated(st: android.graphics.SurfaceTexture) {}
        }
        host.addView(tv, FrameLayout.LayoutParams(-1, -1))
        host.addView(TextView(a).apply {   // a quiet way out for whoever looks for one; a tap anywhere does the same
            text = a.getString(com.ahmetefe.lumen.R.string.lb_skip); setTextColor(0x8CFFFFFF.toInt()); setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f); setPadding(dp(a, 18), dp(a, 14), dp(a, 18), dp(a, 14))
        }, FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.END).apply { bottomMargin = dp(a, 28); rightMargin = dp(a, 8) })
        host.setOnClickListener { h.skip() }
        root.addView(host, FrameLayout.LayoutParams(-1, -1))
        main.postDelayed({ ended = true; ready = true; tryEnd() }, 7000 + CALM_MAX)   // never keep anyone waiting for long
        return h
    }
    /**
     * The film is drawn through the app's own window (a TextureView), so it can only be as smooth as the app's main thread.
     * In the first moments of a cold start that thread is busy bringing up the web view and the library, and a film started
     * then drops frames. So the film waits on its own dark first frame until at least [CALM_MIN] ms after the opening began
     * and the main thread has delivered [CALM_FRAMES] frames in a row on time, but never past [CALM_MAX].
     */
    private const val CALM_MIN = 600L
    private const val CALM_MAX = 1500L
    private const val CALM_FRAMES = 8
    private fun whenCalm(main: android.os.Handler, t0: Long, go: () -> Unit) {
        var done = false
        val fire = { if (!done) { done = true; go() } }
        main.postAtTime({ fire() }, t0 + CALM_MAX)
        val ch = android.view.Choreographer.getInstance()
        var last = 0L; var steady = 0; var period = 16_666_667L
        val cb = object : android.view.Choreographer.FrameCallback {
            override fun doFrame(ns: Long) {
                if (done) return
                if (last != 0L) { val d = ns - last; if (d < period) period = maxOf(d, 6_000_000L)   // learns the screen's own rate (60-144 Hz)
                    steady = if (d < period * 3 / 2) steady + 1 else 0 }
                last = ns
                if (steady >= CALM_FRAMES && android.os.SystemClock.uptimeMillis() >= t0 + CALM_MIN) fire() else ch.postFrameCallback(this)
            }
        }
        ch.postFrameCallback(cb)
    }
    /** the film's own background (its edges), around it where the screen's shape differs from the film's */
    private const val FILM_BG = 0xFF0C0C0E.toInt()
    /** fills the screen with the film without stretching it */
    private fun fit(tv: android.view.TextureView, vw: Int, vh: Int) {
        val w = tv.width.toFloat(); val hh = tv.height.toFloat(); if (vw <= 0 || vh <= 0 || w <= 0f || hh <= 0f) return
        val (s, dy) = wideScale(w, hh, vw, vh)
        val m = android.graphics.Matrix(); m.setScale(vw * s / w, vh * s / hh, w / 2f, hh / 2f); m.postTranslate(0f, dy); tv.setTransform(m)
    }
    /** where the book and its light live in the (portrait) film: from [BAND_TOP] of its height, [BAND] of it tall */
    internal const val BAND_TOP = 0.25f; internal const val BAND = 0.56f
    /**
     * 1.8: the film's scale and vertical shift on a [w] x [h] screen. Tall screen: the film covers it (cropped at the sides).
     * Wide screen (tablet, phone on its side): before, the whole film was shown and the book was small in a dark frame; now the
     * film is made as large as the book's band allows ([BAND] of the film fits the height), never larger than covering, and moved
     * so the band's middle is the screen's middle - without showing past the film's top or bottom edge.
     */
    internal fun wideScale(w: Float, h: Float, vw: Int, vh: Int): Pair<Float, Float> {
        if (h >= w) return Pair(maxOf(w / vw, h / vh), 0f)
        val s = minOf(h / (vh * BAND), maxOf(w / vw, h / vh))
        val room = maxOf(0f, (vh * s - h) / 2f)
        val dy = (-(BAND_TOP + BAND / 2f - 0.5f) * vh * s).coerceIn(-room, room)
        return Pair(s, dy)
    }
    /** without motion: a dark veil that fades when the app is ready */
    private fun quiet(a: Activity, root: FrameLayout): Handle {
        val v = View(a).apply { background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0xFF101114.toInt(), 0xFF0A0B0E.toInt())); isClickable = true }
        root.addView(v, FrameLayout.LayoutParams(-1, -1)); lateinit var h: Handle
        val go = { v.animate().alpha(0f).setDuration(380).withEndAction { (v.parent as? ViewGroup)?.removeView(v); h.left() } }
        h = Handle({ go() }, { go() }, { v.parent != null }); v.setOnClickListener { h.ready() }; v.postDelayed({ h.ready() }, 4000); return h
    }

    /**
     * The reward: the little book opens, light rises from it and "+[n]" with [label] appears; [onEnd] when it has gone.
     * [sound]: the app's sound effects are on (the phone's silent mode is checked here as well).
     */
    fun reward(a: Activity, root: FrameLayout, n: Int, first: Boolean, label: String, sound: Boolean, dark: Boolean, onEnd: () -> Unit = {}) {
        val scene = LightBookScene(LightBookScene.Mode.REWARD, false, false)   // the timing the film was made with
        val host = FrameLayout(a).apply { isClickable = true; contentDescription = "+$n $label" }
        val texts = LinearLayout(a).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; alpha = 0f; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }
        val big = TextView(a).apply { text = "+$n"; setTextColor(0xFFFFF4E2.toInt()); setTextSize(TypedValue.COMPLEX_UNIT_SP, 54f); typeface = Typeface.create("sans-serif-light", Typeface.NORMAL); gravity = Gravity.CENTER
            setShadowLayer(dp(a, 18).toFloat(), 0f, 0f, 0x99FFC98A.toInt()) }
        val small = TextView(a).apply { text = label; setTextColor(0xE6FFF8EE.toInt()); setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f); letterSpacing = 0.03f; gravity = Gravity.CENTER; typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL) }
        texts.addView(big); texts.addView(small)
        var ended = false
        val end = { if (!ended) { ended = true; (host.parent as? ViewGroup)?.removeView(host); onEnd() } }
        if (reducedMotion(a)) {   // no motion: the words alone, fading in and out
            host.setBackgroundColor(0x99000000.toInt()); host.addView(texts, FrameLayout.LayoutParams(-2, -2, Gravity.CENTER)); root.addView(host, FrameLayout.LayoutParams(-1, -1))
            texts.animate().alpha(1f).setDuration(200).withEndAction { texts.animate().alpha(0f).setStartDelay(1200).setDuration(250).withEndAction { end() } }
            host.setOnClickListener { end() }; root.announceForAccessibility("+$n $label"); return
        }
        // the film of the little book on its dark stage (made ahead like the opening: smooth on every phone), the words over it
        val main = android.os.Handler(android.os.Looper.getMainLooper()); var snd: LightSound? = null; var sndGone = false
        if (sound) Thread { val s = LightSound.make(a, 0.38f); main.post { if (sndGone) s?.release() else snd = s } }.apply { priority = Thread.NORM_PRIORITY - 1 }.start()
        var player: android.media.MediaPlayer? = null; var leaving = false
        host.setBackgroundColor(FILM_BG); host.alpha = 0f
        val leave = { ms: Long -> if (!leaving) { leaving = true; main.removeCallbacksAndMessages(null); texts.animate().cancel(); host.animate().cancel()
            host.animate().alpha(0f).setDuration(ms).withEndAction { try { player?.release() } catch (_: Exception) { }; player = null; snd?.release(); snd = null; sndGone = true; end() } } }
        val tv = android.view.TextureView(a)
        tv.surfaceTextureListener = object : android.view.TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(st: android.graphics.SurfaceTexture, w: Int, hgt: Int) {
                try {
                    val mp = android.media.MediaPlayer(); player = mp
                    a.resources.openRawResourceFd(com.ahmetefe.lumen.R.raw.reward).use { fd -> mp.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length) }
                    mp.setSurface(android.view.Surface(st)); mp.setVolume(0f, 0f)
                    mp.setOnPreparedListener { p -> fit(tv, p.videoWidth, p.videoHeight); p.start(); host.animate().alpha(1f).setDuration(160)
                        for ((i, at) in floatArrayOf(scene.coverSound, scene.pageSound, scene.chimeSound).withIndex()) main.postDelayed({ if (!leaving && a.window.decorView.windowVisibility == android.view.View.VISIBLE) snd?.play(i) }, (at * 1000).toLong())
                        texts.scaleX = 0.86f; texts.scaleY = 0.86f
                        texts.animate().alpha(1f).scaleX(1f).scaleY(1f).setStartDelay((scene.textAt * 1000).toLong()).setDuration(360).setInterpolator(android.view.animation.DecelerateInterpolator(1.6f))
                        main.postDelayed({ host.performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.KEYBOARD_TAP) }, (scene.chimeSound * 1000).toLong()) }
                    mp.setOnCompletionListener { leave(300L) }
                    mp.setOnErrorListener { _, _, _ -> host.alpha = 1f; host.setBackgroundColor(0x99000000.toInt()); texts.animate().alpha(1f).setDuration(200); main.postDelayed({ leave(250L) }, 1400); true }
                    mp.prepareAsync()
                } catch (e: Exception) { host.alpha = 1f; host.setBackgroundColor(0x99000000.toInt()); texts.alpha = 1f; main.postDelayed({ leave(250L) }, 1400) }
            }
            override fun onSurfaceTextureSizeChanged(st: android.graphics.SurfaceTexture, w: Int, hgt: Int) { player?.let { fit(tv, it.videoWidth, it.videoHeight) } }
            override fun onSurfaceTextureDestroyed(st: android.graphics.SurfaceTexture): Boolean { try { player?.release() } catch (_: Exception) { }; player = null; return true }
            override fun onSurfaceTextureUpdated(st: android.graphics.SurfaceTexture) {}
        }
        host.addView(tv, FrameLayout.LayoutParams(-1, -1))
        host.addView(texts, FrameLayout.LayoutParams(-2, -2, Gravity.CENTER).apply { topMargin = (root.height * 0.20f).toInt() })
        root.addView(host, FrameLayout.LayoutParams(-1, -1))
        host.setOnClickListener { leave(220L) }
        main.postDelayed({ leave(250L) }, 4000)   // whatever happens, it leaves
        root.announceForAccessibility("+$n $label")
    }
    private fun dp(c: Context, v: Int) = (v * c.resources.displayMetrics.density + 0.5f).toInt()
}
