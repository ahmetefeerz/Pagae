package com.ahmetefe.lumen.data

import android.content.Context
import android.util.Base64
import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Transaction
import org.json.JSONArray
import java.io.File
import java.security.MessageDigest

/**
 * The native copy of the library list (Room). Up to version 2 it was only a mirror (rebuilt from the web, so dropping it on the
 * way to version 3 loses nothing); from version 3 on the database also holds the app's own data (Store.kt) and is never dropped: the web app's own storage stays the source of truth and
 * sends this list over the bridge; the books themselves are not copied. Deleting this database loses nothing. When the reader
 * and the importer are native too (K6), the direction turns around and this becomes the one library.
 */
@Entity(tableName = "books")
data class BookRow(
    @PrimaryKey val id: String,
    val title: String,
    val type: String,
    val pages: Int,
    val last: Int,
    val opened: Long,
    val added: Long,
    /** file name of the small cover inside files/lib_covers, or "" */
    @ColumnInfo(defaultValue = "") val cover: String,
    @ColumnInfo(defaultValue = "0") val fav: Boolean = false,
    /** when it was moved to Recently deleted (ms), or 0 */
    @ColumnInfo(defaultValue = "0") val deleted: Long = 0,
    /** the collections it is in, separated by U+001F */
    @ColumnInfo(defaultValue = "") val colls: String = "",
) {
    val collections: List<String> get() = if (colls.isEmpty()) emptyList() else colls.split('\u001f')
    val progress: Float get() = if (pages > 1) (last.toFloat() / (pages - 1)).coerceIn(0f, 1f) else 0f
}

@Dao
abstract class LibraryDao {
    @Query("SELECT * FROM books ORDER BY opened DESC") abstract fun all(): List<BookRow>
    @Query("SELECT COUNT(*) FROM books") abstract fun count(): Int
    @Insert(onConflict = OnConflictStrategy.REPLACE) abstract fun put(rows: List<BookRow>)
    @Query("DELETE FROM books") abstract fun clear()
    @Query("UPDATE books SET title = :title WHERE id = :id") abstract fun rename(id: String, title: String)
    @Query("UPDATE books SET fav = :fav WHERE id = :id") abstract fun setFav(id: String, fav: Boolean)
    @Query("UPDATE books SET deleted = :at WHERE id = :id") abstract fun setDeleted(id: String, at: Long)
    @Transaction open fun replaceAll(rows: List<BookRow>) { clear(); put(rows) }
}

@Database(entities = [BookRow::class, RecordRow::class, FileRow::class, KvRow::class, ThemeRow::class], version = 3, exportSchema = false)
abstract class PagaeDb : RoomDatabase() {
    abstract fun library(): LibraryDao
    abstract fun store(): StoreDao
    companion object {
        @Volatile private var db: PagaeDb? = null
        fun get(ctx: Context): PagaeDb = db ?: synchronized(this) { db ?: Room.databaseBuilder(ctx.applicationContext, PagaeDb::class.java, "pagae-native.db").fallbackToDestructiveMigrationFrom(true, 1, 2).build().also { db = it } }
    }
}

object LibraryStore {
    const val MAX_BOOKS = 5000
    private const val MAX_COVER_BYTES = 120_000
    fun coverDir(ctx: Context) = File(ctx.filesDir, "lib_covers").apply { mkdirs() }

    /** rows parsed from the list the web app sends; anything malformed is skipped, never trusted */
    fun parse(json: String, saveCover: (id: String, dataUrl: String) -> String): List<BookRow> {
        val arr = JSONArray(json); val out = ArrayList<BookRow>(); val seen = HashSet<String>()
        for (i in 0 until minOf(arr.length(), MAX_BOOKS)) {
            val o = arr.optJSONObject(i) ?: continue
            val id = o.optString("id").take(120); if (id.isEmpty() || !seen.add(id)) continue
            val pages = o.optInt("pages", 0).coerceIn(0, 1_000_000)
            out.add(BookRow(id, o.optString("title").take(300).ifBlank { "—" }, o.optString("type").take(12).lowercase(), pages, o.optInt("last", 0).coerceIn(0, maxOf(pages - 1, 0)),
                o.optLong("opened", 0).coerceAtLeast(0), o.optLong("added", 0).coerceAtLeast(0), saveCover(id, o.optString("thumb")), o.optBoolean("fav", false), o.optLong("deleted", 0).coerceAtLeast(0),
                (o.optJSONArray("colls")?.let { c -> (0 until minOf(c.length(), 40)).map { c.optString(it).replace('\u001f', ' ').trim().take(60) }.filter { it.isNotEmpty() }.distinct() } ?: emptyList()).joinToString("\u001f")))
        }
        return out
    }
    /** the web's book records (as the store keeps them) in the list shape [parse] reads (the web's own snapshot mapping) */
    fun listFromRecords(recs: List<org.json.JSONObject>): JSONArray = JSONArray().apply { for (b in recs) { val id = Store.idOrNull(b) ?: continue
        val thumb = b.optString("thumb").takeIf { it.startsWith("data:image/") && it.length < 80000 } ?: ""
        put(org.json.JSONObject().put("id", id).put("title", b.optString("title")).put("type", b.optString("type")).put("pages", b.optInt("count")).put("last", b.optInt("last"))
            .put("opened", b.optLong("opened")).put("added", b.optLong("added").takeIf { it > 0 } ?: b.optLong("created")).put("fav", b.optBoolean("fav")).put("deleted", b.optLong("deleted"))
            .put("colls", b.optJSONArray("colls") ?: JSONArray()).put("thumb", thumb)) } }
    /** "data:image/jpeg;base64,...." -> bytes, or null when it is not a small JPEG/PNG/WebP picture */
    fun coverBytes(dataUrl: String): ByteArray? {
        if (!dataUrl.startsWith("data:image/")) return null; val comma = dataUrl.indexOf(','); if (comma < 0 || !dataUrl.substring(0, comma).endsWith(";base64")) return null
        val b = try { Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT) } catch (_: Exception) { return null }
        if (b.size < 16 || b.size > MAX_COVER_BYTES) return null
        val jpeg = b[0] == 0xFF.toByte() && b[1] == 0xD8.toByte(); val png = b[0] == 0x89.toByte() && b[1] == 'P'.code.toByte(); val webp = b[0] == 'R'.code.toByte() && b[8] == 'W'.code.toByte()
        return if (jpeg || png || webp) b else null
    }
    private fun nameFor(id: String) = MessageDigest.getInstance("SHA-256").digest(id.toByteArray()).take(12).joinToString("") { "%02x".format(it) } + ".img"

    /** replaces the native copy with [json]; returns the number of books, or -1. Call from a worker thread. */
    fun replace(ctx: Context, json: String): Int = try {
        val dir = coverDir(ctx); val keep = HashSet<String>()
        val rows = parse(json) { id, url -> val b = coverBytes(url); if (b == null) "" else { val n = nameFor(id); File(dir, n).writeBytes(b); keep.add(n); n } }
        PagaeDb.get(ctx).library().replaceAll(rows)
        dir.listFiles()?.forEach { if (it.name !in keep) it.delete() }
        rows.size
    } catch (_: Throwable) { -1 }
}

enum class LibrarySort { RECENT, TITLE, PROGRESS }

/** which shelf is shown: every book, the favourites, or one collection ("c:" + its name) */
const val VIEW_ALL = "all"; const val VIEW_FAV = "fav"; const val VIEW_TRASH = "trash"
fun inView(r: BookRow, view: String) = if (view == VIEW_TRASH) r.deleted != 0L else r.deleted == 0L && when { view == VIEW_ALL -> true; view == VIEW_FAV -> r.fav; view.startsWith("c:") -> view.substring(2) in r.collections; else -> true }
/** the collections that exist, by name */
fun collectionsOf(rows: List<BookRow>) = rows.filter { it.deleted == 0L }.flatMap { it.collections }.distinct().sortedWith(String.CASE_INSENSITIVE_ORDER)

/**
 * What the reader did on the native shelf, in the order done. Each entry says what a book should be after it (not "toggle"),
 * so applying the list twice changes nothing. The web app, which still owns the library, applies it when the shelf closes.
 */
class LibraryOps {
    private val list = ArrayList<org.json.JSONObject>()
    val isEmpty get() = list.isEmpty()
    /** a usable title, or null: trimmed, inner spaces collapsed, at most 120 characters */
    fun title(raw: String): String? = raw.trim().replace(Regex("\\s+"), " ").take(120).ifEmpty { null }
    fun rename(row: BookRow, raw: String): BookRow? { val t = title(raw) ?: return null; if (t == row.title) return null; list.add(org.json.JSONObject().put("op", "rename").put("id", row.id).put("title", t)); return row.copy(title = t) }
    fun favorite(row: BookRow, on: Boolean): BookRow { list.add(org.json.JSONObject().put("op", "fav").put("id", row.id).put("value", on)); return row.copy(fav = on) }
    /** moves a book to Recently deleted (the web app keeps it there for 30 days) */
    fun trash(row: BookRow, now: Long): BookRow { list.add(org.json.JSONObject().put("op", "trash").put("id", row.id).put("at", now)); return row.copy(deleted = now) }
    fun restore(row: BookRow): BookRow { list.add(org.json.JSONObject().put("op", "restore").put("id", row.id)); return row.copy(deleted = 0) }
    fun json(): String = org.json.JSONArray(list).toString()
}

/** the list as the screen shows it: filtered by the search words, then sorted */
fun arrange(all: List<BookRow>, query: String, sort: LibrarySort, view: String = VIEW_ALL): List<BookRow> {
    val rows = all.filter { inView(it, view) }
    val fold = { s: String -> com.ahmetefe.lumen.text.PageText.foldChar(s) }; val words = fold(query.trim()).split(Regex("\\s+")).filter { it.isNotEmpty() }
    val hit = if (words.isEmpty()) rows else rows.filter { r -> val t = fold(r.title); words.all { t.contains(it) } }
    return when (sort) {
        LibrarySort.RECENT -> hit.sortedByDescending { it.opened }
        LibrarySort.TITLE -> hit.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.title })
        LibrarySort.PROGRESS -> hit.sortedWith(compareByDescending<BookRow> { it.progress }.thenByDescending { it.opened })
    }
}
