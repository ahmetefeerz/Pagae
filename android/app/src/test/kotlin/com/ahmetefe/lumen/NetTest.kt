package com.ahmetefe.lumen

import com.ahmetefe.lumen.net.Net
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NetTest {
    private val hub = "https://example.test/api"
    @Test fun only_the_two_known_servers_can_be_reached() {
        assertEquals("https://efai-proxy.vercel.app/v1/chat", Net.address("efai", "/v1/chat", hub))
        assertEquals("https://example.test/api/feed?before=12&kind=quote", Net.address("hub", "/feed?before=12&kind=quote", hub))
        assertEquals("https://example.test/api/index.php?r=auth/login", Net.address("hub", "/index.php?r=auth/login", hub))
        assertNull(Net.address("https://evil.test", "/x", hub)); assertNull(Net.address("other", "/x", hub))
    }
    @Test fun a_path_cannot_leave_its_server() {
        for (p in listOf("", "x", "//evil.test/x", "/../admin", "/a/../../b", "@evil.test/", "/a b", "/a#b", "/a\\b", "/a\nb", ".evil.test/")) assertNull(p, Net.address("efai", p, hub))
    }
}
