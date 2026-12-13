package com.ahmetefe.lumen.ads

import android.app.Activity
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import com.ahmetefe.lumen.BuildConfig
import com.google.ads.mediation.admob.AdMobAdapter
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.gms.ads.rewarded.ServerSideVerificationOptions
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import java.lang.ref.WeakReference
import kotlin.math.roundToInt

/**
 * AdMob for Pagae: one rewarded video (Efai questions; the reward itself is added by Pagae's server after Google's signed
 * callback, see proxy_server/api/ssv.js) and one small banner on the library. Nothing about ads runs before it is needed:
 * the consent form (UMP: GDPR/KVKK) and the SDK start the first time the library shows or a reward is asked for, off the main
 * thread where the SDK allows. Ads are not personalised unless the reader turns that on.
 */
object Ads {
    private const val TAG = "PagaeAds"
    private val main = Handler(Looper.getMainLooper())
    private var sdk = false; private var starting = false
    private val afterStart = mutableListOf<() -> Unit>()
    private var consent: ConsentInformation? = null

    private fun prefs(c: Context) = c.getSharedPreferences("pagae_ads", Context.MODE_PRIVATE)
    fun personal(c: Context) = prefs(c).getBoolean("personal", false)
    fun setPersonal(c: Context, on: Boolean) { prefs(c).edit().putBoolean("personal", on).apply(); rewarded = null }   // the next ad follows the choice
    private fun request(c: Context): AdRequest = AdRequest.Builder().apply {
        if (!personal(c)) addNetworkExtrasBundle(AdMobAdapter::class.java, Bundle().apply { putString("npa", "1") })
    }.build()
    val ready get() = sdk
    /** Pagae 1.8: ads only with the app's own ad units. A build without them (test units) shows no ads at all: the SDK does not
     *  start, no consent form is shown, a reward answers "noad" at once and the banner stays away. */
    val on get() = !BuildConfig.ADS_TEST
    /** the privacy choices must be reachable from the app (the consent form asked for them) */
    fun privacyNeeded() = consent?.privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED
    fun privacy(a: Activity) = UserMessagingPlatform.showPrivacyOptionsForm(a) { }

    /** consent first, then the SDK; [then] runs on the main thread once ads may be requested (never if the reader said no) */
    fun start(a: Activity, then: () -> Unit) {
        if (!on) return
        if (sdk) { then(); return }
        afterStart.add(then); if (starting) return; starting = true
        val ci = UserMessagingPlatform.getConsentInformation(a); consent = ci
        val go = { if (ci.canRequestAds()) initSdk(a.applicationContext) else { starting = false; afterStart.clear() } }
        try {
            ci.requestConsentInfoUpdate(a, ConsentRequestParameters.Builder().build(), {
                UserMessagingPlatform.loadAndShowConsentFormIfRequired(a) { e -> if (e != null) Log.w(TAG, "consent form: ${e.message}"); go() }
            }, { e -> Log.w(TAG, "consent update: ${e.message}"); go() })
        } catch (e: Exception) { Log.w(TAG, "consent", e); starting = false; afterStart.clear() }
    }
    private fun initSdk(c: Context) {
        if (sdk) return
        Thread { try { MobileAds.initialize(c) { } } catch (e: Throwable) { Log.w(TAG, "init", e) }
            main.post { sdk = true; starting = false; val l = afterStart.toList(); afterStart.clear(); l.forEach { it() } } }.start()
    }

    // ---- rewarded --------------------------------------------------------------------------------------------------------
    private var rewarded: RewardedAd? = null; private var loadedAt = 0L; private var loading = false
    private val waiting = mutableListOf<(RewardedAd?) -> Unit>()
    private fun loadRewarded(c: Context) {
        if (!sdk || loading || (rewarded != null && System.currentTimeMillis() - loadedAt < 3_000_000L)) return   // an ad keeps about an hour
        loading = true
        RewardedAd.load(c.applicationContext, BuildConfig.AD_REWARDED, request(c), object : RewardedAdLoadCallback() {
            override fun onAdLoaded(ad: RewardedAd) { loading = false; rewarded = ad; loadedAt = System.currentTimeMillis(); hand(ad) }
            override fun onAdFailedToLoad(e: LoadAdError) { loading = false; rewarded = null; Log.i(TAG, "rewarded: ${e.code} ${e.message}"); hand(null) }
        })
    }
    private fun hand(ad: RewardedAd?) { val l = waiting.toList(); waiting.clear(); l.forEach { it(ad) } }
    /** a rewarded ad is loaded in advance, so it starts at once when asked for */
    fun preload(a: Activity) = start(a) { loadRewarded(a) }

    /**
     * Shows a rewarded ad for install id [userId] (it goes to Google's callback, which adds the questions on the server).
     * [done] gets "earned" (watched to the end, then closed), "closed" (closed early), "noad" or "failed"; exactly once.
     */
    fun showRewarded(a: Activity, userId: String, done: (String) -> Unit) {
        val act = WeakReference(a); var answered = false
        val once = { s: String -> if (!answered) { answered = true; main.post { done(s) } } }
        if (!on) { once("noad"); return }
        start(a) {
            val use = { ad: RewardedAd? ->
                val host = act.get()
                if (ad == null || host == null || host.isFinishing) once(if (ad == null) "noad" else "failed")
                else {
                    rewarded = null; var earned = false
                    ad.setServerSideVerificationOptions(ServerSideVerificationOptions.Builder().setUserId(userId).build())
                    ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                        override fun onAdDismissedFullScreenContent() { once(if (earned) "earned" else "closed"); act.get()?.let { loadRewarded(it) } }
                        override fun onAdFailedToShowFullScreenContent(e: AdError) { Log.i(TAG, "show: ${e.message}"); once("failed"); act.get()?.let { loadRewarded(it) } }
                    }
                    try { ad.show(host) { earned = true } } catch (e: Exception) { Log.w(TAG, "show", e); once("failed") }
                }
            }
            val ad = rewarded
            if (ad != null && System.currentTimeMillis() - loadedAt < 3_000_000L) use(ad)
            else { rewarded = null; waiting.add(use); loadRewarded(a); main.postDelayed({ if (waiting.remove(use)) once("noad") }, 20_000) }
        }
        // consent refused or the SDK could not start: nothing will call back
        main.postDelayed({ if (!sdk && !starting) once("noad") }, 1500)
    }

    // ---- the library banner ----------------------------------------------------------------------------------------------
    /** one anchored adaptive banner over the page, [bottomCss] CSS px above the page's bottom; [onHeight] gets its height in
     *  CSS px when an ad is in (0 when none could be loaded, so the page keeps no empty space for it) */
    class Banner(activity: Activity, private val root: FrameLayout, private val onHeight: (Int) -> Unit) {
        private val act = WeakReference(activity); private var view: AdView? = null; private var loaded = false; private var want = false
        private var bottom = 0; private var left = 0; private var widthDp = 0
        private val dn = activity.resources.displayMetrics.density
        private val retry = Runnable { if (want) load() }
        fun show(bottomCss: Int, leftCss: Int) {
            if (!on) return
            want = true; bottom = bottomCss; left = leftCss
            val a = act.get() ?: return
            start(a) { if (want) { place(); if (!loaded) load() else view?.apply { visibility = View.VISIBLE; resume() } } }
        }
        fun hide() { want = false; view?.apply { visibility = View.GONE; pause() } }
        private fun place() {
            val a = act.get() ?: return
            val avail = ((root.width - root.paddingLeft - root.paddingRight) / dn).roundToInt() - left
            if (view == null || avail != widthDp) {
                view?.let { root.removeView(it); it.destroy() }; loaded = false; widthDp = avail
                view = AdView(a).apply {
                    adUnitId = BuildConfig.AD_BANNER; setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(a, maxOf(avail, 280)))
                    visibility = View.GONE
                    adListener = object : AdListener() {
                        override fun onAdLoaded() { loaded = true; if (want) visibility = View.VISIBLE; onHeight(adSize?.height ?: 0) }
                        override fun onAdFailedToLoad(e: LoadAdError) { loaded = false; visibility = View.GONE; onHeight(0); main.removeCallbacks(retry); main.postDelayed(retry, 90_000) }
                    }
                }
                root.addView(view, FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
            }
            (view?.layoutParams as? FrameLayout.LayoutParams)?.let { lp -> lp.bottomMargin = (bottom * dn).roundToInt(); lp.leftMargin = (left * dn).roundToInt(); view?.layoutParams = lp }
        }
        private fun load() { val a = act.get() ?: return; view?.loadAd(request(a)) }
        fun pause() = view?.pause()
        fun resume() { if (want) view?.resume() }
        fun destroy() { main.removeCallbacks(retry); view?.let { root.removeView(it); it.destroy() }; view = null }
    }
}
