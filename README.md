<div dir="rtl">

<img src="docs/icon-512.png" width="120" alt="">

# Shadow Office

تطبيق مكتبي عربي للأندرويد: مستندات، وجداول، وقارئ PDF. بدون إعلانات، وبدون حساب، وبدون إذن إنترنت.

## التنزيل
1. افتح [Actions](../../actions/workflows/build.yml) واختر آخر تشغيل ناجح.
2. انزل إلى Artifacts ونزّل `Shadow-Office-APK`، ثم فك الضغط وافتح ملف APK.

لنشره برابط مباشر في صفحة Releases اضغط **Run workflow** في صفحة Actions نفسها.

يحتاج أندرويد 7 أو أحدث، مع نسخة حديثة من Android System WebView.

## المميزات
- **المستندات:** تنسيق، ألوان، قوائم، جداول، صور، بحث واستبدال، وحفظ تلقائي. فتح وحفظ docx.
- **الجداول:** معادلات (SUM و AVERAGE و IF و VLOOKUP وغيرها)، ترتيب، تعبئة، وتنسيق. فتح وحفظ xlsx و csv.
- **القارئ:** 20 فلتر، و13 حركة تقليب منها طي الورقة مثل الكتاب، وعلامات، وفهرس، وتكبير.
- ثيم فاتح وداكن، و8 قوالب، ومحذوفات، ونسخ احتياطي.

## للمطورين
- الواجهة في `app/src/main/assets/www` وغلاف الأندرويد في `app/src/main/java`.
- البناء: `./gradlew assembleRelease`
- فحص الواجهة: `node tests/e2e.cjs` (يحتاج Playwright). فحص المحاكي: `node tests/device.mjs`
- `app/testing.keystore` مفتاح تجريبي معلن. قبل النشر في Google Play أنشئ مفتاحاً خاصاً ولا ترفعه هنا.

</div>
