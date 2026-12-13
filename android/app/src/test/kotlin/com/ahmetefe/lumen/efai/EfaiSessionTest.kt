package com.ahmetefe.lumen.efai

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class EfaiSessionTest {
    private class Call(val url: String, val headers: Map<String, String>, val body: JSONObject)
    /** answers with [reply] (streamed as server-sent events when the request asks for a stream) or a status and body */
    private class Fake(var status: Int = 200, var error: String = "", var reply: (JSONObject) -> String = { "Cevap [p.2]." }, var throwIt: Boolean = false) : EfaiClient.Transport {
        val calls = ArrayList<Call>()
        override fun post(url: String, headers: Map<String, String>, body: String, cancelled: () -> Boolean, onLine: (String) -> Unit): Pair<Int, String> {
            val b = JSONObject(body); calls.add(Call(url, headers, b)); if (throwIt) throw java.io.IOException("no network")
            if (status != 200) return status to error
            val text = reply(b)
            if (b.optBoolean("stream")) { for (w in text.chunked(4)) onLine("data: " + JSONObject().put("choices", JSONArray().put(JSONObject().put("delta", JSONObject().put("content", w))))); onLine(""); onLine("data: [DONE]") }
            else if (url.contains("anthropic")) onLine(JSONObject().put("content", JSONArray().put(JSONObject().put("type", "text").put("text", text))).toString())
            else onLine(JSONObject().put("choices", JSONArray().put(JSONObject().put("message", JSONObject().put("content", text)))).toString())
            return 200 to ""
        }
    }
    private val trBook = listOf(
        "Kuantum Fiziğine Giriş. Bu kitap kuantum mekaniğinin temel kavramlarını sade bir dille anlatır ve atom altı dünyayı tanıtır.",
        "Işık hem dalga hem parçacık gibi davranır; buna dalga-parçacık ikiliği denir. Fotoelektrik olay fotonların varlığını kanıtlar.",
        "Heisenberg belirsizlik ilkesi, konum ve momentumun aynı anda kesin olarak bilinemeyeceğini söyler. Ölçüm sistemi etkiler.")
    private fun data(mode: String = "groq", hist: JSONArray = JSONArray(), pages: List<String> = trBook, key: String = "") = EfaiData.parse(JSONObject().put("book", "k1").put("title", "Kuantum").put("pages", JSONArray(pages)).put("page", 1)
        .put("hist", hist).put("mode", mode).put("groqModel", "openai/gpt-oss-120b").put("lang", "auto").put("claudeKey", key).put("installId", "0123456789abcdef-aa").put("version", "1.0").toString())
    private fun run(s: EfaiSession, q: String, deltas: MutableList<String> = ArrayList()) = s.answer(q, "", 1, null, "DEVICE", "KEY", { false }, { }) { deltas.add(it) }

    @Test fun a_question_goes_to_the_proxy_with_passages_and_streams_back() {
        val f = Fake(reply = { "Belirsizlik ilkesi konum ve momentumla ilgilidir [p.3]. Ayrıca [p.9]." }); val s = EfaiSession(data(), EfaiClient(f)); val deltas = ArrayList<String>()
        val t = run(s, "Belirsizlik ilkesi nedir?", deltas)
        assertEquals(1, f.calls.size); val c = f.calls[0]
        assertEquals(EfaiClient.PROXY, c.url); assertEquals(EfaiClient.ORIGIN, c.headers["Origin"]); assertEquals("0123456789abcdef-aa", c.headers["x-pagae-id"]); assertEquals("1.0", c.headers["x-pagae-v"])
        assertFalse("no key ever leaves the app", c.headers.keys.any { it.equals("authorization", true) } || c.body.toString().contains("gsk_"))
        assertEquals("openai/gpt-oss-120b", c.body.getString("model")); assertTrue(c.body.getBoolean("stream")); assertEquals("low", c.body.getString("effort"))
        val msgs = c.body.getJSONArray("messages"); assertEquals("system", msgs.getJSONObject(0).getString("role")); assertEquals(EfaiAsk.SYSTEM, msgs.getJSONObject(0).getString("content"))
        val user = msgs.getJSONObject(msgs.length() - 1).getString("content"); assertTrue(user, user.contains("[p.3] Heisenberg") && user.contains("Question: Belirsizlik ilkesi nedir?"))
        assertTrue("streamed in pieces, citations hidden while it streams", deltas.size > 3 && deltas.none { it.contains("[p.") })
        assertEquals(listOf(3), t.cited); assertTrue(t.pages.contains(3)); assertTrue(t.tokens > 100)
        assertEquals(listOf("user", "bot"), s.hist.map { it.role }); assertTrue(s.changed)
    }

    @Test fun the_last_lines_go_along_as_context() {
        val hist = JSONArray(); for (i in 1..6) hist.put(JSONObject().put("role", if (i % 2 == 1) "user" else "bot").put("text", "satır $i " + "x".repeat(700)))
        val f = Fake(); val s = EfaiSession(data(hist = hist), EfaiClient(f)); run(s, "Işık nedir?")
        val msgs = f.calls[0].body.getJSONArray("messages"); assertEquals(1 + 4 + 1, msgs.length())
        assertEquals("assistant", msgs.getJSONObject(2).getString("role")); assertEquals(500, msgs.getJSONObject(1).getString("content").length)
        assertTrue(msgs.getJSONObject(1).getString("content").startsWith("satır 3"))
    }

    @Test fun a_question_in_another_language_first_asks_for_search_words() {
        val f = Fake(reply = { b -> if (b.getJSONArray("messages").getJSONObject(0).getString("content").startsWith("You turn")) "belirsizlik ilkesi, konum; momentum!" else "Yanıt [p.3]" })
        val s = EfaiSession(data(), EfaiClient(f)); val t = run(s, "What does the book say about the uncertainty of position and momentum?")
        assertEquals(2, f.calls.size); assertFalse(f.calls[0].body.getBoolean("stream")); assertEquals(60, f.calls[0].body.getInt("max_tokens"))
        assertTrue(f.calls[1].body.getJSONArray("messages").let { it.getJSONObject(it.length() - 1).getString("content") }.contains("[p.3]")); assertEquals(listOf(3), t.cited)
    }

    @Test fun without_the_cloud_the_closest_passages_are_shown() {
        val f = Fake(); val s = EfaiSession(data(mode = "device"), EfaiClient(f)); val t = run(s, "fotoelektrik olay")
        assertEquals(0, f.calls.size); assertTrue(t.offline); assertTrue(t.text.startsWith("DEVICE\n\n[p.2]")); assertEquals(listOf(2), t.pages.take(1))
        val k = EfaiSession(data(mode = "claude"), EfaiClient(f)); assertFalse("Claude without a key is not the cloud", k.cloud); assertTrue(run(k, "foton").text.startsWith("KEY"))
    }

    @Test fun claude_is_asked_directly_with_the_readers_key() {
        val f = Fake(reply = { "Claude yanıtı [p.2]" }); val s = EfaiSession(data(mode = "claude", key = "sk-ant-test"), EfaiClient(f)); val t = run(s, "Işık ikiliği nedir?")
        assertEquals(EfaiClient.CLAUDE, f.calls[0].url); assertEquals("sk-ant-test", f.calls[0].headers["x-api-key"]); assertEquals(EfaiAsk.SYSTEM, f.calls[0].body.getString("system")); assertEquals(listOf(2), t.cited)
    }

    @Test fun failures_are_sorted_and_the_question_is_taken_back() {
        fun kind(st: Int, body: String, throwIt: Boolean = false): EfaiClient.Failure.Kind {
            val s = EfaiSession(data(), EfaiClient(Fake(status = st, error = body, throwIt = throwIt)))
            try { run(s, "Işık nedir?"); fail("should fail") } catch (e: EfaiClient.Failure) { assertTrue("the question is taken back", s.hist.isEmpty()); assertFalse("nothing to hand back", s.changed); return e.kind }
            throw AssertionError()
        }
        assertEquals(EfaiClient.Failure.Kind.DAILY_USER, kind(429, """{"error":{"message":"Daily limit for this phone reached","code":"daily_user"}}"""))
        assertEquals(EfaiClient.Failure.Kind.DAILY_ALL, kind(429, """{"error":{"message":"Daily limit reached","code":"daily"}}"""))
        assertEquals(EfaiClient.Failure.Kind.BUSY, kind(429, """{"error":{"message":"Too many requests. Wait a minute.","code":"minute"}}"""))
        assertEquals(EfaiClient.Failure.Kind.UNAVAILABLE, kind(403, """{"error":{"message":"Forbidden"}}"""))
        assertEquals(EfaiClient.Failure.Kind.TOO_LONG, kind(413, ""))
        assertEquals(EfaiClient.Failure.Kind.OFFLINE, kind(200, "", throwIt = true))
        val empty = EfaiSession(data(pages = listOf("", " ")), EfaiClient(Fake()))
        try { run(empty, "Işık"); fail() } catch (e: EfaiSession.Stop) { assertEquals(EfaiSession.Stop.Why.NO_TEXT, e.why) }
    }

    @Test fun finding_pages_needs_no_network_and_history_round_trips() {
        val f = Fake(); val s = EfaiSession(data(), EfaiClient(f)); val hits = s.findPages("dalga parçacık")
        assertEquals(1, hits.first().first); assertEquals(0, f.calls.size)
        val bad = JSONArray().put(JSONObject().put("role", "evil").put("text", "x")).put(JSONObject().put("role", "user").put("text", "")).put(JSONObject().put("role", "bot").put("text", "ok").put("pages", JSONArray(listOf(2, -1))).put("offline", true))
        val d = data(hist = bad); assertEquals(1, d.hist.size); assertEquals(listOf(2), d.hist[0].pages)
        val s2 = EfaiSession(d, EfaiClient(f)); val hj = s2.histJson().getJSONObject(0); assertEquals(listOf("bot", "ok", "[2]", "true"), listOf(hj.getString("role"), hj.getString("text"), hj.getJSONArray("pages").toString(), hj.get("offline").toString()))
        s2.clear(); assertTrue(s2.changed); assertEquals(0, s2.histJson().length())
        assertEquals("a forged install id is dropped", "", EfaiData.parse("""{"installId":"bad id!"}""").installId)
        assertEquals("an unknown model falls back", "openai/gpt-oss-20b", EfaiData.parse("""{"groqModel":"evil/model"}""").groqModel)
    }

    @Test fun a_chosen_part_is_sent_alone_and_pictures_go_to_the_vision_model() {
        val f = Fake(reply = { "Işık ikili davranır [p.2]. Bkz. [p.3]." }); val s = EfaiSession(data(), EfaiClient(f))
        // this page: only page 2's text, with the context system prompt; citations kept to pages that were sent
        val t = s.askCtx(EfaiSession.Ctx.Page, "Explain this clearly, step by step.", "Açıkla", 1, "Answer in Turkish.", "DEVICE", { false }) { }
        val b = f.calls.last().body; val user = b.getJSONArray("messages").getJSONObject(1).getString("content")
        assertEquals(EfaiSession.CTX_SYSTEM, b.getJSONArray("messages").getJSONObject(0).getString("content")); assertTrue(user.startsWith("Document text (page 2):\n[p.2] Işık"))
        assertFalse("other pages are not sent", user.contains("Heisenberg")); assertTrue(user.endsWith("Task: Explain this clearly, step by step.\nAnswer in Turkish."))
        assertEquals(listOf(2), t.pages); assertEquals(listOf(2), t.cited); assertEquals("Açıkla", s.hist[s.hist.size - 2].text)
        // a range shares the budget; a selection is sent as it is
        val parts = s.ctxParts(EfaiSession.Ctx.Range(1, 3, "Bölüm"), 0); assertEquals(listOf(0, 1, 2), parts.map { it.page })
        s.askCtx(EfaiSession.Ctx.Sel("seçilen cümle", 2), "Simplify", "", 0, "Answer in English.", "DEVICE", { false }) { }
        assertTrue(f.calls.last().body.getJSONArray("messages").getJSONObject(1).getString("content").startsWith("Selected text (selection):\n[p.3] seçilen cümle"))
        assertTrue(EfaiSession(data(), EfaiClient(f)).ctxLabel(EfaiSession.Ctx.Range(4, 9, "Giriş"), 0) == "“Giriş”, pages 4–9")
        // an empty page in the cloud: look at it as a picture
        val scan = EfaiSession(data(pages = listOf("", "  ", "x")), EfaiClient(f))
        try { scan.askCtx(EfaiSession.Ctx.Page, "Explain", "", 0, "", "DEVICE", { false }) { }; fail("should look at the picture") } catch (_: EfaiSession.Scan) { }
        val n = f.calls.size; val v = scan.vision(0, "data:image/jpeg;base64,AAAA", "Describe the figure.", "Görsel", "Answer in Turkish.", { false }) { }
        val vb = f.calls[n].body; assertEquals(EfaiClient.VISION, vb.getString("model")); val content = vb.getJSONArray("messages").getJSONObject(1).getJSONArray("content")
        assertEquals("image_url", content.getJSONObject(1).getString("type")); assertEquals("data:image/jpeg;base64,AAAA", content.getJSONObject(1).getJSONObject("image_url").getString("url"))
        assertEquals(listOf(1), v.cited); assertTrue(v.text.endsWith("[p.1]"))
        // on the phone only: the text it would use, no request
        val dev = EfaiSession(data(mode = "device"), EfaiClient(f)); val before = f.calls.size; val o = dev.askCtx(EfaiSession.Ctx.Page, "Explain", "", 1, "", "DEVICE", { false }) { }
        assertTrue(o.offline && o.text.startsWith("DEVICE") && o.text.contains("[p.2]")); assertEquals(before, f.calls.size)
    }
}
