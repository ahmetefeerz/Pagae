package com.ahmetefe.lumen.efai

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

/**
 * Efai's network half. Groq is reached only through Pagae's own proxy, which holds the key on the server: the app has no secret
 * to steal. The proxy expects what the WebView sends (its origin, the install id the web app made, the app version), and limits
 * requests per install, per address and per day. Claude, when the reader chose it, is called directly with the reader's own
 * key, which lives on the phone and is only held in memory here.
 */
class EfaiClient(private val transport: Transport = HttpTransport()) {
    /** stops the request in flight at once (a blocked read included) */
    fun abort() { (transport as? HttpTransport)?.abort() }
    /** one HTTP POST; [onLine] gets the body line by line as it arrives (for streamed answers); returns the status and, on an error, the body */
    fun interface Transport { fun post(url: String, headers: Map<String, String>, body: String, cancelled: () -> Boolean, onLine: (String) -> Unit): Pair<Int, String> }

    /** why a request failed, in a form the screen can put into words */
    class Failure(val kind: Kind, val status: Int = 0, val upstream: String = "") : Exception(kind.name) {
        enum class Kind { OFFLINE, UNAVAILABLE, DAILY_USER, DAILY_ALL, BUSY, TOO_LONG, EMPTY, CLAUDE_KEY, OTHER, CANCELLED, CREDITS }
    }
    /** one Efai action (a question with its keyword lookup): its calls share the id and cost one question together on the
     *  server; a long task that runs out of calls on one id moves on to a new one (efai.js newAct) */
    class Act { @Volatile var id: String = newId()
        companion object { fun newId() = "a" + java.lang.Long.toString(System.currentTimeMillis(), 36) + java.util.UUID.randomUUID().toString().replace("-", "").take(10) } }

    /** one message; [parts] (a JSON array: text and picture parts) replaces [content] when given */
    class Msg(val role: String, val content: String, val parts: JSONArray? = null)

    /**
     * Asks Groq through the proxy. With [onDelta] the answer streams in and [onDelta] gets everything so far; returns the whole answer.
     * Mirrors efai.js groqChat: low reasoning effort by default, the install id and version as headers.
     */
    fun groq(model: String, system: String, messages: List<Msg>, installId: String, version: String, maxTokens: Int = 600, temperature: Double = 0.2, effort: String = "low", cancelled: () -> Boolean = { false }, onDelta: ((String) -> Unit)? = null, act: Act = Act(), again: Boolean = false): String {
        val msgs = JSONArray().put(JSONObject().put("role", "system").put("content", system)); for (m in messages) msgs.put(JSONObject().put("role", m.role).put("content", m.parts ?: m.content))
        val body = JSONObject().put("model", model).put("messages", msgs).put("max_tokens", maxTokens).put("temperature", temperature).put("stream", onDelta != null).put("effort", effort)
        val headers = mapOf("content-type" to "application/json", "Origin" to ORIGIN, "x-pagae-id" to installId, "x-pagae-v" to version, "x-pagae-act" to act.id)
        val all = StringBuilder(); val plain = StringBuilder()
        val (status, err) = try {
            transport.post(PROXY, headers, body.toString(), cancelled) { line ->
                if (onDelta == null) { plain.append(line).append('\n'); return@post }
                val l = line.trim(); if (!l.startsWith("data:")) return@post; val d = l.substring(5).trim(); if (d == "[DONE]") return@post
                val t = try { JSONObject(d).getJSONArray("choices").getJSONObject(0).optJSONObject("delta")?.optString("content", "") ?: "" } catch (_: Exception) { "" }
                if (t.isNotEmpty()) { all.append(t); onDelta(all.toString()) }
            }
        } catch (e: Failure) { throw e } catch (_: Exception) { if (cancelled()) throw Failure(Failure.Kind.CANCELLED); throw Failure(Failure.Kind.OFFLINE) }
        if (cancelled()) throw Failure(Failure.Kind.CANCELLED)
        (transport as? HttpTransport)?.credits?.let { Credits.note(it) }
        if (status == 402 && code(err) == "action" && !again) { act.id = Act.newId(); return groq(model, system, messages, installId, version, maxTokens, temperature, effort, cancelled, onDelta, act, true) }
        if (status !in 200..299) throw failure(status, err)
        val out = if (onDelta != null) all.toString() else try { JSONObject(plain.toString()).getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content", "") } catch (_: Exception) { "" }
        if (out.isBlank()) throw Failure(Failure.Kind.EMPTY); return out.trim()
    }

    /** asks Claude directly with the reader's own key (not streamed, as in the web app) */
    fun claude(key: String, model: String, system: String, messages: List<Msg>, maxTokens: Int = 700, cancelled: () -> Boolean = { false }): String {
        val msgs = JSONArray(); for (m in messages) msgs.put(JSONObject().put("role", m.role).put("content", m.parts ?: m.content))
        val body = JSONObject().put("model", model).put("max_tokens", maxTokens).put("system", system).put("messages", msgs)
        val headers = mapOf("content-type" to "application/json", "x-api-key" to key, "anthropic-version" to "2023-06-01")
        val text = StringBuilder()
        val (status, _) = try { transport.post(CLAUDE, headers, body.toString(), cancelled) { text.append(it).append('\n') } } catch (_: Exception) { if (cancelled()) throw Failure(Failure.Kind.CANCELLED); throw Failure(Failure.Kind.OFFLINE) }
        if (cancelled()) throw Failure(Failure.Kind.CANCELLED)
        if (status == 401) throw Failure(Failure.Kind.CLAUDE_KEY, status)
        if (status !in 200..299) throw Failure(Failure.Kind.OTHER, status)
        val out = try { val c = JSONObject(text.toString()).optJSONArray("content") ?: JSONArray(); (0 until c.length()).map { c.getJSONObject(it) }.filter { it.optString("type") == "text" }.joinToString("\n") { it.optString("text") }.trim() } catch (_: Exception) { "" }
        if (out.isEmpty()) throw Failure(Failure.Kind.EMPTY); return out
    }

    companion object {
        const val PROXY = "https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/chat"
        const val ORIGIN = "https://appassets.androidplatform.net"
        const val CLAUDE = "https://api.anthropic.com/v1/messages"
        val MODELS = setOf("openai/gpt-oss-20b", "openai/gpt-oss-120b")
        /** the picture-reading model the proxy allows (pages as images: scans, charts, figures) */
        const val VISION = "qwen/qwen3.8-27b"
        /** a page picture for Groq (OpenAI style) */
        fun groqImage(prompt: String, dataUrl: String) = JSONArray().put(JSONObject().put("type", "text").put("text", prompt)).put(JSONObject().put("type", "image_url").put("image_url", JSONObject().put("url", dataUrl)))
        /** a page picture for Claude (base64 source) */
        fun claudeImage(prompt: String, dataUrl: String) = JSONArray().put(JSONObject().put("type", "image").put("source", JSONObject().put("type", "base64").put("media_type", "image/jpeg").put("data", dataUrl.substringAfter("base64,"))))
            .put(JSONObject().put("type", "text").put("text", prompt))
        /** the proxy's answer to a failed request, sorted the way efai.js words it */
        private fun code(body: String) = try { JSONObject(body).optJSONObject("error")?.optString("code", "") ?: "" } catch (_: Exception) { "" }
        fun failure(status: Int, body: String): Failure {
            val raw = try { JSONObject(body).optJSONObject("error")?.optString("message", "") ?: "" } catch (_: Exception) { "" }
            val code = try { JSONObject(body).optJSONObject("error")?.optString("code", "") ?: "" } catch (_: Exception) { "" }
            if (status == 402 && code == "credits") { Credits.note(try { JSONObject(body).optJSONObject("error")?.optInt("balance", 0) ?: 0 } catch (_: Exception) { 0 }); return Failure(Failure.Kind.CREDITS, status, raw) }
            val kind = when {
                status == 401 || status == 403 || status == 502 -> Failure.Kind.UNAVAILABLE
                status == 429 && (code == "daily_user" || raw == "Daily limit for this phone reached") -> Failure.Kind.DAILY_USER
                status == 429 && (code == "daily" || raw == "Daily limit reached") -> Failure.Kind.DAILY_ALL
                status == 429 -> Failure.Kind.BUSY
                status == 413 -> Failure.Kind.TOO_LONG
                else -> Failure.Kind.OTHER
            }
            return Failure(kind, status, raw)
        }
    }
}

/** the real transport: HttpURLConnection, read line by line so a streamed answer shows as it comes; stops when [cancelled] says so */
class HttpTransport : EfaiClient.Transport {
    @Volatile private var live: HttpURLConnection? = null
    /** the questions left, as the server said with the last answer (null: not counted) */
    @Volatile var credits: Int? = null; private set
    fun abort() { try { live?.disconnect() } catch (_: Exception) { } }
    override fun post(url: String, headers: Map<String, String>, body: String, cancelled: () -> Boolean, onLine: (String) -> Unit): Pair<Int, String> {
        val c = URL(url).openConnection() as HttpURLConnection; live = c
        try {
            c.requestMethod = "POST"; c.connectTimeout = 15_000; c.readTimeout = 90_000; c.doOutput = true; c.useCaches = false
            for ((k, v) in headers) c.setRequestProperty(k, v)
            c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val status = c.responseCode
            credits = c.getHeaderField("x-pagae-credits")?.toIntOrNull()
            if (status !in 200..299) { val e = try { (c.errorStream ?: c.inputStream).bufferedReader(Charsets.UTF_8).use { it.readText().take(4000) } } catch (_: Exception) { "" }; return status to e }
            BufferedReader(InputStreamReader(c.inputStream, Charsets.UTF_8)).use { r -> while (true) { if (cancelled()) break; val line = r.readLine() ?: break; onLine(line) } }
            return status to ""
        } finally { live = null; c.disconnect() }
    }
}
