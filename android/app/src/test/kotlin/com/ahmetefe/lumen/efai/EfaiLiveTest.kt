package com.ahmetefe.lumen.efai

import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/**
 * Talks to the real Pagae proxy once, with exactly what the app sends (origin, install id, version, a streamed request), so the
 * Kotlin client is checked against the live server and not only against a fake. Off by default (it spends from the daily
 * allowance): run with PAGAE_LIVE=1.
 */
class EfaiLiveTest {
    @Test fun the_proxy_answers_the_native_client() {
        assumeTrue(System.getenv("PAGAE_LIVE") == "1")
        System.setProperty("sun.net.http.allowRestrictedHeaders", "true")   // desktop Java refuses to set Origin otherwise; Android's HttpURLConnection does not
        val pages = listOf("Kuantum Fiziğine Giriş. Bu kitap kuantum mekaniğinin temel kavramlarını anlatır.", "Işık hem dalga hem parçacık gibi davranır; buna dalga-parçacık ikiliği denir. Fotoelektrik olay fotonların varlığını kanıtlar.")
        val data = EfaiData.parse(org.json.JSONObject().put("book", "live").put("title", "Kuantum").put("pages", org.json.JSONArray(pages)).put("mode", "groq").put("groqModel", "openai/gpt-oss-20b")
            .put("installId", "pagae-live-test-" + java.util.UUID.randomUUID().toString().take(8)).put("version", "1.0").put("consent", true).toString())
        val s = EfaiSession(data, EfaiClient()); val deltas = ArrayList<String>()
        val t = try { s.answer("Işık nasıl davranır? Kitap ne diyor?", "", 1, null, "D", "K", { false }, { }) { deltas.add(it) } } catch (e: EfaiClient.Failure) { throw AssertionError("proxy said " + e.kind + " " + e.status + " " + e.upstream) }
        println("LIVE answer (" + deltas.size + " pieces): " + t.text.take(300) + " | cited " + t.cited)
        assertTrue("streamed", deltas.size > 1); assertTrue("cites the page that was sent", t.cited.contains(2)); assertTrue(t.text.length > 20)
    }
}
