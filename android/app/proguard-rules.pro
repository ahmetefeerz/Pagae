# Pagae release rules. Keep this file small: broad keeps defeat R8.
# The web UI calls the native shell through window.LumenNative, i.e. by name at runtime (reflection from JS).
-keepattributes JavascriptInterface,*Annotation*
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
# Readable stack traces for Play Console crash reports: line numbers are kept and R8 (AGP 9) writes the mapping id into the
# source-file attribute, so Play matches each trace to the mapping.txt uploaded inside the AAB. Class names stay hidden.
-keepattributes LineNumberTable
# PdfBox-Android (K6): JPEG 2000 decoding is an optional add-on library we do not ship; PdfBox handles its absence itself.
-dontwarn com.gemalto.jp2.**

# Tesseract4Android: its native code finds these classes, fields and callbacks by name (the library ships no rules of its own)
-keep class com.googlecode.tesseract.android.** { *; }
-keep class com.googlecode.leptonica.android.** { *; }
