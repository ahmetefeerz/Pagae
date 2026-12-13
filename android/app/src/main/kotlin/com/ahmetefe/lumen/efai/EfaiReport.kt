package com.ahmetefe.lumen.efai

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * "Report" under an Efai answer (Google Play asks AI apps for an in-app way to flag an answer), as the web's report.js: the
 * reason, the first 600 characters of the answer, the app version, the anonymous install id and the mode. Nothing else (no
 * document, no question). If the server cannot be reached the report waits on the phone and goes with the next one.
 */
object EfaiReport {
    const val URL_ = "https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/report"
    val REASONS = listOf("wrong", "harmful", "offensive", "other")
    private const val KEY = "queue"

    /** the report as it is sent (fields cut to the server's limits) */
    fun make(reason: String, answer: String, version: String, installId: String, mode: String, at: String): JSONObject? {
        if (reason !in REASONS) return null
        return JSONObject().put("reason", reason).put("answer", answer.trim().take(600)).put("v", version.take(12)).put("id", installId.take(64)).put("model", mode.take(40)).put("at", at.take(30))
    }
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("efai_reports", Context.MODE_PRIVATE)
    fun queue(ctx: Context): List<JSONObject> = try { val a = JSONArray(prefs(ctx).getString(KEY, "[]")); (0 until a.length()).mapNotNull { a.optJSONObject(it) } } catch (_: Exception) { emptyList() }
    private fun setQueue(ctx: Context, q: List<JSONObject>) { prefs(ctx).edit().putString(KEY, JSONArray(q.takeLast(20)).toString()).apply() }

    /** adds a report and sends everything waiting (off the UI thread); true when nothing is left waiting */
    fun send(ctx: Context, r: JSONObject, post: (JSONObject) -> Int = ::post): Boolean { setQueue(ctx, queue(ctx) + r); return flush(ctx, post) }
    fun flush(ctx: Context, post: (JSONObject) -> Int = ::post): Boolean {
        val left = ArrayList<JSONObject>(); for (r in queue(ctx)) { val s = try { post(r) } catch (_: Exception) { -1 }; if (s !in 200..299 && s != 400) left.add(r) }   // 400: the server will never take it
        setQueue(ctx, left); return left.isEmpty()
    }
    private fun post(r: JSONObject): Int {
        val c = URL(URL_).openConnection() as HttpURLConnection
        return try { c.requestMethod = "POST"; c.connectTimeout = 8000; c.readTimeout = 10000; c.doOutput = true
            c.setRequestProperty("content-type", "application/json"); c.setRequestProperty("Origin", EfaiClient.ORIGIN)
            c.outputStream.use { it.write(r.toString().toByteArray()) }; c.responseCode } finally { c.disconnect() }
    }
}
