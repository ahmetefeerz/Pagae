package com.ahmetefe.lumen.scan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ScanChoiceTest {
    private val keys = listOf("a", "b", "c", "d", "e", "f", "g")

    @Test fun everyPageIsInByDefault() {
        assertEquals(keys, ScanChoice.chosen(keys, { it }, emptyMap()))
        assertEquals("1-7", ScanChoice.label(keys, emptyMap()))
    }

    @Test fun typedListChoosesPagesOneThreeFiveToSeven() {
        val off = ScanChoice.offFor("1, 3, 5-7", keys)!!.associateWith { true }
        assertEquals(listOf("a", "c", "e", "f", "g"), ScanChoice.chosen(keys, { it }, off))
        assertEquals("1, 3, 5-7", ScanChoice.label(keys, off))
    }

    @Test fun choiceFollowsThePageWhenItMoves() {
        val off = mapOf("b" to true)
        val moved = listOf("b", "a", "c")   // page b moved to the front: still left out
        assertEquals(listOf("a", "c"), ScanChoice.chosen(moved, { it }, off))
        assertEquals("2-3", ScanChoice.label(moved, off))
    }

    @Test fun unreadableOrEmptyListIsRefused() {
        assertNull(ScanChoice.offFor("abc", keys))
        assertNull(ScanChoice.offFor("", keys))
        assertNull(ScanChoice.offFor("20", keys))   // outside 1..7
    }

    @Test fun noPageChosenGivesEmptyLabel() {
        val off = keys.associateWith { true }
        assertEquals(emptyList<String>(), ScanChoice.chosen(keys, { it }, off))
        assertEquals("", ScanChoice.label(keys, off))
    }
}
