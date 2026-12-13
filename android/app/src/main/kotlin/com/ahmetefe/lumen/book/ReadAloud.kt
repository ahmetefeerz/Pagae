package com.ahmetefe.lumen.book

/**
 * Reading a book aloud, page by page: cuts a page's text into pieces a speech engine handles well (whole sentences, never
 * longer than [MAX] characters), keeps the place, and says when the page is finished. Pure Kotlin; the voice lives elsewhere.
 */
class ReadAloud {
    private var parts: List<String> = emptyList(); private var at = 0
    var page = -1; private set
    val active get() = page >= 0
    val remaining get() = (parts.size - at).coerceAtLeast(0)

    /** starts on [pageIndex] with its text; returns false when there is nothing to read on it */
    fun start(pageIndex: Int, text: String?): Boolean { page = pageIndex; parts = split(text ?: ""); at = 0; return parts.isNotEmpty() }
    /** the next piece to speak, or null when the page is done */
    fun next(): String? = if (at < parts.size) parts[at++] else null
    fun stop() { page = -1; parts = emptyList(); at = 0 }

    companion object {
        const val MAX = 260
        private val END = Regex("(?<=[.!?…。！？])[\"'”’)\\]]*\\s+")
        /** joins lines broken by the page layout (and words hyphenated across them), then splits at sentence ends */
        fun split(text: String): List<String> {
            val flat = text.replace("\r", "").replace(Regex("(\\p{L})-\\n(\\p{Ll})"), "$1$2").replace(Regex("\\n{2,}"), ". ").replace('\n', ' ').replace(Regex("\\s+"), " ").replace(Regex("\\.\\s*\\.\\s"), ". ").trim()
            if (flat.isEmpty()) return emptyList()
            val out = ArrayList<String>()
            for (s in flat.split(END)) {
                var rest = s.trim()
                while (rest.length > MAX) {                                  // a sentence too long for one breath: cut at a comma or a space
                    var cut = rest.lastIndexOfAny(charArrayOf(',', ';', ':'), MAX); if (cut < MAX / 3) cut = rest.lastIndexOf(' ', MAX); if (cut < MAX / 3) cut = MAX - 1
                    out.add(rest.substring(0, cut + 1).trim()); rest = rest.substring(cut + 1).trim()
                }
                if (rest.any { it.isLetterOrDigit() }) out.add(rest)
            }
            return out
        }
    }
}
