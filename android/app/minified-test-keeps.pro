# only for the testable shrunk build: the test APK uses the Kotlin library the app ships, so it must stay whole there
-keep class kotlin.** { *; }
-keep class kotlinx.coroutines.** { *; }
# the tests also call members the app itself never uses (test hooks): keep them, but still let R8 rename everything
-keep,allowobfuscation class com.ahmetefe.lumen.** { *; }

# the on-device tests read the tools' results back with PdfBox calls the app itself never makes (outlines, form fields, ...).
# Only members of classes the app already keeps are spared (keepclassmembers keeps no class by itself), so this cannot hide a
# class the release build would lose.
-keepclassmembers class com.tom_roush.pdfbox.pdmodel.** { public *; }
