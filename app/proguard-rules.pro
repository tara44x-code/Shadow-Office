# الكود مفتوح أصلاً، فالهدف إزالة غير المستخدم فقط
-dontobfuscate
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keep class com.tom_roush.** { *; }
-dontwarn com.tom_roush.**
-dontwarn com.gemalto.**
-dontwarn org.bouncycastle.**
-keep class com.github.junrar.** { *; }
-dontwarn com.github.junrar.**
-dontwarn org.slf4j.**
