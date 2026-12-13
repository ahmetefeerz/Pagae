package com.ahmetefe.lumen.reading

import com.ahmetefe.lumen.efai.EfaiClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

class TranslateTest {
    @Test fun groups_and_replies() {
        val paras = listOf("a".repeat(900), "b".repeat(900), "c".repeat(100), "d".repeat(2000), "e")
        assertEquals(listOf(listOf(0), listOf(1, 2), listOf(3), listOf(4)), Translate.groups(paras))
        assertEquals(listOf("x", "y"), Translate.parse("Here: {\"t\":[\"x\",\"y\"]} done", 2))
        assertNull("wrong count", Translate.parse("{\"t\":[\"x\"]}", 2)); assertNull("not strings", Translate.parse("{\"t\":[1,2]}", 2))
        assertEquals("repaired (trailing comma)", listOf("x", "y"), Translate.parse("{\"t\":[\"x\",\"y\",]}", 2))
        assertEquals(listOf("bir", "iki"), Translate.splitBlock("bir\n\niki", 2)); assertEquals(listOf("tek parça", ""), Translate.splitBlock("tek parça", 2))
        assertEquals("selam", Translate.loose("{\"t\":[\"selam\"]}"))
    }
    /** a fake proxy that answers with the wrong number once: asked again; then a block */
    @Test fun asks_again_then_falls_back_to_a_block() {
        val replies = ArrayDeque(listOf("{\"t\":[\"only one\"]}", "{\"t\":[\"still one\"]}", "First.\n\nSecond."))
        val client = EfaiClient { _, _, _, _, onLine -> val r = replies.removeFirst(); onLine(org.json.JSONObject().put("choices", org.json.JSONArray().put(org.json.JSONObject().put("message", org.json.JSONObject().put("content", r)))).toString()); 200 to "" }
        val got = HashMap<Int, String>(); Translate.run(client, listOf("Birinci.", "İkinci."), "English", "openai/gpt-oss-20b", "id", "1.0", { false }) { g, out -> g.forEachIndexed { k, i -> got[i] = out[k] } }
        assertEquals(mapOf(0 to "First.", 1 to "Second."), got); assertTrue(replies.isEmpty())
    }
    /** the real proxy, as the phone calls it (off by default: PAGAE_LIVE=1) */
    @Test fun translates_through_the_live_proxy() {
        assumeTrue(System.getenv("PAGAE_LIVE") == "1"); System.setProperty("sun.net.http.allowRestrictedHeaders", "true")
        val texts = listOf("Işık hem dalga hem parçacık gibi davranır.", "Ölçüm yapıldığında dalga fonksiyonu çöker.", "Belirsizlik ilkesi, konum ve momentumun aynı anda kesin bilinemeyeceğini söyler.")
        val got = HashMap<Int, String>(); Translate.run(EfaiClient(), texts, "English", "openai/gpt-oss-20b", "pagae-live-test-" + java.util.UUID.randomUUID().toString().take(8), "1.0", { false }) { g, out -> g.forEachIndexed { k, i -> got[i] = out[k] } }
        println("LIVE translation: $got"); assertEquals(3, got.size); assertTrue(got[0]!!.contains("light", true)); assertTrue(got[2]!!.contains("uncertainty", true))
    }
}
