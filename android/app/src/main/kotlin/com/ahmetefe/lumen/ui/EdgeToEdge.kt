package com.ahmetefe.lumen.ui

import androidx.activity.ComponentActivity
import androidx.core.view.WindowCompat

/**
 * Android 15+ draws every app edge to edge. Every screen asks for the same on older versions too (androidx.core's
 * enableEdgeToEdge: see-through bars, no contrast scrim, the cut-out used as on Android 15), so all phones look and behave
 * alike. The bar icons stay light over the app's dark window, as before. The screens keep their controls clear of the bars
 * themselves (safeDrawingPadding / their inset listeners), as they already do on Android 15.
 * One shared entry point for all screens, so the app has a single place that touches the system bars.
 */
fun ComponentActivity.edgeToEdge() = WindowCompat.enableEdgeToEdge(window)
