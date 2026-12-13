package com.ahmetefe.lumen.efai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** what a report carries (and does not), cut to the server's limits */
class EfaiReportTest {
    @Test fun report_fields() {
        assertNull(EfaiReport.make("evil", "x", "1", "id", "groq", "t"))
        val r = EfaiReport.make("wrong", "  " + "a".repeat(900), "1.0.57-very-long-version", "i".repeat(100), "groq", "2026-11-18T10:00:00Z")!!
        assertEquals(setOf("reason", "answer", "v", "id", "model", "at"), r.keys().asSequence().toSet())
        assertEquals(600, r.getString("answer").length); assertEquals(12, r.getString("v").length); assertEquals(64, r.getString("id").length)
    }
}
