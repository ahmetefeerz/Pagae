package com.ahmetefe.lumen.efai

import org.junit.Assert.assertEquals
import org.junit.Test

/** flashcards found in answers written in the ways the models write them */
class EfaiCardsTest {
    @Test fun pairs_in_several_shapes() {
        val t = "Here are cards:\n1. **Q:** What is a photon?\n**A:** A particle of light.\nSoru 2: Dalga fonksiyonu nedir?\nCevap 2: Olasılık genliği.\n- Frage: Was ist Energie? / Antwort: Arbeitsfähigkeit\nNo card here."
        val c = EfaiCards.parse(t, 4); assertEquals(3, c.size)
        assertEquals("What is a photon?", c[0].first); assertEquals("A particle of light.", c[0].second); assertEquals(4, c[0].third)
        assertEquals("Dalga fonksiyonu nedir?", c[1].first); assertEquals("Olasılık genliği.", c[1].second); assertEquals("Was ist Energie?", c[2].first)
    }
}
