# the on-device tests of the shrunk build: keep the test classes themselves, warn about nothing they reference
-dontwarn **
-keep class com.ahmetefe.lumen.ShellTest { *; }
-keep class com.ahmetefe.lumen.EngineTest { *; }
-keep class com.ahmetefe.lumen.OfficeOnPhoneTest { *; }
-keep class com.ahmetefe.lumen.LightBookOnPhoneTest { *; }
-keep class com.ahmetefe.lumen.IntroFilmTest { *; }
