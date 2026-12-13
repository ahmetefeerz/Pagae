package com.ahmetefe.lumen

import android.app.Application

/**
 * Starts what every screen relies on, once per process, before any screen: the PDF engine. The native screens can be the
 * first thing a process runs (the home screen, or any screen Android brings back after it reclaimed the app's memory), so
 * this cannot live in one activity.
 */
class PagaeApp : Application() {
    override fun onCreate() { super.onCreate(); PdfEngine.init(this) }
}
