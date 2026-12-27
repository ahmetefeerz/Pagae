package com.ahmetefe.lumen.office

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.ahmetefe.lumen.ui.keepCaret
import org.junit.Assert.assertEquals
import org.junit.Test

/** 3.1: letters typed in the Word editor came out in reverse order, because the field was built anew (caret at the start) for each. */
class StudioCaretTest {
    /** a keyboard: puts [c] where the caret is */
    private fun type(f: TextFieldValue, c: Char) = TextFieldValue(f.text.substring(0, f.selection.start) + c + f.text.substring(f.selection.end), TextRange(f.selection.start + 1))

    @Test fun letters_stay_in_the_order_they_are_typed() {
        var f = TextFieldValue("Rapor", TextRange(5)); var stored = "Rapor"
        for (c in " abc") { f = type(f, c); stored = f.text; f = keepCaret(f, stored) }
        assertEquals("Rapor abc", f.text); assertEquals("Rapor abc", stored); assertEquals(TextRange(9), f.selection)
    }

    @Test fun a_text_put_in_from_outside_keeps_the_caret_inside_it() {
        assertEquals(TextRange(3), keepCaret(TextFieldValue("uzun metin", TextRange(10)), "abc").selection)
        assertEquals(TextRange(2, 3), keepCaret(TextFieldValue("uzun metin", TextRange(2, 9)), "abc").selection)
    }
}
