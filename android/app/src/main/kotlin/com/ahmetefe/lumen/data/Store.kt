package com.ahmetefe.lumen.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Transaction
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest

/**
 * The app's own data, owned by Kotlin from K6-G on (Room + the book files in the app's private folder). It holds exactly what
 * the web app kept, in the web app's own formats, so nothing is lost or reinterpreted on the way:
 *  - records: each book's record (title, type, pages, position, cover, collections…) as the web stored it, without its bytes;
 *  - book files: the bytes of each book in files/books, with their size and SHA-256;
 *  - kv: the web's settings (localStorage "lumen.*") and its per-book data store (marks, recognised text, study decks, Efai
 *    conversations, translations, signature) under the same keys;
 *  - themes: the reader's own desk themes.
 */
@Entity(tableName = "records") data class RecordRow(@PrimaryKey val id: String, val json: String)
@Entity(tableName = "bookfiles") data class FileRow(@PrimaryKey val id: String, val path: String, val size: Long, val sha: String)
@Entity(tableName = "kv") data class KvRow(@PrimaryKey val k: String, val v: String, val at: Long)
@Entity(tableName = "themes") data class ThemeRow(@PrimaryKey val id: String, val json: String)

@Dao
abstract class StoreDao {
    @Query("SELECT * FROM records") abstract fun records(): List<RecordRow>
    @Query("SELECT * FROM records WHERE id = :id") abstract fun record(id: String): RecordRow?
    @Insert(onConflict = OnConflictStrategy.REPLACE) abstract fun putRecords(r: List<RecordRow>)
    @Query("DELETE FROM records WHERE id = :id") abstract fun delRecord(id: String)
    @Query("SELECT * FROM bookfiles") abstract fun files(): List<FileRow>
    @Query("SELECT * FROM bookfiles WHERE id = :id") abstract fun file(id: String): FileRow?
    @Insert(onConflict = OnConflictStrategy.REPLACE) abstract fun putFiles(r: List<FileRow>)
    @Query("DELETE FROM bookfiles WHERE id = :id") abstract fun delFile(id: String)
    @Query("SELECT v FROM kv WHERE k = :k") abstract fun kv(k: String): String?
    @Query("SELECT k FROM kv WHERE k >= :prefix AND k < :prefix || '\uFFFF' AND k NOT LIKE '%' || char(31) || '#%'") abstract fun kvKeys(prefix: String): List<String>
    @Query("SELECT v FROM kv WHERE k >= :from AND k < :to ORDER BY k") abstract fun kvRange(from: String, to: String): List<String>
    @Query("SELECT * FROM kv WHERE k >= :from AND k < :to") abstract fun kvRows(from: String, to: String): List<KvRow>
    @Query("DELETE FROM kv WHERE k >= :from AND k < :to") abstract fun delKvRange(from: String, to: String)
    @Query("SELECT k FROM kv WHERE at > :t AND k NOT LIKE '%' || char(31) || '#%'") abstract fun kvChangedSince(t: Long): List<String>
    @Query("SELECT COUNT(*) FROM kv WHERE k NOT LIKE '%' || char(31) || '#%'") abstract fun kvCount(): Int
    @Insert(onConflict = OnConflictStrategy.REPLACE) abstract fun putKv(r: List<KvRow>)
    @Query("DELETE FROM kv WHERE k = :k") abstract fun delKv(k: String)
    @Query("SELECT * FROM themes") abstract fun themes(): List<ThemeRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) abstract fun putThemes(r: List<ThemeRow>)
    @Query("DELETE FROM records") abstract fun clearRecords()
    @Query("DELETE FROM bookfiles") abstract fun clearFiles()
    @Query("DELETE FROM kv") abstract fun clearKv()
    @Query("DELETE FROM themes") abstract fun clearThemes()
    /** everything a migration brings, in one transaction: either all of it is there afterwards or none of it */
    @Transaction open fun replaceAll(records: List<RecordRow>, files: List<FileRow>, kv: List<KvRow>, themes: List<ThemeRow>) {
        clearRecords(); clearFiles(); clearKv(); clearThemes(); putRecords(records); putFiles(files); for (part in kv.chunked(500)) putKv(part); putThemes(themes)
    }
}

object Store {
    /** values longer than this many characters are kept in parts (a database row must stay well under the 2 MB a cursor can hold) */
    const val PART = 300_000
    private const val SEP = '\u001f'
    /** the rows that hold one value: itself, or a marker row and its parts ("key␟#00001", …) */
    fun kvRows(k: String, v: String, at: Long): List<KvRow> = if (v.length <= PART) listOf(KvRow(k, v, at)) else {
        val parts = (0 until v.length step PART).map { v.substring(it, minOf(v.length, it + PART)) }
        listOf(KvRow(k, "${SEP}parts:${parts.size}", at)) + parts.mapIndexed { i, p -> KvRow(k + SEP + "#" + (i + 1).toString().padStart(5, '0'), p, at) } }
    fun getKv(ctx: Context, k: String): String? { val d = dao(ctx); val v = d.kv(k) ?: return null
        if (!v.startsWith("${SEP}parts:")) return v; val n = v.substringAfter("parts:").toIntOrNull() ?: return null
        val parts = d.kvRange(k + SEP + "#", k + SEP + "$"); return if (parts.size == n) parts.joinToString("") else null }
    fun putKv(ctx: Context, k: String, v: String) { val d = dao(ctx); PagaeDb.get(ctx).runInTransaction { d.delKvRange(k + SEP, k + SEP + "\uFFFF"); d.putKv(kvRows(k, v, System.currentTimeMillis())) } }
    fun delKv(ctx: Context, k: String) { val d = dao(ctx); PagaeDb.get(ctx).runInTransaction { d.delKv(k); d.delKvRange(k + SEP, k + SEP + "\uFFFF") } }
    fun booksDir(ctx: Context) = File(ctx.filesDir, "books").apply { mkdirs() }
    /** a book's file name: never the id itself (ids come from the web and are not trusted as paths) */
    fun nameFor(id: String) = MessageDigest.getInstance("SHA-256").digest(("book:" + id).toByteArray()).take(16).joinToString("") { "%02x".format(it) } + ".bin"
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("store", Context.MODE_PRIVATE)
    /** when the web app's data was taken over (ms), or 0 */
    fun migratedAt(ctx: Context) = prefs(ctx).getLong("migrated", 0L)
    fun markMigrated(ctx: Context, at: Long, summary: String) { prefs(ctx).edit().putLong("migrated", at).putString("summary", summary).apply() }
    /** v58/v59 changes were given back to the web app */
    fun handedBackAt(ctx: Context) = prefs(ctx).getLong("handedBack", 0L)
    fun markHandedBack(ctx: Context) { prefs(ctx).edit().putLong("handedBack", System.currentTimeMillis()).putLong("migrated", 0L).apply() }
    fun summary(ctx: Context) = prefs(ctx).getString("summary", "") ?: ""
    fun dao(ctx: Context) = PagaeDb.get(ctx).store()
    /** a record's id as a string (numbers as the web wrote them) */
    /** the web app's book id as text (numbers without a fraction, as the web app writes them) */
    fun idOrNull(o: JSONObject): String? { val v = o.opt("id") ?: return null; val s = (if (v is Number) (if (v.toDouble() == Math.floor(v.toDouble())) v.toLong().toString() else v.toString()) else v.toString()).trim()
        return s.takeIf { it.isNotEmpty() && it.length <= 120 } }
    fun idOf(o: JSONObject) = idOrNull(o) ?: ""
    /** a book's bytes, checked against the stored size (null when missing or damaged) */
    fun fileOf(ctx: Context, id: String): File? { val r = dao(ctx).file(id) ?: return null; val f = File(booksDir(ctx), r.path); return if (f.isFile && f.length() == r.size) f else null }
    fun record(ctx: Context, id: String): JSONObject? = dao(ctx).record(id)?.let { try { JSONObject(it.json) } catch (_: Exception) { null } }
    fun sha256(f: File): String { val md = MessageDigest.getInstance("SHA-256"); f.inputStream().use { s -> val b = ByteArray(1 shl 16); while (true) { val n = s.read(b); if (n < 0) break; md.update(b, 0, n) } }
        return md.digest().joinToString("") { "%02x".format(it) } }
}
