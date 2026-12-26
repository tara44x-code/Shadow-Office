package com.shadowoffice.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** غلاف الأندرويد: يعرض الواجهة من داخل التطبيق ويوفر لها الملفات والطباعة وعرض PDF. الإنترنت للتحديث فقط (Updater). */
public class MainActivity extends Activity {
    private static final String HOST = "app.shadowoffice.local", HOME = "https://" + HOST + "/index.html";
    private static final int PICK = 1, SAVE = 2, FILES = 3, TREE = 4;
    private WebView web;
    private FrameLayout root;
    private ValueCallback<Uri[]> chooser;
    private byte[] pending;
    private volatile String incomingName;
    private WebView printer;
    private final Object pdfLock = new Object();
    private volatile PdfRenderer pdf;
    private String pdfId;
    private Library lib;
    private final Map<String, String> links = new ConcurrentHashMap<>();
    private volatile String pickJob;
    private volatile boolean volKeys;
    private Lock lock;
    private Narrator nar;
    private File pendingFile;
    private volatile String readId;
    private volatile boolean readRtl;
    private Updater updater;
    private long left;
    private boolean away;
    private volatile long pickAt = -99999;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        T.load(this);
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        lock = new Lock(this, root, web);
        lock.opened = () -> js("window.appFocus&&appFocus()");
        lib = new Library(getApplicationContext());
        updater = new Updater(getApplicationContext());
        nar = Narrator.get(this);
        nar.host = new Narrator.Host() {
            @Override public void event(String j) { js("window.speechEvent&&speechEvent(" + j + ")"); }
            @Override public String page(int p) { String id = readId; return id == null ? "" : PdfTools.join(said(id, p, readRtl)); }
        };
        secure();
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, in) -> {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                String sc = r.getUrl().getScheme();
                if ("https".equals(sc) || "http".equals(sc) || "mailto".equals(sc) || "tel".equals(sc))
                    try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                String[] accept = p.getAcceptTypes();
                boolean image = accept.length > 0 && accept[0].startsWith("image/");
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(image ? "image/*" : "*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { pickAt = SystemClock.elapsedRealtime(); startActivityForResult(i, PICK); } catch (Exception e) { chooser = null; return false; }
                return true;
            }
        });
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 && getIntent().getStringExtra("updateBase") != null) updater.testBase(getIntent().getStringExtra("updateBase"));
        receive(getIntent());
        lock.lock();
        paintBars(night());
        web.loadUrl(HOME);
    }

    private void js(String code) { runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript(code, null); }); }
    private void reply(String job, Object v) { js("nativeDone(" + JSONObject.quote(job) + "," + (v instanceof String ? JSONObject.quote((String) v) : v) + ")"); }

    /** مع القفل: منع التصوير وإخفاء المحتوى من شاشة التطبيقات الأخيرة */
    private void secure() {
        if (lock.on()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    // أندرويد يؤخر onStop، فالرجوع السريع بعد زر الشاشة الرئيسية لا يمر به. لذلك نسجل الخروج هنا أيضاً
    @Override protected void onUserLeaveHint() { super.onUserLeaveHint(); if (SystemClock.elapsedRealtime() - pickAt > 5000) away = true; }
    @Override protected void onResume() { super.onResume(); if (away) { away = false; lock.lock(); } }
    @Override protected void onStop() { super.onStop(); left = SystemClock.elapsedRealtime(); }
    @Override protected void onStart() {
        super.onStart();
        // مهلة قصيرة عند الرجوع من اختيار ملف أو حفظه، وإلا يُقفل فوراً
        if (left > 0 && (left - pickAt > 5000 || SystemClock.elapsedRealtime() - left > 180000)) lock.lock();
    }

    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on && !lock.showing()) js("window.appFocus&&appFocus()"); }

    private boolean night() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }

    @SuppressWarnings("deprecation")
    private void paintBars(boolean dark) {
        int c = Color.parseColor(dark ? "#07050F" : "#F4F1FD");
        root.setBackgroundColor(c);
        web.setBackgroundColor(c);
        getWindow().setStatusBarColor(c);
        getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 26 || dark ? c : Color.BLACK);
        if (Build.VERSION.SDK_INT >= 30) {
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController c2 = getWindow().getInsetsController();
            if (c2 != null) c2.setSystemBarsAppearance(dark ? 0 : light, light);
            root.requestApplyInsets();
            return;
        }
        int f = 0;
        if (!dark) { f = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR; if (Build.VERSION.SDK_INT >= 26) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR; }
        getWindow().getDecorView().setSystemUiVisibility(f);
    }

    // ---- تقديم ملفات الواجهة وصفحات PDF ----
    private static WebResourceResponse res(int code, String mime, InputStream in) {
        WebResourceResponse r = new WebResourceResponse(mime, mime.startsWith("text/") ? "utf-8" : null, in);
        r.setStatusCodeAndReasonPhrase(code, code == 200 ? "OK" : "Not Found");
        return r;
    }

    private WebResourceResponse serve(Uri u) {
        if ("data".equals(u.getScheme()) || "blob".equals(u.getScheme())) return null;
        WebResourceResponse none = res(404, "text/plain", new ByteArrayInputStream(new byte[0]));
        String path = u.getPath();
        if (!HOST.equals(u.getHost()) || path == null || path.contains("..")) return none;
        path = path.substring(1);
        try {
            if (path.equals("incoming")) return res(200, "application/octet-stream", new FileInputStream(new File(getCacheDir(), "incoming.bin")));
            String src = u.getQueryParameter("s");
            if (path.equals("src")) return res(200, "application/octet-stream", lib.stream(src));
            if (path.equals("page")) {
                byte[] b = lib.page(src, Integer.parseInt(u.getQueryParameter("i")));
                return b == null ? none : res(200, Library.mime(b), new ByteArrayInputStream(b));
            }
            if (path.startsWith("cover/")) return res(200, "image/jpeg", lib.coverOf(path.substring(6), src, "1".equals(u.getQueryParameter("pdf"))));
            if (path.startsWith("pdf/")) {
                String[] p = path.split("/");
                String w = u.getQueryParameter("w");
                byte[] b = page(p[1], Integer.parseInt(p[2]), w == null ? 1000 : Integer.parseInt(w));
                return b == null ? none : res(200, "image/jpeg", new ByteArrayInputStream(b));
            }
            String m = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" : path.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
            return res(200, m, getAssets().open("www/" + path));
        } catch (Exception | OutOfMemoryError e) { return none; }
    }

    private File pdfFile(String id) {
        if (!id.matches("[a-z0-9]{1,40}")) throw new IllegalArgumentException();
        File d = new File(getCacheDir(), "pdf");
        d.mkdirs();
        return new File(d, id + ".pdf");
    }

    private void closePdf() {
        synchronized (pdfLock) { if (pdf != null) try { pdf.close(); } catch (Exception ignored) { } pdf = null; pdfId = null; }
    }

    /** إغلاق بلا انتظار: الرسم قد يكون جارياً، وانتظاره يجمّد الشاشة عند الخروج من الكتاب */
    private void closeLater() {
        final PdfRenderer old = pdf;
        new Thread(() -> { synchronized (pdfLock) { if (old != null && pdf == old) closePdf(); } PdfTools.closeText(); }).start();
    }

    private int openPdf(String id) {
        synchronized (pdfLock) {
            if (pdf != null && id.equals(pdfId)) return pdf.getPageCount();
            closePdf();
            String src = links.get(id);
            File f = pdfFile(id);
            if (src == null && !f.exists()) return 0;
            ParcelFileDescriptor p = null;
            try {
                p = src == null ? ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY) : lib.fd(src);
                pdf = new PdfRenderer(p);
                pdfId = id;
                return pdf.getPageCount();
            } catch (FileNotFoundException e) { return -3;
            } catch (Exception e) {
                if (p != null) try { p.close(); } catch (IOException ignored) { }
                if (src == null) f.delete();
                return 0;
            }
        }
    }
    private InputStream pdfIn(String id) throws IOException { String s = links.get(id); return s == null ? new FileInputStream(pdfFile(id)) : lib.stream(s); }

    /** كلمات صفحة للقراءة بصوت: من نص الملف، أو من صورة الصفحة. id هو ملف PDF أو "mag:" ثم مصدر المجلة */
    private JSONArray said(String id, int p, boolean rtl) {
        try {
            boolean mag = id.startsWith("mag:");
            String key = id + '|' + p + '|' + rtl;
            JSONArray a = Ocr.cached(key);
            if (a != null) return a;
            if (!mag && (a = PdfTools.list(getApplicationContext(), this::pdfIn, id, p)) != null) return a;
            byte[] b = mag ? lib.page(id.substring(4), p) : page(id, p, 1600);
            if (b == null) return new JSONArray();
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(b, 0, b.length, o);
            o.inJustDecodeBounds = false;
            for (o.inSampleSize = 1; o.outWidth / o.inSampleSize > 2600 || (long) o.outWidth * o.outHeight / o.inSampleSize / o.inSampleSize > 14000000L; ) o.inSampleSize *= 2;
            Bitmap m = BitmapFactory.decodeByteArray(b, 0, b.length, o);
            if (m == null) return new JSONArray();
            try { return Ocr.read(getApplicationContext(), key, m, rtl); } finally { m.recycle(); }
        } catch (Exception | OutOfMemoryError | LinkageError e) { android.util.Log.e("Shadow", "ocr", e); return new JSONArray(); }
    }

    private byte[] page(String id, int i, int w) {
        synchronized (pdfLock) {
            if (openPdf(id) <= i || i < 0) return null;
            try (PdfRenderer.Page p = pdf.openPage(i)) {
                w = Math.max(200, Math.min(2000, w));
                int h = Math.max(1, Math.round(w * (float) p.getHeight() / p.getWidth()));
                if (h > 3200) { w = Math.max(1, Math.round(w * 3200f / h)); h = 3200; }
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                b.eraseColor(Color.WHITE);
                p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                b.compress(Bitmap.CompressFormat.JPEG, 90, o);
                b.recycle();
                return o.toByteArray();
            }
        }
    }

    // ---- فتح ملف من تطبيق آخر ----
    @SuppressWarnings("deprecation")
    private void receive(Intent i) {
        if (i != null && Intent.ACTION_SEND.equals(i.getAction()) && i.getStringExtra(Intent.EXTRA_TEXT) != null && i.getParcelableExtra(Intent.EXTRA_STREAM) == null) { // نص مُشارك إلى التطبيق
            try { incomingName = new JSONObject().put("text", i.getStringExtra(Intent.EXTRA_TEXT)).put("name", String.valueOf(i.getStringExtra(Intent.EXTRA_SUBJECT))).toString(); } catch (Exception e) { return; }
            i.setAction(Intent.ACTION_MAIN);
            js("window.appReady&&appIncoming()");
            return;
        }
        if (i != null && Intent.ACTION_SEND.equals(i.getAction())) { // ملف من زر المشاركة في تطبيق آخر
            Uri f = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (f != null) i.setAction(Intent.ACTION_VIEW).setDataAndType(f, i.getType());
        }
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction()) || i.getData() == null || !"content".equals(i.getData().getScheme())) return;
        final Uri u = i.getData();
        final boolean keep = (i.getFlags() & Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION) != 0;
        i.setAction(Intent.ACTION_MAIN);
        new Thread(() -> {
            try {
                JSONObject o = lib.info(u);
                boolean linked = false;
                if (Library.BIG.matcher(o.getString("name")).matches()) {
                    if (keep) try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); linked = true; } catch (SecurityException ignored) { }
                    if (!linked) { // الإذن مؤقت، فنحتفظ بنسخة داخل التطبيق
                        String id = "l" + Long.toString(System.currentTimeMillis(), 36);
                        say(T.r("ينسخ الملف…"));
                        try (InputStream in = getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(lib.local(id))) { Library.pipe(in, out); }
                        catch (IOException e) { lib.local(id).delete(); throw e; }
                        o.put("uri", "local:" + id);
                        o.put("size", lib.local(id).length());
                    }
                } else {
                    try (InputStream in = getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(new File(getCacheDir(), "incoming.bin"))) { Library.pipe(in, out); }
                    o.remove("uri");
                }
                incomingName = o.toString();
                js("window.appReady&&appIncoming()");
            } catch (Exception e) { say(T.r("تعذّر فتح الملف")); }
        }).start();
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); receive(i); }

    private void say(String t) { runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show()); }

    @Override protected void onActivityResult(int code, int result, Intent d) {
        super.onActivityResult(code, result, d);
        if ((code == FILES || code == TREE) && pickJob != null) {
            final String job = pickJob;
            pickJob = null;
            final List<Uri> l = new ArrayList<>();
            if (result == RESULT_OK && d != null) {
                if (d.getClipData() != null) for (int k = 0; k < d.getClipData().getItemCount(); k++) l.add(d.getClipData().getItemAt(k).getUri());
                else if (d.getData() != null) l.add(d.getData());
            }
            new Thread(() -> {
                JSONArray a = new JSONArray();
                for (Uri u : l) try {
                    boolean kept = true;
                    try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (SecurityException e) { kept = false; }
                    a.put(code == TREE ? new JSONObject().put("tree", u.toString()).put("name", lib.treeName(u)) : lib.info(u).put("kept", kept));
                } catch (Exception ignored) { }
                reply(job, a.toString());
            }).start();
        } else if (code == PICK && chooser != null) {
            Uri[] out = null;
            if (result == RESULT_OK && d != null) {
                ClipData c = d.getClipData();
                if (c != null) { out = new Uri[c.getItemCount()]; for (int k = 0; k < out.length; k++) out[k] = c.getItemAt(k).getUri(); }
                else if (d.getData() != null) out = new Uri[]{d.getData()};
            }
            chooser.onReceiveValue(out);
            chooser = null;
        } else if (code == SAVE) {
            final byte[] b = pending;
            final File file = pendingFile;
            pending = null;
            pendingFile = null;
            if (result != RESULT_OK || d == null || d.getData() == null) return;
            if (b == null && file == null) { say(T.r("لم يُحفظ الملف، حاول مرة ثانية")); return; }
            final Uri u = d.getData();
            new Thread(() -> {
                try (OutputStream o = getContentResolver().openOutputStream(u)) { if (file != null) try (InputStream in = new FileInputStream(file)) { Library.pipe(in, o); } else o.write(b); say(T.r("تم حفظ الملف")); }
                catch (Exception e) { say(T.r("تعذّر حفظ الملف")); }
            }).start();
        }
    }

    /** التقليب بأزرار الصوت أثناء القراءة */
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (volKeys && !lock.showing() && (k == KeyEvent.KEYCODE_VOLUME_DOWN || k == KeyEvent.KEYCODE_VOLUME_UP)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) js("window.volKey&&volKey(" + (k == KeyEvent.KEYCODE_VOLUME_DOWN ? 1 : -1) + ")");
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (lock.showing()) { if (lock.back()) moveTaskToBack(true); return; }
        web.evaluateJavascript("window.appBack?appBack():false", v -> { if (!"true".equals(v)) moveTaskToBack(true); });
    }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        web.evaluateJavascript("window.appTheme&&appTheme()", null);
    }

    @Override protected void onDestroy() { closeLater(); nar.cmd("stop"); nar.host = null; AudioExport.cancel = true; root.removeAllViews(); web.destroy(); super.onDestroy(); }

    private static String safe(String n) { n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim(); return n.isEmpty() ? "file" : n; }

    /** الدوال المتاحة للواجهة */
    public class Bridge {
        @JavascriptInterface public boolean locked() { return lock.showing(); }
        @JavascriptInterface public String lang() { return getResources().getConfiguration().getLocales().get(0).getLanguage(); }
        @JavascriptInterface public void setLang(String l) { T.set(getApplicationContext(), l); }
        @JavascriptInterface public boolean isDark() { return night(); }
        @JavascriptInterface public void setBars(boolean dark) { runOnUiThread(() -> paintBars(dark)); }
        @JavascriptInterface public void keepOn(boolean on) {
            runOnUiThread(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        }
        @JavascriptInterface public String incomingName() { String n = incomingName; incomingName = null; return n; }

        @JavascriptInterface public void saveFile(String name, String mime, String data) {
            byte[] b = Base64.decode(data, Base64.DEFAULT);
            runOnUiThread(() -> {
                pending = b;
                pickAt = SystemClock.elapsedRealtime();
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, safe(name)), SAVE); }
                catch (Exception e) { pending = null; say(T.r("لا يوجد مدير ملفات على هذا الجهاز")); }
            });
        }

        @JavascriptInterface public void shareFile(String name, String mime, String data) {
            try {
                File d = new File(getCacheDir(), "share");
                d.mkdirs();
                File[] old = d.listFiles();
                if (old != null) for (File f : old) f.delete();
                File f = new File(d, safe(name));
                try (OutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(data, Base64.DEFAULT)); }
                Uri u = new Uri.Builder().scheme("content").authority(getPackageName() + ".share").appendPath(f.getName()).build();
                Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri(name, u));
                runOnUiThread(() -> { pickAt = SystemClock.elapsedRealtime(); startActivity(Intent.createChooser(i, name).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); });
            } catch (Exception e) { say(T.r("تعذّرت المشاركة")); }
        }

        @JavascriptInterface public void printHtml(String title, String html, boolean wide) {
            runOnUiThread(() -> {
                printer = new WebView(MainActivity.this);
                printer.setWebViewClient(new WebViewClient() {
                    @Override public void onPageFinished(WebView v, String url) {
                        pickAt = SystemClock.elapsedRealtime();
                        PrintAttributes.Builder at = new PrintAttributes.Builder().setMediaSize(wide ? PrintAttributes.MediaSize.ISO_A4.asLandscape() : PrintAttributes.MediaSize.ISO_A4);
                        if (wide) at.setMinMargins(PrintAttributes.Margins.NO_MARGINS);
                        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                        try { pm.print(title, v.createPrintDocumentAdapter(title), at.build()); }
                        catch (Exception e) { say(T.r("الطباعة غير متاحة على هذا الجهاز")); }
                    }
                });
                printer.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            });
        }

        @JavascriptInterface public String version() { try { return "1.0." + Updater.code(getPackageManager().getPackageInfo(getPackageName(), 0)); } catch (Exception e) { return "1.0"; } }

        @JavascriptInterface public void updateCheck(String job) { new Thread(() -> reply(job, updater.check())).start(); }
        @JavascriptInterface public void updateInstall(String job) { new Thread(() -> { pickAt = SystemClock.elapsedRealtime(); reply(job, updater.install(p -> { pickAt = SystemClock.elapsedRealtime(); js("window.updateProgress&&updateProgress(" + p + ")"); })); }).start(); }

        @JavascriptInterface public boolean lockOn() { return lock.on(); }
        @JavascriptInterface public boolean canBio() { return lock.canBio(); }
        @JavascriptInterface public boolean bioOn() { return lock.bio(); }
        @JavascriptInterface public void setBio(boolean v) { lock.bio(v); }
        @JavascriptInterface public void lockSet(String job) { runOnUiThread(() -> lock.set(ok -> { secure(); reply(job, ok); })); }
        @JavascriptInterface public void lockRemove(String job) { runOnUiThread(() -> lock.remove(ok -> { secure(); reply(job, ok); })); }

        // ---- القراءة بصوت ----
        @JavascriptInterface public void speakLoad(String json, String pdf) { try { readRtl = new JSONObject(json).optBoolean("rtl"); } catch (Exception ignored) { } readId = pdf.isEmpty() ? null : pdf; nar.load(json); }
        @JavascriptInterface public void speakCmd(String c) { nar.cmd(c); }
        @JavascriptInterface public void speakGo(int block) { nar.go(block); }
        @JavascriptInterface public void speakConfig(String json) { nar.config(json); }
        @JavascriptInterface public void speakSleep(int min) { nar.sleep(min); }
        @JavascriptInterface public void speakSample(String voice, String lang, String text) { nar.sample(voice, lang, text); }
        @JavascriptInterface public void voices(String job) { nar.voices(j -> reply(job, j)); }
        @JavascriptInterface public void voiceSettings() {
            runOnUiThread(() -> { pickAt = SystemClock.elapsedRealtime(); try { startActivity(new Intent("com.android.settings.TTS_SETTINGS")); } catch (Exception e) { try { startActivity(new Intent(android.speech.tts.TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA)); } catch (Exception x) { say(T.r("افتح إعدادات الجهاز وابحث عن: تحويل النص إلى كلام")); } } });
        }
        /** blocks: نصوص، أو {pdf, from, to} */
        @JavascriptInterface public void audioMake(String job, String json) {
            new Thread(() -> {
                String r;
                try {
                    JSONObject o = new JSONObject(json);
                    JSONArray b = o.optJSONArray("blocks");
                    AudioExport.cancel = false;
                    if (b == null) { b = new JSONArray(); for (int p = o.getInt("from"); p <= o.getInt("to"); p++) { if (AudioExport.cancel) break; b.put(PdfTools.join(said(o.getString("pdf"), p, o.optBoolean("rtl")))); } }
                    if (AudioExport.cancel) { reply(job, "{\"error\":\"cancel\"}"); return; }
                    r = AudioExport.run(getApplicationContext(), nar, b, new File(getCacheDir(), "audio.m4a"), p -> js("window.audioProgress&&audioProgress(" + p + ")"));
                } catch (Throwable e) { r = "{\"error\":\"file\"}"; }
                reply(job, r);
            }).start();
        }
        @JavascriptInterface public void audioCancel() { AudioExport.cancel = true; }
        @JavascriptInterface public void audioSave(String name) {
            runOnUiThread(() -> {
                pendingFile = new File(getCacheDir(), "audio.m4a");
                pickAt = SystemClock.elapsedRealtime();
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/mp4").putExtra(Intent.EXTRA_TITLE, safe(name)), SAVE); }
                catch (Exception e) { pendingFile = null; say(T.r("لا يوجد مدير ملفات على هذا الجهاز")); }
            });
        }

        // ---- اطلب من كلود: بلا مفتاح، ينتقل الطلب والجواب بيد المستخدم ----
        /** يرجع: share إذا استقبله تطبيق كلود، copy إذا نُسخ الطلب وفُتح التطبيق، web إذا فُتح الموقع */
        @JavascriptInterface public String askClaude(String text) {
            pickAt = SystemClock.elapsedRealtime();
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text).setPackage("com.anthropic.claude").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { if (i.resolveActivity(getPackageManager()) != null) { startActivity(i); return "share"; } } catch (Exception ignored) { }
            copy(text);
            Intent l = getPackageManager().getLaunchIntentForPackage("com.anthropic.claude");
            try { if (l != null) { startActivity(l); return "copy"; } } catch (Exception ignored) { }
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://claude.ai/new"))); return "web"; } catch (Exception e) { return "none"; }
        }
        @JavascriptInterface public void copy(String text) { runOnUiThread(() -> ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Shadow Office", text))); }
        /** لا تطلبه الواجهة إلا إذا كان هناك طلب ينتظر جواباً */
        @JavascriptInterface public String clip() {
            try {
                ClipData d = ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).getPrimaryClip();
                CharSequence t = d == null || d.getItemCount() == 0 ? null : d.getItemAt(0).coerceToText(MainActivity.this);
                return t == null ? "" : t.toString();
            } catch (Exception e) { return ""; }
        }

        /** ملء الشاشة بالعرض أثناء تقديم الشرائح */
        @SuppressWarnings("deprecation")
        @JavascriptInterface public void present(boolean on) {
            runOnUiThread(() -> {
                setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                keepOn(on);
                if (Build.VERSION.SDK_INT >= 30) {
                    WindowInsetsController c = getWindow().getInsetsController();
                    if (c == null) return;
                    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    if (on) c.hide(WindowInsets.Type.systemBars()); else c.show(WindowInsets.Type.systemBars());
                } else if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            });
        }

        @JavascriptInterface public void pdfMake(String job, String out, String parts) { new Thread(() -> reply(job, PdfTools.make(getApplicationContext(), MainActivity.this::pdfIn, lib.local(out), parts))).start(); }
        @JavascriptInterface public void pageWords(String job, String id, int page, boolean rtl) { new Thread(() -> reply(job, said(id, page, rtl).toString())).start(); }
        @JavascriptInterface public void pdfWords(String job, String id, int page) { new Thread(() -> reply(job, PdfTools.wordsOf(getApplicationContext(), MainActivity.this::pdfIn, id, page))).start(); }
        @JavascriptInterface public void pdfFind(String job, String id, String q, int from, int to) { new Thread(() -> reply(job, PdfTools.find(getApplicationContext(), MainActivity.this::pdfIn, id, q, from, to))).start(); }
        @JavascriptInterface public void pdfStamp(String job, String id, String out, String json) { new Thread(() -> reply(job, PdfTools.stamp(getApplicationContext(), MainActivity.this::pdfIn, id, lib.local(out), json))).start(); }
        @JavascriptInterface public void pdfText(String job, String id, int page) { new Thread(() -> reply(job, PdfTools.join(PdfTools.list(getApplicationContext(), MainActivity.this::pdfIn, id, page)))).start(); }
        @JavascriptInterface public int pdfOpen(String id) { return openPdf(id); }
        @JavascriptInterface public void pdfBegin(String id) { closePdf(); pdfFile(id).delete(); }
        @JavascriptInterface public void pdfChunk(String id, String data) {
            try (OutputStream o = new FileOutputStream(pdfFile(id), true)) { o.write(Base64.decode(data, Base64.DEFAULT)); } catch (IOException e) { say(T.r("المساحة ممتلئة")); }
        }
        @JavascriptInterface public void pdfClose() { closeLater(); }
        /** ملف PDF يُقرأ من مكانه */
        @JavascriptInterface public void pdfLink(String id, String src) { if (!src.equals(links.put(id, src))) synchronized (pdfLock) { if (id.equals(pdfId)) closePdf(); } }

        private void pick(String job, Intent i, int code) {
            runOnUiThread(() -> {
                if (pickJob != null) reply(pickJob, "[]");
                pickJob = job;
                pickAt = SystemClock.elapsedRealtime();
                try { startActivityForResult(i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), code); }
                catch (Exception e) { pickJob = null; reply(job, "[]"); say(T.r("لا يوجد مدير ملفات على هذا الجهاز")); }
            });
        }
        @JavascriptInterface public void pickFiles(String job) { pick(job, new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), FILES); }
        @JavascriptInterface public void pickFolder(String job) { pick(job, new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), TREE); }
        @JavascriptInterface public void scan(String job, String tree) { new Thread(() -> reply(job, lib.scan(tree))).start(); }
        @JavascriptInterface public void release(String uri) { try { getContentResolver().releasePersistableUriPermission(Uri.parse(uri), Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) { } }
        @JavascriptInterface public void magOpen(String job, String src, String pw) { new Thread(null, () -> reply(job, lib.inspect(src, pw)), "mag", 8 << 20).start(); }
        @JavascriptInterface public void forget(String id, String src) { closePdf(); links.remove(id); lib.forget(id, src); }
        @JavascriptInterface public void volKeys(boolean on) { volKeys = on; }
        @JavascriptInterface public void shareText(String t) { runOnUiThread(() -> { pickAt = SystemClock.elapsedRealtime(); startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), null)); }); }
        @JavascriptInterface public void shareSrc(String src, String name) {
            new Thread(() -> {
                try {
                    Uri u;
                    if (src.startsWith("content://") && src.indexOf('\u0001') < 0) u = Uri.parse(src);
                    else {
                        File d = new File(getCacheDir(), "share");
                        d.mkdirs();
                        File[] old = d.listFiles();
                        if (old != null) for (File f : old) f.delete();
                        File f = new File(d, safe(name));
                        try (InputStream in = lib.stream(src); OutputStream o = new FileOutputStream(f)) { Library.pipe(in, o); }
                        u = new Uri.Builder().scheme("content").authority(getPackageName() + ".share").appendPath(f.getName()).build();
                    }
                    Intent i = new Intent(Intent.ACTION_SEND).setType(name.endsWith(".pdf") ? "application/pdf" : "application/octet-stream").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    i.setClipData(ClipData.newRawUri(name, u));
                    runOnUiThread(() -> { pickAt = SystemClock.elapsedRealtime(); startActivity(Intent.createChooser(i, name)); });
                } catch (Exception e) { say(T.r("تعذّرت المشاركة")); }
            }).start();
        }
        @JavascriptInterface public void pdfForget(String id) { closePdf(); pdfFile(id).delete(); }
    }
}
