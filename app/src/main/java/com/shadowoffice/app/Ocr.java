package com.shadowoffice.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Point;
import android.graphics.Rect;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.common.MlKit;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/** التعرف على الكلام داخل صور الصفحات. كله على الجهاز وبلا إنترنت، للحروف اللاتينية */
final class Ocr {
    private static TextRecognizer rec;
    private static final Map<String, JSONArray> done = new LinkedHashMap<String, JSONArray>(16, .75f, true) { @Override protected boolean removeEldestEntry(Map.Entry<String, JSONArray> e) { return size() > 60; } };

    static JSONArray cached(String key) { synchronized (done) { return done.get(key); } }

    /** كلمات الصفحة بترتيب القراءة: [[س، ص، عرض، ارتفاع، كلمة]] وعرض الصفحة = 1000 */
    static synchronized JSONArray read(Context c, String key, Bitmap b, boolean rtl) throws Exception {
        JSONArray o = cached(key);
        if (o != null) return o;
        if (rec == null) {
            try { MlKit.initialize(c.getApplicationContext()); } catch (IllegalStateException ignored) { /* جاهز من قبل */ }
            rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        }
        int w = b.getWidth(), h = b.getHeight(), tall = Math.max(1200, w * 2), lap = tall / 6;
        List<Comic.Line> l = new ArrayList<>();
        for (int y = 0; y < h; y += tall - lap) { // الشريط الطويل يُقرأ على قطع متداخلة
            int th = Math.min(tall, h - y);
            boolean first = y == 0, last = y + th >= h;
            Bitmap t = first && last ? b : Bitmap.createBitmap(b, 0, y, w, th);
            Text r = Tasks.await(rec.process(InputImage.fromBitmap(t, 0)), 40, TimeUnit.SECONDS);
            for (Text.TextBlock k : r.getTextBlocks()) for (Text.Line x : k.getLines()) {
                Rect q = x.getBoundingBox();
                if (q == null) continue;
                float mid = q.exactCenterY();
                if (!first && mid < lap / 2f || !last && mid >= th - lap / 2f) continue;
                l.add(line(x, q, y));
            }
            if (t != b) t.recycle();
            if (last) break;
        }
        int[] px = new int[w * h];
        b.getPixels(px, 0, w, 0, 0, w, h);
        o = new JSONArray();
        double s = 1000.0 / w;
        for (Comic.Word x : Comic.read(px, w, h, l, rtl)) o.put(new JSONArray().put(r1(x.x * s)).put(r1(x.y * s)).put(r1(x.w * s)).put(r1(x.h * s)).put(x.t));
        synchronized (done) { done.put(key, o); }
        return o;
    }
    private static double r1(double v) { return Math.round(v * 10) / 10.0; }

    private static Comic.Line line(Text.Line x, Rect q, int y) {
        Comic.Line o = new Comic.Line();
        o.x = q.left; o.y = q.top + y; o.w = q.width(); o.h = q.height();
        o.conf = x.getConfidence();
        o.angle = x.getAngle();
        Point[] p = x.getCornerPoints();
        if (p != null && p.length == 4) { // ارتفاع السطر المائل أقل من ارتفاع مستطيله
            float side = (float) Math.hypot(p[3].x - p[0].x, p[3].y - p[0].y);
            if (side > 2 && side < o.h) { o.y += (o.h - side) / 2; o.h = side; }
        }
        for (Text.Element e : x.getElements()) { Rect r = e.getBoundingBox(); if (r != null) o.words.add(new Comic.Word(r.left, r.top + y, r.width(), r.height(), e.getText())); }
        return o;
    }
}
