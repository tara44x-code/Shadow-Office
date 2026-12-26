package com.shadowoffice.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** يبحث عن نسخة جديدة في صفحة Releases. لا يثبت إلا ملفاً لنفس التطبيق، أحدث، وموقعاً بنفس المفتاح */
final class Updater {
    interface Progress { void at(int percent); }
    private static final String REPO = "tara44x-code/Shadow-Office";
    private static final long MAX = 150L << 20;
    private final Context c;
    private String api = "https://api.github.com/repos/" + REPO + "/releases/latest", files = "https://github.com/" + REPO + "/releases/download/";
    private String url, sha;
    private long code;

    Updater(Context c) { this.c = c; }

    /** للفحص الآلي في نسخة التطوير فقط */
    void testBase(String b) { api = b + "/latest"; files = b + "/"; }

    private static HttpURLConnection get(String u) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
        h.setConnectTimeout(12000);
        h.setReadTimeout(20000);
        h.setRequestProperty("User-Agent", "ShadowOffice");
        return h;
    }

    @SuppressWarnings("deprecation")
    static long code(PackageInfo i) { return Build.VERSION.SDK_INT >= 28 ? i.getLongVersionCode() : i.versionCode; }
    private PackageInfo self(int flags) throws Exception { return c.getPackageManager().getPackageInfo(c.getPackageName(), flags); }

    String check() {
        JSONObject o = new JSONObject();
        try {
            HttpURLConnection h = get(api);
            h.setRequestProperty("Accept", "application/vnd.github+json");
            int s = h.getResponseCode();
            if (s == 404) return o.put("newer", false).toString();
            if (s != 200) return o.put("error", s == 403 || s == 429 ? T.r("خدمة التحديث مشغولة، حاول بعد ساعة") : T.r("تعذّر البحث عن تحديث (") + s + ")").toString();
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            try (InputStream in = h.getInputStream()) { byte[] q = new byte[8192]; for (int n; (n = in.read(q)) > 0 && b.size() < 2000000; ) b.write(q, 0, n); }
            JSONObject r = new JSONObject(b.toString("UTF-8"));
            Matcher m = Pattern.compile("^v1\\.0\\.(\\d{1,8})$").matcher(r.optString("tag_name"));
            url = null;
            JSONArray a = r.optJSONArray("assets");
            for (int i = 0; m.matches() && a != null && i < a.length(); i++) {
                JSONObject f = a.getJSONObject(i);
                String u = f.optString("browser_download_url");
                if (!f.optString("name").endsWith(".apk") || !u.regionMatches(true, 0, files, 0, files.length())) continue;
                url = u;
                sha = f.optString("digest", "");
                code = Long.parseLong(m.group(1));
                o.put("size", f.optLong("size"));
            }
            o.put("newer", url != null && code > code(self(0)));
            return o.put("name", r.optString("tag_name")).put("notes", r.optString("body")).toString();
        } catch (Exception e) {
            return "{\"error\":\"" + T.r("لا يوجد اتصال بالإنترنت") + "\"}";
        }
    }

    /** يرجع نصاً فارغاً عند النجاح، أو سبب الفشل */
    String install(Progress p) {
        if (url == null) return T.r("ابحث عن التحديث مرة ثانية");
        if (Build.VERSION.SDK_INT >= 26 && !c.getPackageManager().canRequestPackageInstalls()) {
            c.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return T.r("فعّل «السماح من هذا المصدر» ثم ارجع واضغط تنزيل مرة ثانية");
        }
        File d = new File(c.getCacheDir(), "share"), f = new File(d, "Shadow-Office.apk");
        d.mkdirs();
        try {
            HttpURLConnection h = get(url);
            if (h.getResponseCode() != 200) return T.r("تعذّر تنزيل التحديث");
            long total = h.getContentLength(), n = 0;
            int last = -1;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = h.getInputStream(); OutputStream o = new FileOutputStream(f)) {
                byte[] b = new byte[65536];
                for (int k; (k = in.read(b)) > 0; ) {
                    n += k;
                    if (n > MAX) throw new Exception("size");
                    o.write(b, 0, k);
                    md.update(b, 0, k);
                    int q = total > 0 ? (int) (n * 100 / total) : 0;
                    if (q != last) p.at(last = q);
                }
            }
            StringBuilder x = new StringBuilder("sha256:");
            for (byte b : md.digest()) x.append(String.format("%02x", b));
            if (sha.startsWith("sha256:") && !sha.equalsIgnoreCase(x.toString())) { f.delete(); return T.r("الملف وصل ناقصاً أو معدّلاً، فلم يُثبَّت"); }
            String bad = verify(f);
            if (bad != null) { f.delete(); return bad; }
            Uri u = new Uri.Builder().scheme("content").authority(c.getPackageName() + ".share").appendPath(f.getName()).build();
            c.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
            return "";
        } catch (Exception e) {
            f.delete();
            return T.r("انقطع التنزيل، حاول مرة ثانية");
        }
    }

    private String verify(File f) throws Exception {
        PackageManager pm = c.getPackageManager();
        PackageInfo i = pm.getPackageArchiveInfo(f.getPath(), 0);
        if (i == null || !c.getPackageName().equals(i.packageName)) return T.r("الملف ليس تطبيق Shadow Office، فلم يُثبَّت");
        if (code(i) <= code(self(0))) return T.r("هذه النسخة ليست أحدث من الموجودة");
        Set<String> mine = certs(self(flag(true)), self(flag(false))), its = certs(pm.getPackageArchiveInfo(f.getPath(), flag(true)), pm.getPackageArchiveInfo(f.getPath(), flag(false)));
        if (mine.isEmpty() || !mine.equals(its)) return T.r("توقيع الملف مختلف عن توقيع تطبيقك، فلم يُثبَّت");
        return null;
    }

    @SuppressWarnings("deprecation")
    private static int flag(boolean modern) { return modern && Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES; }

    @SuppressWarnings("deprecation")
    private static Set<String> certs(PackageInfo modern, PackageInfo old) {
        Signature[] s = null;
        if (Build.VERSION.SDK_INT >= 28 && modern != null && modern.signingInfo != null) s = modern.signingInfo.getApkContentsSigners();
        if (s == null && old != null) s = old.signatures;
        Set<String> o = new HashSet<>();
        if (s != null) for (Signature x : Arrays.asList(s)) o.add(x.toCharsString());
        return o;
    }
}
