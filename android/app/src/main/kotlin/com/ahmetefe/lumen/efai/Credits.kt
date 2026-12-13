package com.ahmetefe.lumen.efai

import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CopyOnWriteArraySet

/**
 * Efai questions as Pagae's server counts them (proxy_server/api/_credits.js). The app never decides the number: it shows what
 * the server said last (with an answer, or when asked here) and listens for changes.
 */
object Credits {
    const val URL_ = "https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/credits"
    class Info(val enabled: Boolean, val balance: Int, val gift: Int, val earned: Int, val used: Int, val ads: Int, val last: Long, val reward: Int)
    @Volatile var balance: Int? = null; private set
    @Volatile var info: Info? = null; private set
    private val listeners = CopyOnWriteArraySet<(Int?) -> Unit>()
    private val main = Handler(Looper.getMainLooper())
    fun listen(f: (Int?) -> Unit): () -> Unit { listeners.add(f); return { listeners.remove(f) } }
    fun note(n: Int) { balance = maxOf(0, n); val b = balance; main.post { listeners.forEach { it(b) } } }
    /** reads the record of [installId] from the server (blocking: call it off the main thread); null when offline */
    fun fetch(installId: String, version: String): Info? {
        if (!Regex("[A-Za-z0-9-]{16,64}").matches(installId)) return null
        val c = URL(URL_).openConnection() as HttpURLConnection
        return try {
            c.connectTimeout = 10_000; c.readTimeout = 15_000; c.useCaches = false
            c.setRequestProperty("Origin", EfaiClient.ORIGIN); c.setRequestProperty("x-pagae-id", installId); c.setRequestProperty("x-pagae-v", version)
            if (c.responseCode != 200) return null
            parse(c.inputStream.bufferedReader().use { it.readText() })?.also { info = it; if (it.enabled) note(it.balance) }
        } catch (_: Exception) { null } finally { c.disconnect() }
    }
    fun parse(body: String): Info? = try {
        val j = JSONObject(body)
        if (!j.optBoolean("enabled")) Info(false, 0, 0, 0, 0, 0, 0, 5)
        else Info(true, j.optInt("balance"), j.optInt("gift"), j.optInt("earned"), j.optInt("used"), j.optInt("ads"), j.optLong("last"), j.optInt("reward", 5))
    } catch (_: Exception) { null }
}
