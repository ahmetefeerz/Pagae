package com.ahmetefe.lumen.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VaultTest {
    @Test fun onlyLibraryKeysAreTaken() {
        for (k in listOf("rec:b1", "kv:lumen.hl.b1", "ls:lumen.theme")) assertTrue(k, Vault.allowed(k))
        for (k in listOf("", "rec:", "vh:rec:b1", "x:y", "rec:" + "a".repeat(201))) assertFalse(k, Vault.allowed(k))
    }
    @Test fun aCopyLeavesRoomOnThePhone() {
        assertTrue(Vault.roomFor(Vault.KEEP_FREE + 10, 10)); assertFalse(Vault.roomFor(Vault.KEEP_FREE + 9, 10)); assertFalse(Vault.roomFor(5, 10))
    }
    @Test fun longValuesAreSplitAndTheHashRowStaysApart() {
        val v = "x".repeat(Store.PART * 2 + 5); val rows = Store.kvRows("rec:b1", v, 1L)
        assertEquals(4, rows.size); assertEquals(v, rows.drop(1).joinToString("") { it.v }); assertTrue(rows.all { it.k < "vh:" })
    }
}
