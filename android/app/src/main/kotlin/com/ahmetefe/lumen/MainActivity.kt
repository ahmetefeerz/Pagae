package com.ahmetefe.lumen

import com.ahmetefe.lumen.ads.Ads
import com.ahmetefe.lumen.lightbook.LightBook

import android.app.Activity
import android.app.ActivityManager
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.PowerManager
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.KeyEvent
import android.view.OrientationEventListener
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The app shell: one full-screen WebView that hosts the Pagae reader, plus everything the page cannot do by itself
 * (files from other apps, sharing, printing, speech, system bars, orientation, device facts, native PDF pages).
 * Kotlin since the K2 stage; behaviour is the Java shell's, line for line. Split by job: [FileIo] (files and cache),
 * [Speech] (read aloud), [PdfEngine] (native PDF pages), [Bridge] (what the page may call as window.LumenNative).
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var rootView: FrameLayout
    private lateinit var loader: WebViewAssetLoader
    private lateinit var files: FileIo
    private lateinit var speech: Speech
    private val ui = Handler(Looper.getMainLooper())

    @Volatile private var volKeys = false
    @Volatile private var immersive = false
    @Volatile private var userImmersive = false
    @Volatile private var safeStr = "0,0,0"          // top,left,right room for the camera cut-out in full screen, in CSS px
    @Volatile private var libBuf: StringBuilder? = null; @Volatile private var libId = ""
    @Volatile private var studyBuf: StringBuilder? = null; @Volatile private var studyId = ""
    @Volatile private var efaiBuf: StringBuilder? = null; @Volatile private var efaiId = ""
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var camUri: Uri? = null
    private var pendingSave: File? = null

    // physical orientation (0/90/180/270) seen by the sensor, and whether the rotate suggestion is showing
    private var devRot = 0
    private var hintOn = false
    private var oriL: OrientationEventListener? = null
    private val oriCheck = Runnable {
        val locked = !autoRotateOn()
        val wantLand = devRot == 90 || devRot == 270
        setHint(locked && wantLand != isLandscape())
    }

    private fun isLandscape() = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
    private fun autoRotateOn(): Boolean = try { Settings.System.getInt(contentResolver, Settings.System.ACCELEROMETER_ROTATION, 1) == 1 } catch (_: Exception) { true }
    private fun setHint(on: Boolean) {
        if (on == hintOn || !::web.isInitialized) return; hintOn = on
        web.evaluateJavascript("window.Lumen&&Lumen.rotHint&&Lumen.rotHint(" + (if (on) 1 else 0) + ")", null)
    }
    /** run a script in the page from any thread */
    // ---- how the phone leans, for the lamp in the book: read from the accelerometer here, because a WebView does not hand
    //      motion-sensor events to the page on every phone. Sent only while a book is open, only when the lean really changed.
    private var tiltWanted = false; private var tiltOn = false; private var tiltG = 999.0; private var tiltB = 999.0
    private val tiltL = object : android.hardware.SensorEventListener {
        override fun onSensorChanged(e: android.hardware.SensorEvent) {
            val ax = e.values[0].toDouble(); val ay = e.values[1].toDouble(); val az = e.values[2].toDouble()
            val g = Math.toDegrees(Math.atan2(-ax, Math.abs(az) + 1e-3)); val b = Math.toDegrees(Math.atan2(ay, az))          // the angles a browser would report
            if (Math.abs(g - tiltG) + Math.abs(b - tiltB) < 0.7) return; tiltG = g; tiltB = b
            if (::web.isInitialized) web.evaluateJavascript("window.Lumen&&Lumen.bookcover&&Lumen.bookcover.feed&&Lumen.bookcover.feed(" + String.format(java.util.Locale.US, "%.2f,%.2f", g, b) + ")", null)
        }
        override fun onAccuracyChanged(s: android.hardware.Sensor?, a: Int) {}
    }
    /** the turn of the phone for Efai's SPACE; asked for by the page, see MotionSensor */
    private val motion by lazy { MotionSensor(this) }
    /** the quiet sound of Efai's surroundings and the spoken question; both only tell the page what happens */
    private val guideAudio by lazy { SceneAudio(applicationContext, talk = true) { js("window.Lumen&&Lumen.efaiGuide&&Lumen.efaiGuide.hush('$it')") } }
    private val sceneAudio by lazy { SceneAudio(applicationContext) { js("window.Lumen&&Lumen.efaiSound&&Lumen.efaiSound.hush('$it')") } }
    private val voice by lazy { VoiceInput(this) { event, text -> js("window.Lumen&&Lumen._hear&&Lumen._hear('$event'," + JSONObject.quote(text) + ")") } }
    private var voiceLang: String? = null; private var voiceWanted = false /* the page still waits for it */
    private fun tiltApply() {
        val want = tiltWanted && !isFinishing; if (want == tiltOn) return
        val sm = getSystemService(SENSOR_SERVICE) as? android.hardware.SensorManager ?: return
        if (want) { val acc = sm.getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER) ?: return; tiltG = 999.0; tiltOn = sm.registerListener(tiltL, acc, android.hardware.SensorManager.SENSOR_DELAY_UI) }
        else { sm.unregisterListener(tiltL); tiltOn = false }
    }
    private val officeUp = java.util.concurrent.ConcurrentHashMap<String, Pair<java.io.File, java.io.OutputStream>>()
    private val pagesExec = java.util.concurrent.Executors.newSingleThreadExecutor()
    /** a file copied with officeBegin/officeChunk/officeEnd, or null for any other path */
    private fun officeCopy(path: String?): java.io.File? { val f = java.io.File(path ?: return null); val dir = java.io.File(cacheDir, "office")
        return if (f.isFile && f.parentFile?.canonicalPath == dir.canonicalPath && f.extension.lowercase() in setOf("docx", "xlsx", "pptx")) f else null }
    private fun langOrNull(lang: String?): String? { val l = (lang ?: "").take(12); return if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null }
    private var ocrSeq = 0; private val ocrJobs = java.util.concurrent.ConcurrentHashMap<String, java.util.concurrent.atomic.AtomicBoolean>(); private val ocrExec = java.util.concurrent.Executors.newSingleThreadExecutor()
    private val net by lazy { com.ahmetefe.lumen.net.Net { id, kind, data -> js("window.Lumen&&Lumen._net&&Lumen._net(${org.json.JSONObject.quote(id)},'$kind',${org.json.JSONObject.quote(data)})") } }
    private val secrets by lazy { com.ahmetefe.lumen.net.SecretStore(this) }
    private fun js(code: String) { runOnUiThread { if (::web.isInitialized) web.evaluateJavascript(code, null) } }

    /** a Save-as in progress survives the activity being recreated behind the system file dialog (low-memory phones) */
    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); pendingSave?.let { out.putString("pagae_save", it.path) } }

    /** this copy only passed its file on to the Pagae that is already there */
    private var passedOn = false

    /**
     * Pagae lives once, in its own task. Another app that opens a file would otherwise start a second Pagae inside its own task: twice the
     * memory, and two of them writing the same library. The file goes to the one that runs (onNewIntent), or starts the one there will be.
     * PREVIOUS_IS_TOP: this copy is on its way out and must not be given its own file back as the "single top".
     */
    private fun passOn(state: Bundle?): Boolean {
        if (state != null || isTaskRoot || intent == null || intent.getBooleanExtra(PASSED, false)) return false
        val i = Intent(intent).setClass(this, MainActivity::class.java).putExtra(PASSED, true)
        i.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_PREVIOUS_IS_TOP or (if (bringsFile(intent)) Intent.FLAG_GRANT_READ_URI_PERMISSION else 0)
        return try { startActivity(i); passedOn = true; finish(); true } catch (_: Exception) { false }   // the right to read could not be handed on: it opens here, as before
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        if (passOn(state)) return
        // edge to edge on every Android version (Android 15+ does it anyway): see-through bars, the page keeps clear of them in
        // applyInsets, and setBarColor() colours what shows behind them - no deprecated bar-colour calls
        androidx.core.view.WindowCompat.enableEdgeToEdge(window)
        files = FileIo(this)
        state?.getString("pagae_save")?.let { p -> val f = File(p); if (f.isFile && f.canonicalPath.startsWith(files.sharedDir.canonicalPath)) pendingSave = f }
        val root = FrameLayout(this); root.setBackgroundColor(BG)
        rootView = root; setContentView(root)
        // every new session opens with the film of the book and the black hole. It is asked for before the web view, which takes long
        // to make: the film's own thread opens it meanwhile. The page underneath loads and says when it can be shown
        withFile = state == null && bringsFile(intent)
        if (state == null && !withFile && LightBook.introOn(this)) intro = LightBook.intro(this, window.decorView as FrameLayout) { introShows = false; js("window.Lumen&&Lumen.onOpened&&Lumen.onOpened()") }
        introShows = intro != null && !LightBook.reducedMotion(this)
        web = WebView(this); web.setBackgroundColor(BG)
        root.addView(web, 0, FrameLayout.LayoutParams(-1, -1))

        oriL = object : OrientationEventListener(this) {
            override fun onOrientationChanged(deg: Int) {
                if (deg == ORIENTATION_UNKNOWN) return
                var b = -1; var r = 0
                while (r < 360) { var d = abs(deg - r); d = min(d, 360 - d); if (d < 30) b = r; r += 90 }
                if (b < 0 || b == devRot) return                     // between buckets: keep the last one (hysteresis)
                devRot = b; ui.removeCallbacks(oriCheck); ui.postDelayed(oriCheck, 450)
            }
        }
        // the cut-out mode (always on 30+, short edges on 28-29) is set by enableEdgeToEdge in onCreate
        // Android 15+ draws apps edge to edge: keep the page clear of the status bar, the navigation bar, the cutout and the keyboard
        root.setOnApplyWindowInsetsListener { v, insets -> applyInsets(v, insets) }
        root.post { root.requestApplyInsets() }
        if (Build.VERSION.SDK_INT >= 34) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, EdgeBack { y -> goBack(y) })
        else if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { goBack() }

        loader = WebViewAssetLoader.Builder()
            .setDomain(DOMAIN)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/incoming/", WebViewAssetLoader.InternalStoragePathHandler(this, files.incomingDir))
            .addPathHandler("/vault/", WebViewAssetLoader.InternalStoragePathHandler(this, com.ahmetefe.lumen.data.Store.booksDir(this)))   // 5.1: a checked second copy on its way back
            .addPathHandler("/opages/", WebViewAssetLoader.InternalStoragePathHandler(this, com.ahmetefe.lumen.office.OfficeRenditions.dir(this).apply { mkdirs() }))
            .build()

        web.settings.apply {
            javaScriptEnabled = true
            minimumFontSize = 1; minimumLogicalFontSize = 1       // the invisible text over a PDF page is often smaller than the default 8 px floor; clamping it shifts the selection
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
            mediaPlaybackRequiresUserGesture = false
            builtInZoomControls = false
            setSupportZoom(false)
        }
        web.webViewClient = object : WebViewClient() {
            /** the page's own process ended (the phone reclaimed its memory, or it crashed): the app must not go down with it.
             *  The page is started again a few times; nothing is lost, the library lives in the page's storage on disk. */
            @androidx.annotation.RequiresApi(26) override fun onRenderProcessGone(v: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                android.util.Log.w("Pagae", "web page process gone (crashed=${detail.didCrash()})")
                try { (v.parent as? android.view.ViewGroup)?.removeView(v); v.destroy() } catch (_: Exception) { }
                val now = System.currentTimeMillis(); if (now - goneAt > 120_000) gone = 0; goneAt = now
                // while a native screen (the 3D book, the viewer) is in front, the page waits: starting again closes what it has open
                if (++gone <= 3 && !isFinishing) { if (inFront) recreate() else restartPage = true }
                else { android.widget.Toast.makeText(this@MainActivity, R.string.web_gone, android.widget.Toast.LENGTH_LONG).show(); finish() }
                return true
            }
            override fun onPageFinished(v: WebView, url: String?) { ui.postDelayed({ intro?.ready() }, 1800) }   // a page that never says "ready" does not keep the light up
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                // only our own pages may load inside the app; the LumenNative bridge must never be reachable by another site
                val u = r.url
                if (u != null && u.scheme == "https" && u.host == DOMAIN) return false
                openExternal(u); return true
            }
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
                PdfEngine.serve(r.url)?.let { return it }                 // native page pixels
                val res = loader.shouldInterceptRequest(r.url)
                if (res != null && r.url.path?.endsWith(".mjs") == true) res.mimeType = "text/javascript"
                return res
            }
        }
        speech = Speech(this) { ev, id -> ttsEvent(ev, id) }
        PdfEngine.ensure(this)   // started once per process (PagaeApp); a new page must not close what a native screen has open
        web.addJavascriptInterface(PdfEngine.Bridge(), "PagaePdf")
        web.addJavascriptInterface(Bridge(), "LumenNative")
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean = showChooser(cb, p)
            // 2.1: the notebook's voice recording. Only the microphone, only for Pagae's own page, and the system asks the user
            // the first time (RECORD_AUDIO). Anything else a page might ask for (camera, MIDI, protected media) is refused.
            override fun onPermissionRequest(req: PermissionRequest) { runOnUiThread { micRequest(req) } }
            override fun onPermissionRequestCanceled(req: PermissionRequest) { if (micPending === req) micPending = null }
        }
        handleIntent(intent, true)
    }

    private fun applyInsets(v: View, insets: WindowInsets): WindowInsets {
        var l: Int; var t: Int; var r: Int; var b: Int
        if (Build.VERSION.SDK_INT >= 30) {
            // full screen: ignore the notch so no black strip is left where the status bar was
            val bars = insets.getInsets(if (immersive) WindowInsets.Type.systemBars() else (WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()))
            val ime = insets.getInsets(WindowInsets.Type.ime())
            l = bars.left; t = bars.top; r = bars.right; b = max(bars.bottom, ime.bottom)
        } else {
            @Suppress("DEPRECATION") run { l = insets.systemWindowInsetLeft; t = insets.systemWindowInsetTop; r = insets.systemWindowInsetRight; b = insets.systemWindowInsetBottom }
        }
        if (t == 0 && !immersive && Build.VERSION.SDK_INT >= 35) {
            @Suppress("DiscouragedApi", "InternalInsetResource") val id = resources.getIdentifier("status_bar_height", "dimen", "android")
            if (id > 0) t = resources.getDimensionPixelSize(id)
        }
        v.setPadding(l, t, r, b)
        // in full screen the page runs under the camera cut-out: tell the UI how much room the buttons must leave (in CSS px)
        var cl = 0; var ct = 0; var cr = 0
        if (immersive && Build.VERSION.SDK_INT >= 28) insets.displayCutout?.let { dc -> cl = dc.safeInsetLeft; ct = dc.safeInsetTop; cr = dc.safeInsetRight }
        val dn = resources.displayMetrics.density
        val sf = "" + (ct / dn).roundToInt() + "," + (cl / dn).roundToInt() + "," + (cr / dn).roundToInt()
        if (sf != safeStr) { safeStr = sf; if (::web.isInitialized) web.post { web.evaluateJavascript("window.Lumen&&Lumen.safe&&Lumen.safe('$sf')", null) } }
        return if (Build.VERSION.SDK_INT >= 30) WindowInsets.CONSUMED else insets
    }

    // ---- what the page may call: window.LumenNative -----------------------------------------------------------------

    inner class Bridge {
        // ---- ads: a rewarded video for Efai questions, the library banner, the reader's ad choices (Ads.kt) ----
        @JavascriptInterface fun adsRewarded(tok: String?, uid: String?): Boolean {
            if (tok == null || !AD_TOK.matches(tok) || uid == null || !AD_UID.matches(uid)) return false
            runOnUiThread { Ads.showRewarded(this@MainActivity, uid) { s -> js("window.Lumen&&Lumen.ads&&Lumen.ads._done('$tok','$s')") } }
            return true
        }
        @JavascriptInterface fun adsBanner(on: Boolean, bottom: Int, left: Int) {
            runOnUiThread {
                val b = banner ?: Ads.Banner(this@MainActivity, rootView) { h -> js("window.Lumen&&Lumen.adsBannerSize&&Lumen.adsBannerSize($h)") }.also { banner = it }
                if (on && inFront) b.show(bottom.coerceIn(0, 4000), left.coerceIn(0, 4000)) else b.hide()
                if (on) Ads.preload(this@MainActivity)   // the Efai reward then starts without a wait
            }
        }
        @JavascriptInterface fun adsPersonal(v: Int): Boolean { if (v == 0 || v == 1) Ads.setPersonal(this@MainActivity, v == 1); return Ads.personal(this@MainActivity) }
        @JavascriptInterface fun adsPrivacyNeeded(): Boolean = Ads.privacyNeeded()
        /** false while this build shows no ads (1.8: test ad units are off) - the page then hides every ad-related line */
        @JavascriptInterface fun adsOn(): Boolean = Ads.on
        @JavascriptInterface fun adsPrivacy() { runOnUiThread { Ads.privacy(this@MainActivity) } }
        // ---- tips through Google Play (Tips.kt) ----
        @JavascriptInterface fun tipList(): Boolean { runOnUiThread { com.ahmetefe.lumen.ads.Tips.list(this@MainActivity) { j -> js("window.Lumen&&Lumen.support&&Lumen.support._tips(" + JSONObject.quote(j) + ")") } }; return true }
        @JavascriptInterface fun tipBuy(id: String?) {
            val pid = id ?: return; if (pid !in com.ahmetefe.lumen.ads.Tips.IDS) return
            runOnUiThread { com.ahmetefe.lumen.ads.Tips.buy(this@MainActivity, pid) { st -> js("window.Lumen&&Lumen.support&&Lumen.support._tipDone('$st')") } }
        }
        // ---- the little book: the opening light and the reward (lightbook/) ----
        @JavascriptInterface fun appReady() { runOnUiThread { intro?.ready() } }
        /** is the opening film still in front of the page? Then the first screen waits with its own entrance (Lumen.onOpened) */
        @JavascriptInterface fun openingShows(): Boolean = introShows
        /** the app was started by opening or sharing a file: that file is what the reader wants to see, so nothing else comes first */
        @JavascriptInterface fun openedWithFile(): Boolean = withFile
        /** the opening light: [anim] 1/0 sets it, -1 asks ([sound] is kept for older pages; the opening has no sound) */
        @JavascriptInterface fun introPrefs(anim: Int, @Suppress("UNUSED_PARAMETER") sound: Int): String {
            val c = this@MainActivity
            if (anim == 0 || anim == 1) LightBook.setIntro(c, anim == 1)
            return JSONObject().put("anim", LightBook.introOn(c)).put("sound", false).toString()
        }
        /** questions the server has added: [n] of them, [first] the first reward; [sound] the app's sound effects are on */
        @JavascriptInterface fun rewardPlay(n: Int, first: Int, label: String?, sound: Int) {
            val words = (label ?: "").take(60); if (n !in 1..100) return
            runOnUiThread { if (!isFinishing) LightBook.reward(this@MainActivity, rootView, n, first == 1, words, sound == 1, true) { js("window.Lumen&&Lumen.creditsRewardShown&&Lumen.creditsRewardShown()") } }
        }

        /** requests of the page to Pagae's own servers (see net/Net.kt); answers arrive through Lumen._net */
        @JavascriptInterface fun netOpen(id: String?, base: String?, path: String?, method: String?, headers: String?, body: String?): Boolean =
            net.open(id ?: "", base ?: "", path ?: "", method ?: "GET", headers ?: "", body ?: "")
        @JavascriptInterface fun netCancel(id: String?) { net.cancel(id ?: return) }
        /** the session of the member's account, encrypted with a key of the phone's key store (net/SecretStore.kt) */
        @JavascriptInterface fun secretGet(name: String?): String = secrets.get(name ?: "")
        @JavascriptInterface fun secretSet(name: String?, value: String?): Boolean = secrets.set(name ?: "", value ?: "")
        /** the phone's own speech recogniser; the words come back through Lumen._voice */
        @JavascriptInterface fun voiceAsk(lang: String?) {
            val i = Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            if (!lang.isNullOrEmpty() && lang.length < 12) i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, lang)
            runOnUiThread { try { startActivityForResult(i, REQ_VOICE) } catch (_: Exception) { js("Lumen.app&&Lumen.app.toast(Lumen.i18n.t('This phone has no speech recognition.'))") } }
        }
        /** a spoken question without leaving the page (VoiceInput.kt). False: this phone has no such service, the page then uses voiceAsk */
        @JavascriptInterface fun voiceStart(lang: String?): Boolean {
            if (!voice.has()) return false
            runOnUiThread {
                voiceLang = lang; voiceWanted = true
                if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) voiceGo()
                else requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), REQ_HEAR)
            }
            return true
        }
        @JavascriptInterface fun voiceFinish() { runOnUiThread { voice.finish() } }
        @JavascriptInterface fun voiceStop() { runOnUiThread { voiceWanted = false; voice.stop() } }
        /** may Efai's surroundings be heard now? (SceneAudio.kt); why they have to stop later comes through Lumen.efaiSound.hush */
        @JavascriptInterface fun sceneSoundStart(): Boolean = inFront && sceneAudio.start()
        @JavascriptInterface fun sceneSoundStop() = sceneAudio.release()
        @JavascriptInterface fun openUrl(url: String?) { if (url == null) return; runOnUiThread { try { openExternal(Uri.parse(url)) } catch (_: Exception) { } } }

        /** big files arrive in base64 chunks (a single huge string would need 3-4x the file size in memory) */
        @JavascriptInterface fun fileBegin(name: String?): String = try {
            files.beginShared(name ?: "")
        } catch (_: Exception) { "" }

        /** bytes the outgoing file holds so far: the page compares it with what it sent before finishing */
        @JavascriptInterface fun fileSize(id: String?): Double = files.sharedFile(id)?.length()?.toDouble() ?: -1.0

        @JavascriptInterface fun fileChunk(id: String?, b64: String?): Boolean {
            val f = files.sharedFile(id) ?: return false; if (b64 == null) return false
            return try { FileOutputStream(f, true).use { it.write(Base64.decode(b64, Base64.DEFAULT)) }; true } catch (_: Exception) { false }
        }

        /** action: share | print | save */
        @JavascriptInterface fun fileEnd(id: String?, mimeType: String?, action: String?) {
            val f = files.sharedFile(id) ?: return; val mime = mimeType ?: "application/octet-stream"
            if (f.length() <= 0L) { f.delete(); js("Lumen.app&&Lumen.app.toast(Lumen.i18n.t('The file came out empty, so it was not shared. Try again.','Dosya boş çıktığı için paylaşılmadı. Yeniden dene.'))"); return }
            runOnUiThread {
                try {
                    when (action) {
                        "print" -> printPdf(f)
                        "save" -> { pendingSave = f; startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply { addCategory(Intent.CATEGORY_OPENABLE); type = mime; putExtra(Intent.EXTRA_TITLE, f.name) }, REQ_SAVE) }
                        // 2.0: straight into Download/Pagae (no dialog); the toast says where. Older phones (or a failure) get "Save as"
                        "download" -> Thread {
                            val where = files.saveToDownloads(f, f.name, mime)
                            if (where != null) js("Lumen.app&&Lumen.app.toast(Lumen.i18n.t(" + JSONObject.quote("Saved to $where") + "),5000)")
                            else runOnUiThread { try { pendingSave = f; startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply { addCategory(Intent.CATEGORY_OPENABLE); type = mime; putExtra(Intent.EXTRA_TITLE, f.name) }, REQ_SAVE) } catch (_: Exception) { } }
                        }.start()
                        // 2.0: "Open in another app" - every app that shows this kind of file, read-only
                        "open" -> try { startActivity(files.viewIntent(f, mime)) } catch (_: android.content.ActivityNotFoundException) { js("Lumen.app&&Lumen.app.toast(Lumen.i18n.t('No app on this phone can open this file.'),4000)") }
                        else -> startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type = mime; putExtra(Intent.EXTRA_STREAM, files.shareUri(f)); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION) }, f.name))
                    }
                } catch (e: Exception) { js("Lumen.app&&Lumen.app.toast('Could not finish: '+" + JSONObject.quote(e.message.toString()) + ")") }
            }
        }

        /** several files made with fileBegin/fileChunk, shared together (an album's photos); ids as a JSON array */
        @JavascriptInterface fun filesEnd(ids: String?, mimeType: String?) {
            val list = try { org.json.JSONArray(ids ?: "[]") } catch (_: Exception) { return }
            val uris = ArrayList<Uri>(); for (k in 0 until minOf(list.length(), 500)) { val f = files.sharedFile(list.optString(k)) ?: continue; uris.add(files.shareUri(f)) }
            if (uris.isEmpty()) return
            val mime = mimeType?.takeIf { Regex("[a-z*]+/[a-z0-9.+*-]+").matches(it) } ?: "*/*"
            runOnUiThread {
                try {
                    val send = if (uris.size == 1) Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris[0])
                        else Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
                    send.type = mime; send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    // the receiving app needs read access to every stream, not only the first: a ClipData carries the grant for all
                    send.clipData = android.content.ClipData.newRawUri("", uris[0]).apply { for (k in 1 until uris.size) addItem(android.content.ClipData.Item(uris[k])) }
                    startActivity(Intent.createChooser(send, null))
                } catch (e: Exception) { js("Lumen.app&&Lumen.app.toast('Could not finish: '+" + JSONObject.quote(e.message.toString()) + ")") }
            }
        }

        @JavascriptInterface fun shareFile(name: String?, mime: String?, b64: String?) {
            if (name == null || b64 == null) return
            try {
                val f = File(files.sharedDir, FileIo.safeName(name))
                FileOutputStream(f).use { it.write(Base64.decode(b64, Base64.DEFAULT)) }
                runOnUiThread {
                    try { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type = mime; putExtra(Intent.EXTRA_STREAM, files.shareUri(f)); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION) }, name)) } catch (_: Exception) { }
                }
            } catch (_: Exception) { /* sharing is best effort */ }
        }

        @JavascriptInterface fun shareText(title: String?, text: String?) {
            runOnUiThread { try { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_SUBJECT, title); putExtra(Intent.EXTRA_TEXT, text) }, title)) } catch (_: Exception) { } }
        }

        @JavascriptInterface fun getSafe(): String = safeStr

        /** the colours the user picked in the web app ({kind, id, hex}); every native screen uses them from now on */
        @JavascriptInterface fun setSkin(json: String?) { if (json == null || json.length > 300) return
            try { com.ahmetefe.lumen.ui.Skin.save(this@MainActivity, JSONObject(json)) } catch (_: Exception) { } }

        @JavascriptInterface fun setBarColor(hex: String?, light: Boolean) {
            runOnUiThread {
                try {
                    val c = Color.parseColor(hex)
                    rootView.setBackgroundColor(c); web.setBackgroundColor(c)
                    if (Build.VERSION.SDK_INT >= 30) {
                        val m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                        window.insetsController?.setSystemBarsAppearance(if (light) m else 0, m)
                    } else {
                        @Suppress("DEPRECATION") run { val f = window.decorView.systemUiVisibility; window.decorView.systemUiVisibility = if (light) (f or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) else (f and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv()) }
                    }
                } catch (_: Exception) { /* ignore bad colour */ }
            }
        }

        /** page turning with the volume keys (only while a book is open and the setting is on) */
        @JavascriptInterface fun setVolKeys(on: Boolean) { volKeys = on }

        /** facts the page cannot see by itself (real RAM, refresh rate, heat); used to pick and to diagnose graphics quality */
        @JavascriptInterface fun deviceInfo(): String = try {
            val o = JSONObject()
            o.put("maker", Build.MANUFACTURER); o.put("model", Build.MODEL); o.put("release", Build.VERSION.RELEASE); o.put("sdk", Build.VERSION.SDK_INT)
            (getSystemService(ACTIVITY_SERVICE) as? ActivityManager)?.let { am ->
                val mi = ActivityManager.MemoryInfo(); am.getMemoryInfo(mi)
                o.put("ramMb", mi.totalMem / 1048576L); o.put("availMb", mi.availMem / 1048576L); o.put("lowRam", am.isLowRamDevice)
            }
            try { @Suppress("DEPRECATION") windowManager.defaultDisplay?.let { o.put("hz", it.refreshRate.toDouble()) } } catch (_: Exception) { }
            if (Build.VERSION.SDK_INT >= 29) (getSystemService(POWER_SERVICE) as? PowerManager)?.let { pm -> o.put("thermal", pm.currentThermalStatus); o.put("saver", pm.isPowerSaveMode) }
            o.toString()
        } catch (_: Exception) { "{}" }

        @JavascriptInterface fun openDefaultApps() {
            runOnUiThread {
                try { startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)); return@runOnUiThread } catch (_: Exception) { }
                try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) } catch (_: Exception) { }
            }
        }

        @JavascriptInterface fun adsReady(): Boolean = false          // no ad SDK in this build
        @JavascriptInterface fun showRewardedAd() { /* an ad SDK would go here; report via Lumen.ads._done(bool) */ }

        /** "locked,landscape" - locked is 1 when the phone's auto-rotate is off */
        @JavascriptInterface fun rotState(): String = (if (autoRotateOn()) "0" else "1") + "," + (if (isLandscape()) "1" else "0")

        /** Only used while the phone's auto-rotate is locked: turns the screen to match how the phone is held (like Android's own rotate suggestion). */
        @JavascriptInterface fun rotate() {
            runOnUiThread {
                if (autoRotateOn()) { requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED; return@runOnUiThread }
                requestedOrientation = when (devRot) { 90 -> ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE; 270 -> ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE; else -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT }
                setHint(false)
            }
        }

        @JavascriptInterface fun setImmersive(on: Boolean) { userImmersive = on; runOnUiThread { applyImmersive() } }
        /** starts / stops sending the phone's lean to the page (Lumen.bookcover.feed); returns false when the phone has no accelerometer */
        @JavascriptInterface fun tilt(on: Boolean): Boolean { val has = (getSystemService(SENSOR_SERVICE) as? android.hardware.SensorManager)?.getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER) != null; runOnUiThread { tiltWanted = on; tiltApply() }; return has }
        /** looking around in Efai's SPACE by turning the phone: whether it can, start, stop, and the newest attitude "x,y,z,w" */
        @JavascriptInterface fun motionHas(): Boolean = motion.has()
        @JavascriptInterface fun motionStart(): Boolean = motion.start()
        @JavascriptInterface fun motionStop() = motion.stop()
        @JavascriptInterface fun motionRead(): String = motion.read()
        /** one soft tick or thud (0 or 1); needs no permission and follows the touch setting of the phone */
        @JavascriptInterface fun tick(kind: Int) { runOnUiThread { web.performHapticFeedback(if (kind == 1) android.view.HapticFeedbackConstants.LONG_PRESS else android.view.HapticFeedbackConstants.CLOCK_TICK) } }
        /** keeps the back gesture off the outer edge of the open 3D book between two heights (dp from the top); 0, 0 gives the edges back */
        @JavascriptInterface fun edgeGuard(top: Int, bottom: Int) { runOnUiThread {
            if (Build.VERSION.SDK_INT < 29) return@runOnUiThread; val d = resources.displayMetrics.density; val w = (32 * d).toInt(); val t = (top.coerceIn(0, 10000) * d).toInt(); val b = (bottom.coerceIn(0, 10000) * d).toInt()
            web.systemGestureExclusionRects = if (b <= t) emptyList() else listOf(android.graphics.Rect(0, t, w, b), android.graphics.Rect(web.width - w, t, web.width, b))
        } }
        @JavascriptInterface fun keepAwake(on: Boolean) { runOnUiThread { if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) } }

        /** opens the native (Kotlin + OpenGL ES) book preview for a document the native PDF engine has open */
        /** opens the native (Kotlin + OpenGL ES) book for a document the native PDF engine has open. [look] is the reader's current look as JSON (or a bare quality name). */
        /** the reader's highlights and drawings for the next native book (a JSON list; see BookAnnots.kt); call before nativeBook */
        @JavascriptInterface fun nativeBookMarks(json: String?): Boolean { com.ahmetefe.lumen.book.BookActivity.pendingMarks = if (json != null && json.length <= 3_000_000) json else null; return true }
        /** the room picture of the reader's theme for the next native book: a JPEG or PNG data URL (downscaled by the web app), [dim] 0..0.9; call before nativeBook */
        @JavascriptInterface fun nativeBookBg(dataUrl: String?, dim: Double): Boolean {
            com.ahmetefe.lumen.book.BookActivity.pendingBg = null
            if (dataUrl == null || dataUrl.length > 4_000_000) return false
            val m = Regex("^data:image/(jpeg|png|webp);base64,").find(dataUrl) ?: return false
            return try {
                val bytes = android.util.Base64.decode(dataUrl.substring(m.range.last + 1), android.util.Base64.DEFAULT)
                val o = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }; android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
                if (o.outWidth <= 0 || o.outHeight <= 0 || o.outWidth.toLong() * o.outHeight > 8_000_000L) return false
                var sample = 1; while (maxOf(o.outWidth, o.outHeight) / sample > 2048) sample *= 2
                val b = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }) ?: return false
                com.ahmetefe.lumen.book.BookActivity.pendingBg = b; com.ahmetefe.lumen.book.BookActivity.pendingBgDim = (if (dim.isFinite()) dim else 0.3).coerceIn(0.0, 0.9); true
            } catch (_: Throwable) { false }
        }
        /** what the native book of [id] left behind when the app was ended while it was open: {page, ops}, or ""; taken = true lets it go */
        @JavascriptInterface fun nativeBookPending(id: String?, taken: Boolean): String {
            if (id.isNullOrEmpty()) return ""; val f = com.ahmetefe.lumen.book.BookActivity.keptFile(this@MainActivity, id)
            return try { if (taken) { f.delete(); "" } else if (f.isFile && f.length() < 4_000_000) f.readText() else "" } catch (_: Exception) { "" }
        }
        /** the library has taken the edited Office file in: the draft that stood in for it can go, unless a newer one is there */
        @JavascriptInterface fun officeSaved(id: String?, name: String?) { if (!id.isNullOrEmpty() && !name.isNullOrEmpty()) com.ahmetefe.lumen.ui.OfficeStudioActivity.dropDraft(this@MainActivity, id, name) }
        @JavascriptInterface fun nativeBook(doc: String?, page: Int, look: String?): Boolean {
            if (doc == null || PdfEngine.pageSizes(doc) == null) return false
            val l = (look ?: "").take(4000); val lang = try { org.json.JSONObject(l).optString("lang") } catch (_: Exception) { "" }
            com.ahmetefe.lumen.book.BookActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(lang)) lang else null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.book.BookActivity::class.java).putExtra("doc", doc).putExtra("page", page).putExtra("look", l), REQ_BOOK) } catch (_: Exception) { } }
            return true
        }
        // the library list for the native library screen: sent in pieces, stored in the native database (titles, progress, small covers)
        @JavascriptInterface fun libBegin(): String { libBuf = StringBuilder(); libId = java.util.UUID.randomUUID().toString(); return libId }
        @JavascriptInterface fun libChunk(id: String?, part: String?): Boolean { val b = libBuf; if (b == null || id != libId || part == null || b.length + part.length > 8_000_000) { libBuf = null; return false }; b.append(part); return true }
        @JavascriptInterface fun libEnd(id: String?): Int { val b = libBuf; libBuf = null; if (b == null || id != libId) return -1; return com.ahmetefe.lumen.data.LibraryStore.replace(applicationContext, b.toString()) }
        @JavascriptInterface fun nativeLibrary(lang: String?): Boolean {
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.LibraryActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.LibraryActivity::class.java), REQ_LIB) } catch (_: Exception) { } }
            return true
        }
        // the study decks for the native study screen: sent in pieces (a heavily used deck is large), then the screen opens
        @JavascriptInterface fun studyBegin(): String { studyBuf = StringBuilder(); studyId = java.util.UUID.randomUUID().toString(); return studyId }
        @JavascriptInterface fun studyChunk(id: String?, part: String?): Boolean { val b = studyBuf; if (b == null || id != studyId || part == null || b.length + part.length > 24_000_000) { studyBuf = null; return false }; b.append(part); return true }
        @JavascriptInterface fun nativeStudy(id: String?, book: String?, lang: String?): Boolean {
            val b = studyBuf; studyBuf = null; if (b == null || id != studyId) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.StudyActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.StudyActivity.pendingDecks = b.toString(); com.ahmetefe.lumen.ui.StudyActivity.pendingBook = book?.take(120)
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.StudyActivity::class.java), REQ_STUDY) } catch (_: Exception) { } }
            return true
        }
        /** what the native study screen changed, in pieces of [size] characters ("" when there is nothing more) */
        @JavascriptInterface fun studyTake(offset: Int, size: Int): String { val s = com.ahmetefe.lumen.ui.StudyActivity.stash ?: return ""; if (offset < 0 || offset >= s.length) { com.ahmetefe.lumen.ui.StudyActivity.stash = null; return "" }; return s.substring(offset, minOf(s.length, offset + size.coerceIn(1000, 400_000))) }
        // the book's text and the conversation for the native Efai screen: sent in pieces (a long book is large), then the screen opens
        @JavascriptInterface fun efaiBegin(): String { efaiBuf = StringBuilder(); efaiId = java.util.UUID.randomUUID().toString(); return efaiId }
        @JavascriptInterface fun efaiChunk(id: String?, part: String?): Boolean { val b = efaiBuf; if (b == null || id != efaiId || part == null || b.length + part.length > 40_000_000) { efaiBuf = null; return false }; b.append(part); return true }
        @JavascriptInterface fun nativeEfai(id: String?, lang: String?): Boolean {
            val b = efaiBuf; efaiBuf = null; if (b == null || id != efaiId) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.EfaiActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.EfaiActivity.pendingData = b.toString(); com.ahmetefe.lumen.ui.EfaiActivity.stash = null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.EfaiActivity::class.java), REQ_EFAI) } catch (_: Exception) { } }
            return true
        }
        /** what the native Efai screen handed back (the new conversation, the reader's cloud choice, a page to go to), once */
        @JavascriptInterface fun efaiTake(): String { val s = com.ahmetefe.lumen.ui.EfaiActivity.stash ?: return ""; com.ahmetefe.lumen.ui.EfaiActivity.stash = null; return s }
        /** opens the native PDF tools for a document the native PDF engine has open: {doc, title, marks, colors, tool} (see ui/ToolsActivity.kt) */
        @JavascriptInterface fun nativeTools(data: String?, lang: String?): Boolean {
            if (data == null || data.length > 6_000_000) return false
            val doc = try { org.json.JSONObject(data).optString("doc") } catch (_: Exception) { "" }; if (PdfEngine.fileOf(doc) == null) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.ToolsActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.ToolsActivity.pendingData = data; com.ahmetefe.lumen.ui.ToolsActivity.stash = null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.ToolsActivity::class.java), REQ_TOOLS) } catch (_: Exception) { } }
            return true
        }
        /** opens the native PDF viewer on a book the PDF engine has open ([data]: doc, title, page) */
        @JavascriptInterface fun nativeViewer(data: String?, lang: String?): Boolean {
            if (data == null || data.length > 8_000_000) return false
            val doc = try { org.json.JSONObject(data).optString("doc") } catch (_: Exception) { "" }; if (PdfEngine.pageSizes(doc).isNullOrEmpty()) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.ViewerActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.ViewerActivity.pendingData = data; com.ahmetefe.lumen.ui.ViewerActivity.stash = null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.ViewerActivity::class.java), REQ_VIEW) } catch (_: Exception) { } }
            return true
        }
        // ---- v60: what the native home screen of v58/v59 changed goes back to the web app once (data/HandBack.kt, web/js/handback.js)
        @JavascriptInterface fun hbWanted(): Boolean = com.ahmetefe.lumen.data.HandBack.wanted(this@MainActivity)
        @JavascriptInterface fun hbManifest(): String = com.ahmetefe.lumen.data.HandBack.manifest(this@MainActivity)
        @JavascriptInterface fun hbKv(key: String?): String? = com.ahmetefe.lumen.data.HandBack.kv(this@MainActivity, key ?: "")
        @JavascriptInterface fun hbFile(id: String?, offset: Double, len: Int): String? = com.ahmetefe.lumen.data.HandBack.file(this@MainActivity, id ?: "", offset.toLong(), len)
        @JavascriptInterface fun hbDone(ok: Boolean) { if (ok) com.ahmetefe.lumen.data.Store.markHandedBack(this@MainActivity) }
        // ---- 5.1: the second copy of the library (data/Vault.kt, web/js/vault.js)
        private val vtBuf = StringBuilder(); private var vtKey = ""
        @JavascriptInterface fun vtState(): String = com.ahmetefe.lumen.data.Vault.state(applicationContext)
        @JavascriptInterface fun vtText(key: String?, part: String?, first: Boolean, hash: String?): Boolean {
            if (key == null || part == null) return false; if (first) { vtBuf.setLength(0); vtKey = key } else if (key != vtKey) return false
            if (vtBuf.length + part.length > 40_000_000) { vtBuf.setLength(0); vtKey = ""; return false }; vtBuf.append(part); if (hash == null) return true
            val v = vtBuf.toString(); vtBuf.setLength(0); vtBuf.trimToSize(); vtKey = ""; return com.ahmetefe.lumen.data.Vault.put(applicationContext, key, v, hash)
        }
        @JavascriptInterface fun vtDel(key: String?) = com.ahmetefe.lumen.data.Vault.del(applicationContext, key ?: "")
        @JavascriptInterface fun vtGet(key: String?): String? = com.ahmetefe.lumen.data.Vault.value(applicationContext, key ?: "")
        @JavascriptInterface fun vtUrl(id: String?): String { val n = com.ahmetefe.lumen.data.Vault.checked(applicationContext, id ?: ""); return if (n.isEmpty()) "" else "/vault/$n" }
        @JavascriptInterface fun vtSha(id: String?): String = com.ahmetefe.lumen.data.Vault.sha(applicationContext, id ?: "")
        @JavascriptInterface fun vtPiece(id: String?, b64: String?, offset: Double, total: Double): Int = try { com.ahmetefe.lumen.data.Vault.piece(applicationContext, id ?: "", android.util.Base64.decode(b64 ?: "", android.util.Base64.DEFAULT), offset.toLong(), total.toLong()) } catch (_: IllegalArgumentException) { 0 }

        /** opens the native welcome (four pages), or the full tour when the language ends in "-x-full" */
        @JavascriptInterface fun nativeTour(lang: String?): Boolean {
            val full = (lang ?: "").endsWith("-x-full"); val l = (lang ?: "").removeSuffix("-x-full").take(12); com.ahmetefe.lumen.ui.TourActivity.full = full; com.ahmetefe.lumen.ui.TourActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null; com.ahmetefe.lumen.ui.TourActivity.stash = null
            // the welcome tour comes after the opening light, never under or over it
            runOnUiThread { val go = { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.TourActivity::class.java), REQ_TOUR) } catch (_: Exception) { } }; intro?.onGone(go) ?: go() }
            return true
        }
        /** opens the native compare / concept map screen ([data]: mode, a: {doc, title}, b: {doc, title}, ov) on books the PDF engine has open */
        @JavascriptInterface fun nativeInsight(data: String?, lang: String?): Boolean {
            if (data == null || data.length > 200_000) return false
            val o = try { org.json.JSONObject(data) } catch (_: Exception) { return false }
            if (PdfEngine.pageSizes(o.optJSONObject("a")?.optString("doc").orEmpty()).isNullOrEmpty()) return false
            if (o.optString("mode") == "compare" && PdfEngine.pageSizes(o.optJSONObject("b")?.optString("doc").orEmpty()).isNullOrEmpty()) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.InsightActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.InsightActivity.pendingData = data; com.ahmetefe.lumen.ui.InsightActivity.stash = null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.InsightActivity::class.java), REQ_INSIGHT) } catch (_: Exception) { } }
            return true
        }
        /** an Office file copied over in pieces (base64), for the native viewer: begin(type) -> id, chunk, end(id, size) -> its path */
        @JavascriptInterface fun officeBegin(type: String?): String {
            if (type !in setOf("docx", "xlsx", "pptx")) return ""; val dir = java.io.File(cacheDir, "office").apply { mkdirs() }
            dir.listFiles()?.forEach { if (System.currentTimeMillis() - it.lastModified() > 6 * 3600_000L) it.delete() }     // old copies
            val id = "of" + java.util.UUID.randomUUID().toString().replace("-", "").take(16); val f = java.io.File(dir, "$id.$type")
            return try { officeUp[id] = f to f.outputStream(); id } catch (_: Exception) { "" }
        }
        @JavascriptInterface fun officeChunk(id: String?, b64: String?): Boolean {
            val (f, out) = officeUp[id ?: return false] ?: return false
            return try { val b = android.util.Base64.decode(b64 ?: "", android.util.Base64.DEFAULT); if (f.length() + b.size > 300L shl 20) { out.close(); f.delete(); officeUp.remove(id); false } else { out.write(b); true } } catch (_: Exception) { false }
        }
        @JavascriptInterface fun officeEnd(id: String?, size: Double): String {
            val (f, out) = officeUp.remove(id ?: return "") ?: return ""; try { out.close() } catch (_: Exception) { }
            return if (f.length() == size.toLong() && f.length() > 0) f.path else { f.delete(); "" }
        }
        /** opens the native Office viewer on a file copied with officeBegin/officeChunk/officeEnd */
        @JavascriptInterface fun nativeOffice(path: String?, title: String?, lang: String?): Boolean {
            val f = java.io.File(path ?: return false); val dir = java.io.File(cacheDir, "office")
            if (!f.isFile || f.parentFile?.canonicalPath != dir.canonicalPath) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.OfficeActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.OfficeActivity.pendingData = org.json.JSONObject().put("path", f.path).put("title", (title ?: "").take(300)).toString(); com.ahmetefe.lumen.ui.OfficeActivity.stash = null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.OfficeActivity::class.java), REQ_OFFICE) } catch (_: Exception) { } }
            return true
        }
        /** the Pagae pages of an Office file when they are already made ("/opages/…pdf"), else "" */
        @JavascriptInterface fun officePagesUrl(key: String?): String = com.ahmetefe.lumen.office.OfficeRenditions.url(this@MainActivity, key ?: "")
        /** lays out a copied Office file as pages in the background; Lumen.officePagesDone(key, url, error) follows */
        @JavascriptInterface fun officePagesStart(path: String?, key: String?): Boolean {
            val f = officeCopy(path) ?: return false; val k = key ?: return false
            if (com.ahmetefe.lumen.office.OfficeRenditions.file(this@MainActivity, k) == null) return false
            try { pagesExec.execute {
                val err = try { com.ahmetefe.lumen.office.OfficeRenditions.make(this@MainActivity, f, f.extension.lowercase(), k); "" }
                    catch (e: OutOfMemoryError) { "memory" } catch (e: Exception) { e.javaClass.simpleName.ifEmpty { "failed" } }
                f.delete(); val url = if (err.isEmpty()) com.ahmetefe.lumen.office.OfficeRenditions.url(this@MainActivity, k) else ""
                js("window.Lumen&&Lumen.officePagesDone&&Lumen.officePagesDone(" + JSONObject.quote(k) + "," + JSONObject.quote(url) + "," + JSONObject.quote(err) + ")")
            } } catch (_: java.util.concurrent.RejectedExecutionException) { return false }
            return true
        }
        /** opens the Office editor (1.7 Studio) on a copied Office file; every save comes back through nativeStudioBack and takes the book's place */
        @JavascriptInterface fun officeStudio(path: String?, title: String?, id: String?, lang: String?): Boolean {
            val f = officeCopy(path) ?: return false
            com.ahmetefe.lumen.ui.OfficeStudioActivity.pendingLang = langOrNull(lang)
            com.ahmetefe.lumen.ui.OfficeStudioActivity.pendingData = JSONObject().put("path", f.path).put("id", (id ?: "").take(200)).put("title", (title ?: "").take(300)).toString()
            com.ahmetefe.lumen.ui.OfficeStudioActivity.listener = { json -> js("window.Lumen&&Lumen.nativeStudioBack&&Lumen.nativeStudioBack(" + JSONObject.quote(json) + ")") }
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.OfficeStudioActivity::class.java), REQ_STUDIO) } catch (_: Exception) { } }
            return true
        }
        /** opens the text correction screen on a copied Office file; the corrected copy comes back as a new book */
        @JavascriptInterface fun officeEdit(path: String?, title: String?, lang: String?): Boolean {
            val f = officeCopy(path) ?: return false
            com.ahmetefe.lumen.ui.OfficeEditActivity.pendingLang = langOrNull(lang); com.ahmetefe.lumen.ui.OfficeEditActivity.stash = null
            com.ahmetefe.lumen.ui.OfficeEditActivity.pendingData = JSONObject().put("path", f.path).put("kind", f.extension.lowercase()).put("title", (title ?: "").take(300)).toString()
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.OfficeEditActivity::class.java), REQ_OEDIT) } catch (_: Exception) { } }
            return true
        }
        /** opens native reading mode for a book the PDF engine has open; [data] (JSON) carries its settings, position, recognised text and the translation/Efai choices */
        @JavascriptInterface fun nativeReading(data: String?, lang: String?): Boolean {
            if (data == null || data.length > 12_000_000) return false
            val doc = try { org.json.JSONObject(data).optString("doc") } catch (_: Exception) { "" }; if (PdfEngine.fileOf(doc) == null) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.ReadingActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.ReadingActivity.pendingData = data; com.ahmetefe.lumen.ui.ReadingActivity.stash = null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.ReadingActivity::class.java), REQ_READ) } catch (_: Exception) { } }
            return true
        }
        /** opens the native scanner; [data] may carry the web scanner's saved signature and the OCR language (JSON) */
        @JavascriptInterface fun nativeScan(data: String?, lang: String?): Boolean {
            if (data != null && data.length > 4_000_000) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.ScanActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null
            com.ahmetefe.lumen.ui.ScanActivity.pendingData = data ?: "{}"; com.ahmetefe.lumen.ui.ScanActivity.stash = null
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.ScanActivity::class.java), REQ_SCAN) } catch (_: Exception) { } }
            return true
        }
        /**
         * Reads the text of pages of a book the PDF engine has open (Tesseract on the phone), one page after another off the main
         * thread. Each page's text goes to Lumen.nativeOcrPage(job, page, text); the end to Lumen.nativeOcrDone(job, pagesRead, error).
         * Returns the job id ("" when it cannot start).
         */
        @JavascriptInterface fun ocrPages(doc: String?, pages: String?, lang: String?): String {
            if (doc == null || PdfEngine.fileOf(doc) == null) return ""
            val list = try { org.json.JSONArray(pages ?: "[]").let { a -> List(minOf(a.length(), 5000)) { a.getInt(it) } } } catch (_: Exception) { return "" }
            val lg = if (lang in setOf("tur+eng", "tur", "eng")) lang!! else com.ahmetefe.lumen.scan.Ocr.LANGS
            val sizes = PdfEngine.pageSizes(doc) ?: return ""; val id = "ocr" + (++ocrSeq); val stop = java.util.concurrent.atomic.AtomicBoolean(false); ocrJobs[id] = stop
            ocrExec.execute {
                var n = 0; var err = ""
                try {
                    for (i in list) {
                        if (stop.get()) break; if (i < 0 || i >= sizes.size) continue
                        val w = 2000; val h = (w * sizes[i][1] / sizes[i][0]).toInt().coerceIn(200, 6000)
                        val pic = PdfEngine.renderBitmap(doc, i, w, h) ?: continue
                        // renderBitmap already draws the page on white, so it goes to OCR as it is (no second full-page copy)
                        val text = try { com.ahmetefe.lumen.scan.Ocr.read(this@MainActivity, pic, lg).text } finally { pic.recycle() }
                        if (stop.get()) break; n++
                        js("window.Lumen&&Lumen.nativeOcrPage&&Lumen.nativeOcrPage(" + JSONObject.quote(id) + "," + i + "," + JSONObject.quote(text) + ")")
                    }
                } catch (e: Throwable) { err = e.message ?: e.javaClass.simpleName }
                ocrJobs.remove(id); js("window.Lumen&&Lumen.nativeOcrDone&&Lumen.nativeOcrDone(" + JSONObject.quote(id) + "," + n + "," + JSONObject.quote(err) + ")")
            }
            return id
        }
        @JavascriptInterface fun ocrStop(id: String?) { ocrJobs[id ?: return]?.set(true); com.ahmetefe.lumen.scan.Ocr.stop() }
        /** opens the native list of the reader's marks on the open book, with a copy of them (JSON; see notes/NotesCore.kt) */
        @JavascriptInterface fun nativeNotes(data: String?, lang: String?): Boolean {
            if (data == null || data.length > 8_000_000) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.NotesActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null; com.ahmetefe.lumen.ui.NotesActivity.pendingData = data
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.NotesActivity::class.java), REQ_NOTES) } catch (_: Exception) { } }
            return true
        }
        /** opens the native settings screen with a copy of the current settings (JSON; see SettingsModel.kt) */
        @JavascriptInterface fun nativeSettings(state: String?, lang: String?): Boolean {
            if (state == null || state.length > 20_000) return false
            val l = (lang ?: "").take(12); com.ahmetefe.lumen.ui.SettingsActivity.pendingLang = if (Regex("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*").matches(l)) l else null; com.ahmetefe.lumen.ui.SettingsActivity.pendingState = state
            runOnUiThread { try { startActivityForResult(Intent(this@MainActivity, com.ahmetefe.lumen.ui.SettingsActivity::class.java), REQ_SET) } catch (_: Exception) { } }
            return true
        }
        @JavascriptInterface fun ttsReady(): Boolean = speech.ready
        @JavascriptInterface fun ttsVoices(): String = speech.voicesJson()
        @JavascriptInterface fun ttsSpeak(id: String?, text: String?, lang: String?, voice: String?, rate: Float, pitch: Float) { runOnUiThread { if (text == null) ttsEvent("error", id) else speech.speak(id ?: "", text, lang, voice, rate, pitch) } }
        @JavascriptInterface fun ttsVolume(v: Float) { speech.volume = if (v.isNaN()) 1f else v }
        /** the guide of the Cosmic Collection wants to speak. asked: the reader pressed play; false: it would begin by itself */
        @JavascriptInterface fun guideStart(asked: Boolean): Boolean = inFront && guideAudio.start(asked, sceneAudio.on)
        @JavascriptInterface fun guideStop() { guideAudio.release() }
        /** a screen reader speaks on this phone, so nothing else may begin to talk by itself */
        @JavascriptInterface fun screenReader(): Boolean = try { (getSystemService(android.content.Context.ACCESSIBILITY_SERVICE) as android.view.accessibility.AccessibilityManager).let { it.isEnabled && it.isTouchExplorationEnabled } } catch (_: Exception) { false }
        @JavascriptInterface fun ttsStop() { runOnUiThread { speech.stop() } }
    }

    // ---- microphone for notebook recordings --------------------------------------------------------------------------
    private var micPending: PermissionRequest? = null
    private fun micRequest(req: PermissionRequest) {
        val ok = req.origin?.host == DOMAIN && req.resources.size == 1 && req.resources[0] == PermissionRequest.RESOURCE_AUDIO_CAPTURE
        if (!ok) { req.deny(); return }
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) { req.grant(req.resources); return }
        micPending?.deny(); micPending = req
        requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), REQ_MIC)
    }
    private fun voiceGo() { try { voice.start(voiceLang) } catch (_: Exception) { voice.stop(); js("window.Lumen&&Lumen._hear&&Lumen._hear('error','failed')") } }
    @Deprecated("Permission result API of the platform Activity class")
    override fun onRequestPermissionsResult(code: Int, perms: Array<String>, res: IntArray) {
        super.onRequestPermissionsResult(code, perms, res)
        if (code == REQ_HEAR) {
            if (res.isNotEmpty() && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) { if (voiceWanted) voiceGo() } else js("window.Lumen&&Lumen._hear&&Lumen._hear('error','permission')")
            return
        }
        if (code != REQ_MIC) return
        val req = micPending ?: return; micPending = null
        if (res.isNotEmpty() && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) req.grant(req.resources) else req.deny()
    }

    // ---- choosing files ---------------------------------------------------------------------------------------------
    private fun showChooser(cb: ValueCallback<Array<Uri>>, p: WebChromeClient.FileChooserParams): Boolean {
        chooser?.onReceiveValue(null)
        chooser = cb; camUri = null
        val img = p.acceptTypes.any { it != null && it.startsWith("image") }
        fun cancel(): Boolean { chooser?.onReceiveValue(null); chooser = null; return true }
        if (img && p.isCaptureEnabled) {
            return try {
                val f = File(files.sharedDir, "scan-" + System.currentTimeMillis() + ".jpg")
                val u = files.shareUri(f); camUri = u
                startActivityForResult(Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply { putExtra(MediaStore.EXTRA_OUTPUT, u); addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION) }, REQ_FILE)
                true
            } catch (_: Exception) { cancel() }
        }
        val i = Intent(Intent.ACTION_GET_CONTENT).apply { addCategory(Intent.CATEGORY_OPENABLE) }
        val title: String
        if (img) {
            // an album also takes videos: then both kinds are asked for
            if (p.acceptTypes.any { it != null && it.startsWith("video") }) { i.type = "*/*"; i.putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "video/*")) } else i.type = "image/*"
            if (p.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true); title = "Choose photos"
        } else {
            // 2.1: a notebook attachment can be any file ("*/*" in accept): no type filter then
            val any = p.acceptTypes.any { it == "*/*" }
            i.type = "*/*"; if (!any) i.putExtra(Intent.EXTRA_MIME_TYPES, BOOK_TYPES)
            if (p.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            title = if (any) "Choose a file" else "Open a book"
        }
        return try { startActivityForResult(Intent.createChooser(i, title), REQ_FILE); true } catch (_: Exception) { cancel() }
    }

    @Deprecated("Activity result API of the platform Activity class")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        if (req == REQ_VOICE) {
            val said = data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (res == RESULT_OK && !said.isNullOrBlank()) js("window.Lumen&&Lumen._voice&&Lumen._voice(${JSONObject.quote(said)})")
            return
        }
        if (req == REQ_SAVE) {
            val f = pendingSave; pendingSave = null; val dst = data?.data
            if (res == RESULT_OK && dst != null && f == null) Thread { files.dropIfEmpty(dst)
                js("Lumen.app&&Lumen.app.toast(Lumen.i18n.t('Could not save the file.','Dosya kaydedilemedi.'))") }.start()
            if (res == RESULT_OK && dst != null && f != null) Thread {
                try {
                    if (!files.saveTo(f, dst)) throw java.io.IOException("short")
                    js("Lumen.app&&Lumen.app.toast(Lumen.i18n.t(" + JSONObject.quote("Saved as " + files.displayName(dst)) + "),5000)")
                } catch (_: Exception) { js("Lumen.app&&Lumen.app.toast(Lumen.i18n.t('Could not save the file.','Dosya kaydedilemedi.'))") }
            }.start()
            return
        }
        if (req == REQ_TOOLS) {
            val st = com.ahmetefe.lumen.ui.ToolsActivity.stash; com.ahmetefe.lumen.ui.ToolsActivity.stash = null
            js("window.Lumen&&Lumen.nativeToolsBack&&Lumen.nativeToolsBack()"); addBooks(st); return
        }
        if (req == REQ_TOUR) { val st = com.ahmetefe.lumen.ui.TourActivity.stash; com.ahmetefe.lumen.ui.TourActivity.stash = null; js("window.Lumen&&Lumen.nativeTourBack&&Lumen.nativeTourBack(" + JSONObject.quote(st ?: "{}") + ")"); return }
        if (req == REQ_INSIGHT) { val st = com.ahmetefe.lumen.ui.InsightActivity.stash; com.ahmetefe.lumen.ui.InsightActivity.stash = null; js("window.Lumen&&Lumen.nativeInsightBack&&Lumen.nativeInsightBack(" + JSONObject.quote(st ?: "{}") + ")"); return }
        if (req == REQ_VIEW) { val st = com.ahmetefe.lumen.ui.ViewerActivity.stash; com.ahmetefe.lumen.ui.ViewerActivity.stash = null; if (st != null) js("window.Lumen&&Lumen.nativeViewerBack&&Lumen.nativeViewerBack(" + JSONObject.quote(st) + ")"); return }
        if (req == REQ_OFFICE) { val st = com.ahmetefe.lumen.ui.OfficeActivity.stash; com.ahmetefe.lumen.ui.OfficeActivity.stash = null; if (st != null) js("window.Lumen&&Lumen.nativeOfficeBack&&Lumen.nativeOfficeBack(" + JSONObject.quote(st) + ")"); return }
        if (req == REQ_READ) { val st = com.ahmetefe.lumen.ui.ReadingActivity.stash; com.ahmetefe.lumen.ui.ReadingActivity.stash = null; if (st != null) js("window.Lumen&&Lumen.nativeReadingBack&&Lumen.nativeReadingBack(" + JSONObject.quote(st) + ")"); return }
        if (req == REQ_STUDIO) { com.ahmetefe.lumen.ui.OfficeStudioActivity.listener = null; return }
        if (req == REQ_OEDIT) { val st = com.ahmetefe.lumen.ui.OfficeEditActivity.stash; com.ahmetefe.lumen.ui.OfficeEditActivity.stash = null; addBooks(st); return }
        if (req == REQ_SCAN) { val st = com.ahmetefe.lumen.ui.ScanActivity.stash; com.ahmetefe.lumen.ui.ScanActivity.stash = null; addBooks(st); return }
        if (req == REQ_EFAI) { if (com.ahmetefe.lumen.ui.EfaiActivity.stash != null) js("window.Lumen&&Lumen.nativeEfaiBack&&Lumen.nativeEfaiBack()"); return }
        if (req == REQ_NOTES) {
            val ops = data?.getStringExtra("ops"); val pg = data?.getIntExtra("page", -1) ?: -1
            val o = if (!ops.isNullOrEmpty() && ops.length < 8_000_000) org.json.JSONObject.quote(ops) else "null"
            if (o != "null" || pg >= 0) js("window.Lumen&&Lumen.nativeNotesBack&&Lumen.nativeNotesBack($o,$pg)"); return
        }
        if (req == REQ_STUDY) { if (com.ahmetefe.lumen.ui.StudyActivity.stash != null) js("window.Lumen&&Lumen.nativeStudyBack&&Lumen.nativeStudyBack()"); return }
        if (req == REQ_SET) { val ops = data?.getStringExtra("ops"); if (!ops.isNullOrEmpty() && ops.length < 20_000) js("window.Lumen&&Lumen.nativeSettingsOps&&Lumen.nativeSettingsOps(" + org.json.JSONObject.quote(ops) + ")"); return }
        if (req == REQ_LIB) {
            val ops = data?.getStringExtra("ops"); if (!ops.isNullOrEmpty() && ops.length < 400_000) js("window.Lumen&&Lumen.nativeLibraryOps&&Lumen.nativeLibraryOps(" + org.json.JSONObject.quote(ops) + ")")
            data?.data?.let { picked -> handleIntent(Intent(Intent.ACTION_VIEW, picked), false) }        // a file chosen with the shelf's Add button goes through the usual import
            val id = data?.getStringExtra("id"); if (res == RESULT_OK && !id.isNullOrEmpty()) js("window.Lumen&&Lumen.nativeLibraryPick&&Lumen.nativeLibraryPick(" + org.json.JSONObject.quote(id) + ")"); return }
        if (req == REQ_BOOK) {
            val pg = data?.getIntExtra("page", -1) ?: -1; val ops = data?.getStringExtra(com.ahmetefe.lumen.book.BookActivity.EXTRA_ANNOTS)
            val o = if (!ops.isNullOrEmpty() && ops.length < 4_000_000) org.json.JSONObject.quote(ops) else "null"
            if (pg >= 0 || o != "null") js("window.Lumen&&Lumen.nativeBookBack&&Lumen.nativeBookBack($pg,$o)"); return
        }
        val cb = chooser
        if (req == REQ_FILE && cb != null) {
            val cam = camUri; val clip = data?.clipData; val one = data?.data
            val out: Array<Uri>? = when {
                res != RESULT_OK -> null
                cam != null && (data == null || (one == null && clip == null)) -> arrayOf(cam)
                clip != null -> Array(clip.itemCount) { k -> clip.getItemAt(k).uri }
                one != null -> arrayOf(one)
                else -> null
            }
            val picked = cam == null
            camUri = null; chooser = null
            // A provider (cloud drive, chat app) may not know a file's size. The WebView would then see an empty file, so such
            // files are first copied by stream into the app's cache and the copy is handed over instead. Unknown is not zero.
            val unknown = picked && out != null && out.any { files.providerSize(it) <= 0 }
            if (!unknown || out == null) { cb.onReceiveValue(out); return }
            Thread {
                for (k in out.indices) { if (files.providerSize(out[k]) > 0) continue; files.copyPickedToCache(out[k])?.let { out[k] = it } }
                runOnUiThread { cb.onReceiveValue(out) }
            }.start()
            return
        }
        @Suppress("DEPRECATION") super.onActivityResult(req, res, data)
    }

    // ---- files handed over by other apps ----------------------------------------------------------------------------
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); if (!passedOn) handleIntent(intent, false) }

    private fun handleIntent(intent: Intent?, first: Boolean) {
        val photos = sharedPhotos(intent)
        if (photos != null) {
            if (first) web.loadUrl("$HOST/assets/index.html")
            // each photo is copied like a shared book (by stream, on a worker thread); the page then makes an album of them
            Thread {
                val list = org.json.JSONArray()
                for (u in photos.take(MAX_SHARED_PHOTOS)) { val r = files.importShared(u); if (r is ImportResult.Ok) list.put(JSONObject().put("u", "/incoming/" + r.file.name).put("n", r.name)) }
                if (list.length() == 0) deliver("window.Lumen&&Lumen.app&&Lumen.app.importFail?(Lumen.app.importFail('unreadable'),1):0", 0)
                else deliver("window.__lumenPhotos?(__lumenPhotos(" + list.toString() + "),1):0", 0)
            }.start()
            return
        }
        val inUri: Uri? = when (intent?.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> try { @Suppress("DEPRECATION") intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM) } catch (_: Exception) { null }
            else -> null
        }
        if (first) web.loadUrl("$HOST/assets/index.html")
        if (inUri == null) return
        // copying a 100 MB PDF on the main thread could freeze the app (ANR), so it runs on a worker thread
        Thread {
            when (val r = files.importShared(inUri)) {
                is ImportResult.Ok -> deliver("window.__lumenOpen?(__lumenOpen(" + JSONObject.quote("/incoming/" + r.file.name) + "," + JSONObject.quote(r.name) + "),1):0", 0)
                is ImportResult.Failed -> deliver("window.Lumen&&Lumen.app&&Lumen.app.importFail?(Lumen.app.importFail('" + r.reason.code + "'),1):0", 0)
            }
        }.start()
    }

    private var withFile = false
    private fun bringsFile(i: Intent?): Boolean = when (i?.action) { Intent.ACTION_VIEW -> i.data != null; Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> i.hasExtra(Intent.EXTRA_STREAM); else -> false }

    /** pictures shared to Pagae (one or many): they become a photo album; null when the intent is not about pictures */
    private fun sharedPhotos(intent: Intent?): List<Uri>? {
        val type = intent?.type ?: return null; if (!type.startsWith("image/")) return null
        @Suppress("DEPRECATION") return when (intent.action) {
            Intent.ACTION_SEND_MULTIPLE -> try { intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.filterNotNull()?.takeIf { it.isNotEmpty() } } catch (_: Exception) { null }
            Intent.ACTION_SEND -> try { intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.let { listOf(it) } } catch (_: Exception) { null }
            else -> null
        }
    }

    /** the page may still be starting: retry until the call succeeds (about 15 s at most) */
    /** new books made by a native screen (files in the incoming folder, listed as JSON): each is added to the library by the reader; the last one marked to open opens */
    private fun addBooks(stash: String?) {
        val list = try { org.json.JSONArray(stash ?: "[]") } catch (_: Exception) { org.json.JSONArray() }
        val last = (list.length() - 1 downTo 0).firstOrNull { list.optJSONObject(it)?.optBoolean("open") == true } ?: -1
        for (i in 0 until list.length()) { val o = list.optJSONObject(i) ?: continue; val f = java.io.File(files.incomingDir, o.optString("path")); if (!f.isFile || f.parentFile != files.incomingDir) continue
            deliver("window.__lumenAdd?(__lumenAdd(" + JSONObject.quote("/incoming/" + f.name) + "," + JSONObject.quote(o.optString("name")) + "," + (i == last) + "),1):0", 0) }
    }
    private fun deliver(call: String, tries: Int) {
        runOnUiThread { web.evaluateJavascript(call) { v -> if (v != "1" && tries < 60) ui.postDelayed({ deliver(call, tries + 1) }, 250) } }
    }

    private fun openExternal(u: Uri?) {
        if (u == null) return; val sc = u.scheme
        if (sc != "https" && sc != "http" && sc != "mailto") return
        try { startActivity(Intent(Intent.ACTION_VIEW, u).apply { addCategory(Intent.CATEGORY_BROWSABLE) }) } catch (_: Exception) { /* no browser */ }
    }

    private fun printPdf(f: File) {
        val pm = getSystemService(PRINT_SERVICE) as? PrintManager ?: return
        pm.print(f.name, object : PrintDocumentAdapter() {
            override fun onLayout(o: PrintAttributes?, n: PrintAttributes?, c: CancellationSignal?, cb: LayoutResultCallback, b: Bundle?) {
                if (c?.isCanceled == true) { cb.onLayoutCancelled(); return }
                cb.onLayoutFinished(PrintDocumentInfo.Builder(f.name).setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), true)
            }
            override fun onWrite(pages: Array<out PageRange>?, dest: ParcelFileDescriptor, c: CancellationSignal?, cb: WriteResultCallback) {
                try {
                    val n = FileInputStream(f).use { i -> FileOutputStream(dest.fileDescriptor).use { o -> FileIo.copy(i, o) { c?.isCanceled == true } } }
                    if (n < 0) cb.onWriteCancelled() else cb.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: Exception) { cb.onWriteFailed(e.message) }
            }
        }, null)
    }

    // ---- back, full screen, keys, lifecycle -------------------------------------------------------------------------
    /** the page decides what Back does (close a sheet, leave the book...); when it has nothing to close the app finishes */
    private fun goBack(edgeY: Float? = null) { intro?.let { if (it.showing) { it.skip(); return } }; val e = if (edgeY == null) "null" else "{y:" + (edgeY / resources.displayMetrics.density) + "}"; web.evaluateJavascript("(window.__backEdge = $e, window.__lumenBack ? window.__lumenBack() : false)") { v -> if (v != "true") finish() } }

    /** Android 14+: also tells how high on the screen a back swipe began (px); null for the back button */
    @androidx.annotation.RequiresApi(34) private class EdgeBack(val back: (Float?) -> Unit) : android.window.OnBackAnimationCallback {
        private var y: Float? = null
        override fun onBackStarted(backEvent: android.window.BackEvent) { y = backEvent.touchY.takeIf { !it.isNaN() } }
        override fun onBackCancelled() { y = null }
        override fun onBackInvoked() { val at = y; y = null; back(at) }
    }

    // Android 13+ uses the OnBackInvokedCallback registered in onCreate; this path serves Android 7-12 only
    @android.annotation.SuppressLint("GestureBackNavigation") @Deprecated("used below Android 13") override fun onBackPressed() { goBack() }

    /** full screen = the reader asked for it, or the phone is on its side (always full screen in landscape) */
    private fun applyImmersive() {
        val on = userImmersive || isLandscape(); immersive = on
        if (Build.VERSION.SDK_INT >= 30) {
            val c = window.insetsController ?: return
            val bars = WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars()
            if (on) { c.hide(bars); c.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE } else c.show(bars)
        } else {
            @Suppress("DEPRECATION") run { window.decorView.systemUiVisibility = (if (on) (View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY) else 0) or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN }   // the layout flags keep it edge to edge
        }
        window.decorView.requestApplyInsets()
    }

    override fun onConfigurationChanged(cfg: Configuration) { super.onConfigurationChanged(cfg); applyImmersive(); ui.removeCallbacks(oriCheck); ui.postDelayed(oriCheck, 300) }
    override fun onWindowFocusChanged(focus: Boolean) { super.onWindowFocusChanged(focus); if (focus) applyImmersive() }

    /** report a speech event to the page; ids are generated by the page and sanitised here */
    private fun ttsEvent(ev: String, id: String?) {
        val safe = id?.replace(Regex("[^A-Za-z0-9_-]"), "") ?: ""
        runOnUiThread { if (::web.isInitialized) web.evaluateJavascript("window.Lumen&&Lumen.tts&&Lumen.tts._ev('$ev','$safe')", null) }
    }

    private fun isVolume(code: Int) = code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP
    override fun onKeyDown(code: Int, ev: KeyEvent?): Boolean {
        if (volKeys && ::web.isInitialized && isVolume(code)) { web.evaluateJavascript("window.Lumen&&Lumen.volKey&&Lumen.volKey(" + (if (code == KeyEvent.KEYCODE_VOLUME_DOWN) 1 else -1) + ")", null); return true }
        return super.onKeyDown(code, ev)
    }
    override fun onKeyUp(code: Int, ev: KeyEvent?): Boolean = if (volKeys && isVolume(code)) true else super.onKeyUp(code, ev)

    // leaving the app during the opening ends it (its sound fades out) instead of letting the film and sound run on in the background
    /** the phone needs memory: the page gives back the pictures of what is not on the screen (app.js, Lumen.trim) */
    override fun onTrimMemory(level: Int) { super.onTrimMemory(level); if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_BACKGROUND || level in 10..15) js("window.Lumen&&Lumen.trim&&Lumen.trim()") }
    override fun onStop() { intro?.let { if (it.showing) it.skip() }; super.onStop() }
    override fun onPause() { super.onPause(); inFront = false; motion.front(false); voice.stop(); sceneAudio.release(); guideAudio.release(); banner?.pause(); web.onPause(); val w = tiltWanted; tiltWanted = false; tiltApply(); tiltWanted = w; oriL?.disable(); ui.removeCallbacks(oriCheck) }
    override fun onResume() {
        tiltApply()
        if (requestedOrientation != ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED && autoRotateOn()) requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        super.onResume(); inFront = true; motion.front(true); banner?.resume(); if (restartPage) { restartPage = false; recreate(); return }; web.onResume(); oriL?.let { if (it.canDetectOrientation()) it.enable() }
    }
    override fun onDestroy() { if (passedOn) { super.onDestroy(); return }; motion.stop(); voice.stop(); sceneAudio.release(); guideAudio.release(); banner?.destroy(); banner = null; pagesExec.shutdownNow(); ocrJobs.values.forEach { it.set(true) }; ocrExec.shutdownNow(); try { PdfEngine.closeAll() } catch (_: Exception) { }; if (::speech.isInitialized) speech.shutdown(); super.onDestroy() }

    private var banner: Ads.Banner? = null
    private var intro: LightBook.Handle? = null
    @Volatile private var introShows = false

    companion object {
        private val AD_TOK = Regex("[a-z0-9]{1,40}")
        private val AD_UID = Regex("[A-Za-z0-9-]{16,64}")
        private const val PASSED = "pagae.passed"
        private const val REQ_FILE = 71
        private const val REQ_SAVE = 72
        private const val REQ_BOOK = 73
        private const val REQ_LIB = 74
        private const val REQ_SET = 75
        private const val REQ_STUDY = 76
        private const val REQ_NOTES = 77
        private const val REQ_EFAI = 78
        private const val REQ_TOOLS = 79
        private const val REQ_SCAN = 80
        private const val REQ_READ = 81
        private const val REQ_OFFICE = 82
        private const val REQ_VIEW = 83
        private const val REQ_INSIGHT = 84
        private const val REQ_TOUR = 85
        private const val REQ_OEDIT = 86
        private const val REQ_STUDIO = 87
        private const val REQ_MIC = 88
        private const val REQ_HEAR = 90
        private const val REQ_VOICE = 89
        private const val MAX_SHARED_PHOTOS = 300
        private var gone = 0; private var goneAt = 0L
        private var restartPage = false
        private var inFront = false
        private const val DOMAIN = "appassets.androidplatform.net"
        private const val HOST = "https://$DOMAIN"
        private const val BG = 0xFF0B0C10.toInt()
        private val BOOK_TYPES = arrayOf(
            "application/pdf", "application/zip", "application/x-cbz", "application/vnd.comicbook+zip", "application/octet-stream",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/epub+zip", "application/vnd.pagae.document",
            "text/plain", "text/markdown", "text/x-markdown")
    }
}
