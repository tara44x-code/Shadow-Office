package com.shadowoffice.app;

import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.system.Os;
import android.system.OsConstants;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.channels.FileChannel;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * الملفات الكبيرة تُقرأ من مكانها ولا تمر بالواجهة.
 * المصدر إما content://… (ملف المستخدم) أو local:رقم (نسخة داخل التطبيق)، وبعده اختيارياً \u0001 واسم ملف داخل الأرشيف.
 */
final class Library {
    private static final char IN = '\u0001';
    private static final Pattern IMG = Pattern.compile("(?i).*\\.(jpe?g|png|gif|webp|bmp|avif)$"), DOC = Pattern.compile("(?i).*\\.(cbz|cbr|zip|rar|pdf|docx|xlsx|pptx|txt|csv)$"), JUNK = Pattern.compile("(^|.*/)(__MACOSX/.*|\\.[^/]*|Thumbs\\.db)$");
    static final Pattern BIG = Pattern.compile("(?i).*\\.(cbz|cbr|zip|rar|pdf)$");
    private static final long INNER_MAX = 3L << 30, PAGE_MAX = 300L << 20;

    private static final class Open { Archives a; List<Archives.Item> img; }
    private final Context c;
    private final Map<String, Open> open = new LinkedHashMap<>(4, .75f, true);
    private final Map<String, String> pws = new LinkedHashMap<>();
    private final Object coverLock = new Object(), innerLock = new Object();

    Library(Context c) { this.c = c; }

    private static String key(String s) {
        try {
            StringBuilder b = new StringBuilder();
            for (byte x : MessageDigest.getInstance("SHA-1").digest(s.getBytes("UTF-8"))) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    File local(String id) {
        if (!id.matches("[a-z0-9]{1,40}")) throw new IllegalArgumentException();
        File d = new File(c.getFilesDir(), "lib");
        d.mkdirs();
        return new File(d, id);
    }
    private File cover(String id) {
        if (!id.matches("[a-z0-9]{1,40}")) throw new IllegalArgumentException();
        File d = new File(c.getFilesDir(), "covers");
        d.mkdirs();
        return new File(d, id + ".jpg");
    }

    // ---- فتح المصدر ----
    ParcelFileDescriptor fd(String src) throws IOException {
        int i = src.indexOf(IN);
        if (i > 0) return ParcelFileDescriptor.open(inner(src, src.substring(0, i), src.substring(i + 1)), ParcelFileDescriptor.MODE_READ_ONLY);
        if (src.startsWith("local:")) return ParcelFileDescriptor.open(local(src.substring(6)), ParcelFileDescriptor.MODE_READ_ONLY);
        if (!src.startsWith("content://")) throw new FileNotFoundException();
        ParcelFileDescriptor p;
        try { p = c.getContentResolver().openFileDescriptor(Uri.parse(src), "r"); }
        catch (RuntimeException e) { throw new FileNotFoundException(); } // مدير الملفات يرمي أخطاء مختلفة عند حذف الملف أو انتهاء الإذن
        if (p == null) throw new FileNotFoundException();
        try { Os.lseek(p.getFileDescriptor(), 0, OsConstants.SEEK_SET); return p; }
        catch (Exception e) { // مصدر لا يسمح بالقفز (مثل ملف سحابي): نسخة مؤقتة
            File f = temp(src);
            synchronized (innerLock) { if (!f.exists()) try (InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(p)) { save(f, o -> pipe(in, o)); } }
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        }
    }
    private static FileChannel channel(ParcelFileDescriptor p) { return new ParcelFileDescriptor.AutoCloseInputStream(p).getChannel(); }
    InputStream stream(String src) throws IOException { return new ParcelFileDescriptor.AutoCloseInputStream(fd(src)); }

    private interface Writer { void to(OutputStream o) throws IOException; }
    static void pipe(InputStream in, OutputStream o) throws IOException { byte[] b = new byte[1 << 17]; for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n); }
    private static void save(File f, Writer w) throws IOException {
        File t = new File(f.getPath() + ".tmp");
        try (OutputStream o = new FileOutputStream(t)) { w.to(o); } catch (IOException e) { t.delete(); throw e; }
        if (!t.renameTo(f)) throw new IOException("rename");
    }
    private File temp(String src) { File d = new File(c.getCacheDir(), "inner"); d.mkdirs(); return new File(d, key(src)); }

    /** ملف داخل أرشيف (مثل PDF داخل ZIP) يُفك وحده بشكل مؤقت */
    private File inner(String src, String parent, String name) throws IOException {
        File f = temp(src);
        synchronized (innerLock) {
            if (!f.exists()) {
                Open o = arc(parent);
                Archives.Item it = null;
                for (Archives.Item x : o.a.items) if (x.name.equals(name)) it = x;
                if (it == null) throw new FileNotFoundException();
                final Archives.Item g = it;
                trim(f.getParentFile(), INNER_MAX - Math.max(0, it.size));
                save(f, out -> o.a.extract(g, out));
            }
            f.setLastModified(System.currentTimeMillis());
        }
        return f;
    }
    private static void trim(File dir, long max) {
        File[] l = dir.listFiles();
        if (l == null) return;
        long[] m = new long[1];
        for (File f : l) m[0] += f.length();
        Arrays.sort(l, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : l) { if (m[0] <= max) break; m[0] -= f.length(); f.delete(); }
    }

    private Archives raw(String src) throws IOException {
        FileChannel ch = channel(fd(src));
        try {
            if (Build.VERSION.SDK_INT < 26 && ch.size() > 4 && Archives.at(ch, 0, 4).getInt(0) == 0x21726152) throw new IOException("old");
            return Archives.open(ch, pws.get(src));
        } catch (IOException | RuntimeException | Error e) { ch.close(); throw e; }
    }
    private Open arc(String src) throws IOException {
        synchronized (open) {
            Open o = open.get(src);
            if (o != null) return o;
            o = new Open();
            o.a = raw(src);
            o.img = images(o.a);
            open.put(src, o);
            Iterator<Open> i = open.values().iterator();
            while (open.size() > 3) { Open old = i.next(); i.remove(); try { old.a.close(); } catch (IOException ignored) { } }
            return o;
        }
    }
    private void drop(String src) { synchronized (open) { Open o = open.remove(src); if (o != null) try { o.a.close(); } catch (IOException ignored) { } } }
    private static List<Archives.Item> images(Archives a) {
        List<Archives.Item> l = new ArrayList<>();
        for (Archives.Item i : a.items) if (IMG.matcher(i.name).matches() && !JUNK.matcher(i.name).matches()) l.add(i);
        return l;
    }

    /** {n, heads:[{t,p}], inner:[{name,size}], error} */
    String inspect(String src, String pw) {
        JSONObject r = new JSONObject();
        try {
            if (!pw.isEmpty() && !pw.equals(pws.get(src))) { pws.put(src, pw); drop(src); }
            Open o = arc(src);
            r.put("n", o.img.size());
            JSONArray h = new JSONArray(), in = new JSONArray();
            String last = null;
            for (int i = 0; i < o.img.size(); i++) {
                String n = o.img.get(i).name, d = n.contains("/") ? n.substring(0, n.lastIndexOf('/')) : "";
                if (!d.equals(last)) { last = d; if (!d.isEmpty()) h.put(new JSONObject().put("t", d.substring(d.lastIndexOf('/') + 1)).put("p", i).put("l", 1)); }
            }
            if (h.length() > 1) r.put("heads", h);
            boolean enc = false;
            for (Archives.Item i : o.a.items) {
                enc |= i.enc;
                if (in.length() < 3000 && DOC.matcher(i.name).matches() && !JUNK.matcher(i.name).matches()) in.put(new JSONObject().put("name", i.name).put("size", i.size));
            }
            r.put("inner", in);
            if (enc) { // تأكد من كلمة السر على أصغر ملف قبل عرض الصفحات
                Archives.Item s = null;
                for (Archives.Item i : o.a.items) if (i.enc && (s == null || i.size < s.size)) s = i;
                o.a.extract(s, new OutputStream() { @Override public void write(int b) { } @Override public void write(byte[] b, int f, int l) { } });
            }
            return r.toString();
        } catch (Throwable e) {
            String m = String.valueOf(e.getMessage());
            String k = e instanceof Archives.BadPassword ? "password" : e instanceof FileNotFoundException ? "missing" : m.equals("volumes") || m.equals("old") ? m : e instanceof OutOfMemoryError ? "memory" : "bad";
            if (k.equals("password")) { pws.remove(src); drop(src); }
            return "{\"error\":\"" + k + "\"}";
        }
    }

    byte[] page(String src, int i) throws IOException {
        Open o = arc(src);
        if (i < 0 || i >= o.img.size()) return null;
        File f = null;
        if (o.a.solid) { // كتلة RAR واحدة: نحفظ الصفحات المفكوكة مؤقتاً حتى يكون الرجوع فورياً
            File d = new File(c.getCacheDir(), "pages");
            d.mkdirs();
            f = new File(d, key(src).substring(0, 16) + "-" + i);
            if (f.exists()) try (InputStream in = new FileInputStream(f)) { ByteArrayOutputStream b = new ByteArrayOutputStream((int) f.length()); pipe(in, b); f.setLastModified(System.currentTimeMillis()); return b.toByteArray(); }
        }
        Archives.Item it = o.img.get(i);
        if (it.size > (120 << 20)) throw new IOException("page");
        ByteArrayOutputStream b = new ByteArrayOutputStream((int) Math.max(1024, it.size));
        o.a.extract(it, b);
        byte[] r = b.toByteArray();
        if (f != null) { save(f, x -> x.write(r)); if (i % 10 == 0) trim(f.getParentFile(), PAGE_MAX); }
        return r;
    }

    static String mime(byte[] b) {
        if (b.length < 12) return "application/octet-stream";
        int m = (b[0] & 255) << 8 | b[1] & 255;
        return m == 0xffd8 ? "image/jpeg" : m == 0x8950 ? "image/png" : m == 0x4749 ? "image/gif" : m == 0x5249 ? "image/webp" : m == 0x424d ? "image/bmp" : b[4] == 'f' && b[5] == 't' ? "image/avif" : "application/octet-stream";
    }

    InputStream coverOf(String id, String src, boolean isPdf) throws IOException {
        File f = cover(id);
        if (!f.exists()) synchronized (coverLock) {
            if (!f.exists()) {
                Bitmap b;
                if (isPdf) {
                    try (PdfRenderer p = new PdfRenderer(fd(src)); PdfRenderer.Page g = p.openPage(0)) {
                        b = Bitmap.createBitmap(360, Math.max(1, Math.min(900, 360 * g.getHeight() / g.getWidth())), Bitmap.Config.ARGB_8888);
                        b.eraseColor(Color.WHITE);
                        g.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    } catch (SecurityException e) { throw new IOException(e); }
                } else {
                    byte[] d;
                    try (Archives a = raw(src)) {
                        List<Archives.Item> l = images(a);
                        if (l.isEmpty() || l.get(0).size > (60 << 20)) throw new FileNotFoundException();
                        ByteArrayOutputStream o = new ByteArrayOutputStream();
                        a.extract(l.get(0), o);
                        d = o.toByteArray();
                    }
                    BitmapFactory.Options q = new BitmapFactory.Options();
                    q.inJustDecodeBounds = true;
                    BitmapFactory.decodeByteArray(d, 0, d.length, q);
                    q.inJustDecodeBounds = false;
                    q.inSampleSize = Math.max(1, Integer.highestOneBit(Math.max(1, q.outWidth / 360)));
                    Bitmap s = BitmapFactory.decodeByteArray(d, 0, d.length, q);
                    if (s == null) throw new FileNotFoundException();
                    int w = Math.min(360, s.getWidth()), h = Math.max(1, Math.round(s.getHeight() * (float) w / s.getWidth()));
                    b = Bitmap.createScaledBitmap(s, w, h, true);
                    if (h > 640) b = Bitmap.createBitmap(b, 0, 0, w, 640); // غلاف الشريط الطويل: أعلاه فقط
                }
                final Bitmap z = b;
                save(f, o -> z.compress(Bitmap.CompressFormat.JPEG, 82, o));
            }
        }
        return new FileInputStream(f);
    }

    void forget(String id, String src) {
        cover(id).delete();
        drop(src);
        if (src.startsWith("local:") && src.indexOf(IN) < 0) local(src.substring(6)).delete();
        if (src.indexOf(IN) > 0) temp(src).delete();
    }

    JSONObject info(Uri u) throws Exception {
        String n = null;
        long s = -1;
        try (Cursor q = c.getContentResolver().query(u, null, null, null, null)) {
            if (q != null && q.moveToFirst()) {
                int a = q.getColumnIndex(OpenableColumns.DISPLAY_NAME), b = q.getColumnIndex(OpenableColumns.SIZE);
                if (a >= 0) n = q.getString(a);
                if (b >= 0 && !q.isNull(b)) s = q.getLong(b);
            }
        } catch (Exception ignored) { }
        if (n == null) n = String.valueOf(u.getLastPathSegment());
        String t = c.getContentResolver().getType(u);
        if (!n.matches(".*\\.[A-Za-z0-9]{2,5}$") && t != null) n += t.contains("pdf") ? ".pdf" : t.contains("rar") || t.contains("cbr") ? ".cbr" : t.contains("zip") || t.contains("cbz") ? ".cbz" : "";
        return new JSONObject().put("name", n).put("size", s).put("uri", u.toString());
    }

    /** كل المجلات و PDF داخل مجلد اختاره المستخدم، مع مجلداته الفرعية */
    String scan(String tree) {
        try {
            Uri t = Uri.parse(tree);
            JSONArray out = new JSONArray();
            List<String[]> todo = new ArrayList<>();
            todo.add(new String[]{DocumentsContract.getTreeDocumentId(t), "", "0"});
            String[] col = {DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE, DocumentsContract.Document.COLUMN_LAST_MODIFIED};
            for (int k = 0; k < todo.size() && k < 3000 && out.length() < 10000; k++) {
                String[] d = todo.get(k);
                try (Cursor q = c.getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(t, d[0]), col, null, null, null)) {
                    if (q == null) return "{\"error\":\"missing\"}";
                    while (q.moveToNext() && out.length() < 10000) {
                        String id = q.getString(0), n = q.getString(1);
                        if (n == null || n.startsWith(".")) continue;
                        if (DocumentsContract.Document.MIME_TYPE_DIR.equals(q.getString(2))) { if (Integer.parseInt(d[2]) < 8) todo.add(new String[]{id, n, String.valueOf(Integer.parseInt(d[2]) + 1)}); }
                        else if (BIG.matcher(n).matches()) out.put(new JSONObject().put("name", n).put("uri", DocumentsContract.buildDocumentUriUsingTree(t, id).toString()).put("size", q.getLong(3)).put("mod", q.getLong(4)).put("dir", d[1]));
                    }
                }
            }
            return new JSONObject().put("files", out).toString();
        } catch (Exception e) { return "{\"error\":\"missing\"}"; }
    }
    String treeName(Uri t) {
        try (Cursor q = c.getContentResolver().query(DocumentsContract.buildDocumentUriUsingTree(t, DocumentsContract.getTreeDocumentId(t)), new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (q != null && q.moveToFirst()) return q.getString(0);
        } catch (Exception ignored) { }
        return T.r("مجلد");
    }
}
