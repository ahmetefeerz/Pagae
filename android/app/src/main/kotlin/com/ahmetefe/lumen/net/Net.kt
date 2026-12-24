package com.ahmetefe.lumen.net

import org.json.JSONObject
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * HTTP for the web half, to Pagae's own servers only: the Efai service of efeerzurum.com.tr and Pagae's account and community
 * service. The page cannot call them itself (they answer only their own site's origin), and it may not reach any other
 * address through here. An answer is passed on piece by piece, so a streamed reply appears as it is written.
 */
class Net(private val hub: () -> String = { HUB }, private val emit: (id: String, kind: String, data: String) -> Unit) {
    private class Call { @Volatile var con: HttpURLConnection? = null; @Volatile var cancelled = false }
    private val calls = ConcurrentHashMap<String, Call>()
    private val pool = Executors.newFixedThreadPool(4) { r -> Thread(r, "pagae-net").apply { isDaemon = true } }

    /** starts a request; events: "head" (status), "data" (text), "end", or "fail" ("offline" / "cancelled") */
    fun open(id: String, base: String, path: String, method: String, headers: String, body: String): Boolean {
        val url = address(base, path, hub()) ?: return false
        if (id.length !in 1..64 || method !in METHODS || body.length > MAX_BODY || calls.size >= 24) return false
        val call = Call(); if (calls.putIfAbsent(id, call) != null) return false
        val head = try { JSONObject(headers.ifEmpty { "{}" }) } catch (_: Exception) { calls.remove(id); return false }
        pool.execute { run(id, call, url, method, head, body) }
        return true
    }
    fun cancel(id: String) { val c = calls[id] ?: return; c.cancelled = true; pool.execute { try { c.con?.disconnect() } catch (_: Exception) { } } }

    private fun run(id: String, call: Call, url: String, method: String, head: JSONObject, body: String) {
        try {
            if (call.cancelled) { emit(id, "fail", "cancelled"); return }
            val c = URL(url).openConnection() as HttpURLConnection; call.con = c
            c.connectTimeout = 15_000; c.readTimeout = 60_000; c.requestMethod = method; c.instanceFollowRedirects = false; c.useCaches = false
            c.setRequestProperty("accept-encoding", "identity")   // a compressed stream is held back until a block is full; the answer should appear as it is written
            for (k in HEADERS) head.optString(k, "").let { if (it.isNotEmpty() && it.length < 4096 && it.none { ch -> ch < ' ' }) c.setRequestProperty(k, it) }
            if (body.isNotEmpty() && method != "GET") { val b = body.toByteArray(); c.doOutput = true; c.setFixedLengthStreamingMode(b.size); c.outputStream.use { it.write(b) } }
            val status = c.responseCode; emit(id, "head", status.toString())
            val stream = (if (status in 200..399) c.inputStream else c.errorStream)
            stream?.let { s ->
                InputStreamReader(s, Charsets.UTF_8).use { r ->
                    val buf = CharArray(8192); var all = 0L
                    while (!call.cancelled) { val n = r.read(buf); if (n < 0) break; all += n; if (all > MAX_ANSWER) break; emit(id, "data", String(buf, 0, n)) }
                }
            }
            if (call.cancelled) emit(id, "fail", "cancelled") else emit(id, "end", "")
        } catch (_: Exception) { emit(id, "fail", if (call.cancelled) "cancelled" else "offline") }
        finally { calls.remove(id); try { call.con?.disconnect() } catch (_: Exception) { } }
    }

    companion object {
        const val EFAI = "https://efai-proxy.vercel.app"
        const val HUB = "https://efeerzurum.com.tr/api/pagae"
        private val METHODS = setOf("GET", "POST", "PUT", "PATCH", "DELETE")
        private val HEADERS = listOf("content-type", "authorization", "x-pagae-token")
        private const val MAX_BODY = 6_000_000
        private const val MAX_ANSWER = 8_000_000L
        private val PATH = Regex("/[A-Za-z0-9/_\\-.~%]*(\\?[A-Za-z0-9/_\\-.~%=&+,:]*)?")
        /** the full address, or null when the base is unknown or the path tries to leave it */
        fun address(base: String, path: String, hub: String): String? {
            val b = when (base) { "efai" -> EFAI; "hub" -> hub; else -> return null }
            if (path.length > 2000 || !PATH.matches(path) || path.contains("..") || path.contains("//")) return null
            return b + path
        }
    }
}
