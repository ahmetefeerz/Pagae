package com.ahmetefe.lumen.data

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

/** Settings of the native screens. The web app's own settings live in the web app. */
object NativeSettings {
    private const val SORT = "library_sort"
    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences("pagae_native", Context.MODE_PRIVATE)
    private fun read(p: SharedPreferences) = runCatching { LibrarySort.valueOf(p.getString(SORT, null) ?: "RECENT") }.getOrDefault(LibrarySort.RECENT)
    fun sort(ctx: Context): Flow<LibrarySort> = callbackFlow {
        val p = prefs(ctx); trySend(read(p))
        val l = SharedPreferences.OnSharedPreferenceChangeListener { sp, k -> if (k == SORT) trySend(read(sp)) }
        p.registerOnSharedPreferenceChangeListener(l); awaitClose { p.unregisterOnSharedPreferenceChangeListener(l) }
    }
    fun setSort(ctx: Context, s: LibrarySort) { prefs(ctx).edit().putString(SORT, s.name).apply() }
}
