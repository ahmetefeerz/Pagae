package com.ahmetefe.lumen.efai

/** "Q: … / A: …" pairs in an Efai answer, as flashcards for the book's study deck (chat.js CARD_RE, Turkish, German and Spanish labels too) */
object EfaiCards {
    private val RE = Regex("(?:^|\\n)\\s*(?:[-*\\d.)]+\\s*)?(?:\\*\\*)?(?:Q|S|Soru|Question|F|Frage|P|Pregunta)\\s*\\d*\\s*[:：]\\s*(?:\\*\\*)?([^\\n]+?)\\s*(?:/|\\n\\s*(?:[-*]\\s*)?(?:\\*\\*)?)\\s*(?:A|C|Cevap|Answer|Antwort|R|Respuesta)\\s*\\d*\\s*[:：]\\s*(?:\\*\\*)?([^\\n]+)", RegexOption.IGNORE_CASE)
    /** (front, back, page) for each pair found */
    fun parse(text: String, page: Int): List<Triple<String, String, Int>> = RE.findAll(text).map { m -> Triple(m.groupValues[1].replace("**", "").trim(), m.groupValues[2].replace("**", "").trim(), page) }
        .filter { it.first.isNotEmpty() && it.second.isNotEmpty() }.take(50).toList()
}
