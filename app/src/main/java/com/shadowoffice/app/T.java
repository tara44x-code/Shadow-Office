package com.shadowoffice.app;

import android.content.Context;

import java.util.HashMap;
import java.util.Map;

/** لغة النصوص التي يعرضها أندرويد نفسه. الواجهة ترسل اللغة المختارة. */
final class T {
    private static final Map<String, String> EN = new HashMap<>();
    private static volatile boolean en;

    static void load(Context c) {
        boolean ar = c.getResources().getConfiguration().getLocales().get(0).getLanguage().matches("ar|fa|ur|ku|ckb");
        try { // من حدّث التطبيق تبقى لغته عربية كما كانت
            android.content.pm.PackageInfo i = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            ar |= i.firstInstallTime != i.lastUpdateTime;
        } catch (Exception ignored) { }
        en = "en".equals(c.getSharedPreferences("ui", Context.MODE_PRIVATE).getString("lang", ar ? "ar" : "en"));
    }
    static void set(Context c, String lang) { en = "en".equals(lang); c.getSharedPreferences("ui", Context.MODE_PRIVATE).edit().putString("lang", en ? "en" : "ar").apply(); }
    static boolean en() { return en; }

    static String r(String s) { String e = en ? EN.get(s) : null; return e == null ? s : e; }

    private static void p(String a, String b) { EN.put(a, b); }
    static {
        p("التالي", "Next");
        p("إنهاء", "Stop");
        p("افتح إعدادات الجهاز وابحث عن: تحويل النص إلى كلام", "Open device settings and look for: text-to-speech");
        p("مجلد", "Folder");
        p("تم", "Done");
        p("مسح", "Delete");
        p("استخدام البصمة", "Use fingerprint");
        p("إلغاء", "Cancel");
        p("اختر رمزاً من 4 إلى 8 أرقام", "Choose a PIN of 4 to 8 digits");
        p("اكتب الرمز الحالي", "Enter your current PIN");
        p("اكتب الرمز", "Enter your PIN");
        p("الرمز 4 أرقام على الأقل", "The PIN needs at least 4 digits");
        p("اكتب الرمز مرة ثانية للتأكيد", "Enter the PIN again to confirm");
        p("الرمزان مختلفان. اختر رمزاً من جديد", "The PINs don’t match. Choose one again");
        p("محاولات كثيرة. انتظر ", "Too many tries. Seconds to wait: ");
        p(" ثانية", "");
        p("رمز خاطئ. انتظر ", "Wrong PIN. Seconds to wait: ");
        p("رمز خاطئ، حاول مرة ثانية", "Wrong PIN, try again");
        p("اختر رمزاً جديداً من 4 إلى 8 أرقام", "Choose a new PIN of 4 to 8 digits");
        p("لحظة…", "One moment…");
        p("حدث خطأ، حاول مرة ثانية", "Something went wrong, try again");
        p("فتح Shadow Office", "Unlock Shadow Office");
        p("استخدام الرمز", "Use PIN");
        p("ينسخ الملف…", "Copying the file…");
        p("تعذّر فتح الملف", "Could not open the file");
        p("لم يُحفظ الملف، حاول مرة ثانية", "The file was not saved, try again");
        p("تم حفظ الملف", "File saved");
        p("تعذّر حفظ الملف", "Could not save the file");
        p("لا يوجد مدير ملفات على هذا الجهاز", "This device has no file manager");
        p("تعذّرت المشاركة", "Could not share");
        p("الطباعة غير متاحة على هذا الجهاز", "Printing is not available on this device");
        p("المساحة ممتلئة", "Storage is full");
        p("القراءة بصوت", "Read aloud");
        p("يقرأ الآن", "Reading now");
        p("متوقف مؤقتاً", "Paused");
        p("السابق", "Previous");
        p("إيقاف مؤقت", "Pause");
        p("تشغيل", "Play");
        p("خدمة التحديث مشغولة، حاول بعد ساعة", "The update service is busy, try again in an hour");
        p("تعذّر البحث عن تحديث (", "Could not check for updates (");
        p("لا يوجد اتصال بالإنترنت", "No internet connection");
        p("ابحث عن التحديث مرة ثانية", "Check for the update again");
        p("فعّل «السماح من هذا المصدر» ثم ارجع واضغط تنزيل مرة ثانية", "Turn on “Allow from this source”, then come back and tap download again");
        p("تعذّر تنزيل التحديث", "Could not download the update");
        p("الملف وصل ناقصاً أو معدّلاً، فلم يُثبَّت", "The file arrived incomplete or altered, so it was not installed");
        p("انقطع التنزيل، حاول مرة ثانية", "The download was interrupted, try again");
        p("الملف ليس تطبيق Shadow Office، فلم يُثبَّت", "The file is not the Shadow Office app, so it was not installed");
        p("هذه النسخة ليست أحدث من الموجودة", "This version is not newer than the one you have");
        p("توقيع الملف مختلف عن توقيع تطبيقك، فلم يُثبَّت", "The file’s signature differs from your app’s, so it was not installed");
    }
}
