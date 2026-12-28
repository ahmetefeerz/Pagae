package com.ahmetefe.lumen.lightbook

import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.util.Log
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.widget.FrameLayout
import com.ahmetefe.lumen.R

/**
 * 4.5: the opening film, on a surface of its own.
 *
 * Until 4.4 the film was a TextureView: every picture of it had to pass through the app's window, and so through the main
 * thread, which is busy for one or two seconds while the web view and the library start. Pictures came late however good the
 * phone was. A SurfaceView hands the decoder's pictures straight to the system compositor, and the player lives on a thread
 * of its own, so nothing the app does while it starts can hold a picture back. The film need not wait for a calm moment any more.
 *
 * The film (tools/efai_universe/opening.js) ends in the darkness of the black hole's shadow, [DARK]. A veil of that colour
 * takes over from the last picture, the surface goes, and the veil lifts from the first screen of the app.
 */
internal class OpeningFilm(private val a: Activity, private val onEnd: () -> Unit, private val onFail: () -> Unit) {
    /** the film as large as it must be to cover the screen, centred: cropped, never stretched and never with a border */
    val view = object : FrameLayout(a) {
        override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
            super.onLayout(changed, l, t, r, b); val w = r - l; val h = b - t; if (w <= 0 || h <= 0) return
            val f = film ?: pick(w, h).also { film = it; thread { open(it) } }; val (fw, fh) = cover(w, h, f.w, f.h)
            surface.measure(MeasureSpec.makeMeasureSpec(fw, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(fh, MeasureSpec.EXACTLY))
            surface.layout((w - fw) / 2, (h - fh) / 2, (w - fw) / 2 + fw, (h - fh) / 2 + fh)
        }
    }
    private val surface = SurfaceView(a)
    private val veil = View(a).apply { setBackgroundColor(DARK) }
    private val main = Handler(Looper.getMainLooper())
    private val after = ArrayList<() -> Unit>()
    private val worker = HandlerThread("opening", Process.THREAD_PRIORITY_DISPLAY).apply { start() }
    private val hand = Handler(worker.looper)
    private val t0 = SystemClock.uptimeMillis()
    private var film: Film? = null
    // only touched on the worker
    private var player: MediaPlayer? = null; private var out: Surface? = null; private var prepared = false; private var started = false; private var closed = false

    init {
        view.setBackgroundColor(DARK); view.addView(surface, FrameLayout.LayoutParams(-1, -1)); view.addView(veil, FrameLayout.LayoutParams(-1, -1)); veil.visibility = View.GONE
        surface.holder.addCallback(object : SurfaceHolder.Callback {
            override fun surfaceCreated(h: SurfaceHolder) { val s = h.surface; thread { out = s; attach() } }
            override fun surfaceChanged(h: SurfaceHolder, f: Int, w: Int, hh: Int) {}
            /** the surface must not be drawn on once this returns */
            override fun surfaceDestroyed(h: SurfaceHolder) { val done = java.util.concurrent.CountDownLatch(1); if (hand.post { out = null; try { player?.setSurface(null) } catch (_: Exception) { }; done.countDown() }) try { done.await(300, java.util.concurrent.TimeUnit.MILLISECONDS) } catch (_: InterruptedException) { } }
        })
        // the screen's shape is known before the first layout: opening the file can start while the web view is still being made
        val m = a.resources.displayMetrics; film = pick(m.widthPixels, m.heightPixels).also { f -> thread { open(f) } }
    }
    private fun thread(f: () -> Unit) { hand.post { if (!closed) try { f() } catch (e: Exception) { Log.w(TAG, "opening film", e); main.post(onFail) } } }

    private fun open(f: Film) {
        val id = if (f.wide || strong(a, f)) f.id else R.raw.opening_small
        val mp = MediaPlayer(); player = mp; mp.setVolume(0f, 0f)
        a.resources.openRawResourceFd(id).use { fd -> mp.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length) }
        mp.setOnPreparedListener { prepared = true; thread { attach() } }
        mp.setOnCompletionListener { main.post { dark(); onEnd() } }
        mp.setOnErrorListener { _, what, extra -> Log.w(TAG, "opening film: $what $extra"); main.post(onFail); true }
        out?.let { mp.setSurface(it) }; mp.prepareAsync()
    }
    private fun attach() {
        val mp = player ?: return; val s = out ?: return; if (!s.isValid) return; mp.setSurface(s); if (!prepared || started) return
        started = true
        // 60 pictures a second: a 90 Hz screen would show them unevenly, so the system is asked for a rate they fit into
        if (Build.VERSION.SDK_INT >= 30) try { s.setFrameRate(60f, Surface.FRAME_RATE_COMPATIBILITY_FIXED_SOURCE) } catch (_: Exception) { }
        mp.start(); Log.d(TAG, "film starts " + (SystemClock.uptimeMillis() - t0) + " ms after the opening")
    }
    /** the film's last darkness, now part of the app's own window; the surface is not needed any more. It comes in a few pictures:
     *  not every decoder shows the film's dark as exactly the colour of the window, and a skipped film stops in the light */
    fun dark(then: () -> Unit = {}) {
        if (veil.visibility == View.VISIBLE) { if (surface.visibility == View.GONE) then() else after.add(then); return }
        after.add(then); veil.alpha = 0f; veil.visibility = View.VISIBLE
        veil.animate().alpha(1f).setDuration(130).withEndAction { surface.visibility = View.GONE; val l = after.toList(); after.clear(); l.forEach { it() } }
    }
    fun close() { if (hand.post { closed = true; try { player?.release() } catch (_: Exception) { }; player = null }) worker.quitSafely() }

    internal class Film(val id: Int, val w: Int, val h: Int) { val wide get() = w > h }
    companion object {
        private const val TAG = "PagaeLightBook"
        /** the colour the film begins and ends with, and the window behind it (AppTheme) */
        const val DARK = 0xFF0B0C10.toInt()
        internal val TALL = Film(R.raw.opening, 896, 1936)
        internal val WIDE = Film(R.raw.opening_wide, 1280, 752)
        /** the film that loses less at the edges */
        internal fun pick(w: Int, h: Int): Film = if (h.toFloat() / w >= 1.13f) TALL else WIDE
        internal fun cover(w: Int, h: Int, vw: Int, vh: Int): Pair<Int, Int> { val s = maxOf(w.toFloat() / vw, h.toFloat() / vh); return Pair(kotlin.math.ceil(vw * s).toInt(), kotlin.math.ceil(vh * s).toInt()) }
        /** can this phone's own decoder keep up with [f] at 60 pictures a second? If not, a small film at 30 is shown: even, instead of dropping pictures */
        private fun strong(c: Context, f: Film): Boolean = try {
            val low = (c.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).isLowRamDevice
            !low && MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.any { !it.isEncoder && MediaFormat.MIMETYPE_VIDEO_AVC in it.supportedTypes && hardware(it) && keepsUp(it, f) }
        } catch (_: Exception) { false }
        private fun hardware(i: MediaCodecInfo) = if (Build.VERSION.SDK_INT >= 29) i.isHardwareAccelerated else !i.name.startsWith("OMX.google.") && !i.name.startsWith("c2.android.")
        private fun keepsUp(i: MediaCodecInfo, f: Film): Boolean {
            val v = i.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).videoCapabilities ?: return false
            if (Build.VERSION.SDK_INT >= 29) v.supportedPerformancePoints?.let { l -> if (l.isNotEmpty()) return l.any { it.covers(MediaCodecInfo.VideoCapabilities.PerformancePoint(f.w, f.h, 60)) } }
            return v.areSizeAndRateSupported(f.w, f.h, 60.0)
        }
    }
}
