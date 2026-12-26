package com.shadowoffice.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;

import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;
import com.tom_roush.pdfbox.cos.COSBase;
import com.tom_roush.pdfbox.cos.COSDictionary;
import com.tom_roush.pdfbox.cos.COSName;
import com.tom_roush.pdfbox.io.MemoryUsageSetting;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.pdmodel.PDPage;
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream;
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle;
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException;
import com.tom_roush.pdfbox.pdmodel.graphics.blend.BlendMode;
import com.tom_roush.pdfbox.pdmodel.graphics.color.PDColor;
import com.tom_roush.pdfbox.pdmodel.graphics.color.PDDeviceRGB;
import com.tom_roush.pdfbox.pdmodel.graphics.image.LosslessFactory;
import com.tom_roush.pdfbox.pdmodel.graphics.state.PDExtendedGraphicsState;
import com.tom_roush.pdfbox.text.PDFTextStripper;
import com.tom_roush.pdfbox.text.TextPosition;
import com.tom_roush.pdfbox.util.Matrix;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/** دمج وتقسيم PDF بدون تحويل الصفحات إلى صور، فيبقى النص والجودة كما هما */
final class PdfTools {
    interface Files { InputStream of(String id) throws IOException; }
    private static boolean ready;
    private static PDDocument cur;
    private static String curId;

    private static synchronized void init(Context c) { if (!ready) { PDFBoxResourceLoader.init(c.getApplicationContext()); ready = true; } }
    private static PDDocument load(Files files, String id) throws IOException { try (InputStream in = files.of(id)) { return PDDocument.load(in, MemoryUsageSetting.setupTempFileOnly()); } }

    /** parts: [{id, pages?: [0,1,…]}]. يرجع عدد الصفحات، أو ‎-2 لملف محمي، أو ‎-1 لخطأ */
    static int make(Context c, Files files, File to, String parts) {
        init(c);
        List<PDDocument> open = new ArrayList<>();
        try (PDDocument out = new PDDocument(MemoryUsageSetting.setupTempFileOnly())) {
            JSONArray a = new JSONArray(parts);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                PDDocument d = load(files, o.getString("id"));
                open.add(d);
                if (d.isEncrypted()) d.setAllSecurityToBeRemoved(true);
                JSONArray pages = o.optJSONArray("pages");
                int n = pages == null ? d.getNumberOfPages() : pages.length();
                for (int k = 0; k < n; k++) {
                    PDPage src = d.getPage(pages == null ? k : pages.getInt(k)), p = out.importPage(src);
                    p.setResources(src.getResources());
                    p.setMediaBox(src.getMediaBox());
                    p.setCropBox(src.getCropBox());
                    p.setRotation(src.getRotation());
                }
            }
            if (out.getNumberOfPages() == 0) return -1;
            out.save(to);
            return out.getNumberOfPages();
        } catch (InvalidPasswordException e) { return -2;
        } catch (Exception | OutOfMemoryError e) { to.delete(); return -1;
        } finally { for (PDDocument d : open) try { d.close(); } catch (Exception ignored) { } }
    }

    /** يبقى الملف مفتوحاً بين الصفحات حتى لا يُحلَّل الملف الكبير من جديد لكل صفحة */
    /** كلمات الصفحة بترتيب القراءة، أو null إذا كانت صورة (كوميكس أو كتاب ممسوح) */
    static synchronized JSONArray list(Context c, Files files, String id, int page) {
        init(c);
        JSONArray a = new JSONArray();
        try {
            if (!id.equals(curId)) { closeText(); cur = load(files, id); curId = id; }
            List<Word> l = words(page);
            int n = 0;
            for (Word w : l) n += letters(w.t);
            if (n < 80 && pictures()) return null; // رقم صفحة أو عنوان مكرر فوق صورة، وليس محتوى
            for (Word w : l) {
                // العربية من مواقع الحروف، لأن ترتيبها داخل الملف كثيراً ما يكون مقلوباً
                String t = java.text.Normalizer.normalize(w.t, java.text.Normalizer.Form.NFKC).replaceAll("[\\s\\u00a0]+", "");
                if (!t.isEmpty()) a.put(rect(w).put(t));
            }
        } catch (Exception | OutOfMemoryError e) { closeText(); }
        return a;
    }
    static String join(JSONArray a) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; a != null && i < a.length(); i++) { if (i > 0) b.append(' '); b.append(a.optJSONArray(i).optString(4)); }
        return b.toString();
    }
    private static int letters(String t) { int n = 0; for (int i = 0; i < t.length(); i++) if (Character.isLetter(t.charAt(i))) n++; return n; }
    private static String picId;
    private static boolean pics;
    /** هل الملف صور ممسوحة أو كوميكس؟ نفحص عينة من الصفحات: صورة كبيرة ونص قليل جداً */
    private static boolean pictures() throws IOException {
        if (curId.equals(picId)) return pics;
        int n = cur.getNumberOfPages(), k = Math.min(8, n), hit = 0;
        for (int i = 0; i < k; i++) {
            int p = (int) ((long) i * n / k);
            if (area(cur.getPage(p).getResources() == null ? null : cur.getPage(p).getResources().getCOSObject(), 0) < 250000) continue;
            PDFTextStripper s = new PDFTextStripper();
            s.setStartPage(p + 1);
            s.setEndPage(p + 1);
            if (letters(s.getText(cur)) < 80) hit++;
        }
        picId = curId;
        return pics = hit * 4 >= k * 3;
    }
    private static long area(COSDictionary res, int deep) {
        long a = 0;
        COSBase x = res == null ? null : res.getDictionaryObject(COSName.XOBJECT);
        if (x instanceof COSDictionary) for (COSName n : ((COSDictionary) x).keySet()) {
            COSBase o = ((COSDictionary) x).getDictionaryObject(n);
            if (!(o instanceof COSDictionary)) continue;
            COSDictionary d = (COSDictionary) o;
            a += (long) Math.max(0, d.getInt(COSName.WIDTH)) * Math.max(0, d.getInt(COSName.HEIGHT));
            COSBase r = d.getDictionaryObject(COSName.RESOURCES);
            if (deep < 2 && r instanceof COSDictionary) a += area((COSDictionary) r, deep + 1);
        }
        return a;
    }
    // ---- الكلمات ومواقعها، والبحث. الوحدة: عرض الصفحة المعروضة = 1000 ----
    private static final class Word { float x, y, w, h; String t; }
    private static float[] shown(PDPage p) { // عرض وارتفاع الصفحة كما تظهر
        PDRectangle b = p.getCropBox();
        return p.getRotation() % 180 != 0 ? new float[]{b.getHeight(), b.getWidth()} : new float[]{b.getWidth(), b.getHeight()};
    }
    /** كلمات الصفحة بمواقعها. الترتيب حسب الملف للاتيني (يحترم الأعمدة)، وحسب الموقع للعربي */
    private static List<Word> words(int page) throws IOException {
        List<Word> o = words(page, false);
        for (Word w : o) if (rtl(w)) return order(words(page, true));
        return order(o);
    }
    private static List<Word> words(int page, boolean sort) throws IOException {
        final List<Word> o = new ArrayList<>();
        final float k = 1000f / shown(cur.getPage(page))[0];
        PDFTextStripper s = new PDFTextStripper() {
            @Override protected void writeString(String text, List<TextPosition> ps) {
                List<TextPosition> w = new ArrayList<>();
                for (TextPosition p : ps) {
                    if (p.getUnicode() == null || p.getUnicode().trim().isEmpty()) { word(w, k, o); w.clear(); } else w.add(p);
                }
                word(w, k, o);
            }
        };
        s.setSortByPosition(sort);
        s.setStartPage(page + 1);
        s.setEndPage(page + 1);
        s.getText(cur);
        return o;
    }
    private static void word(List<TextPosition> ps, float k, List<Word> out) {
        if (ps.isEmpty()) return;
        float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f;
        boolean r = false;
        for (TextPosition p : ps) {
            float h = Math.max(p.getHeightDir(), p.getFontSizeInPt() * .5f);
            x0 = Math.min(x0, p.getX()); x1 = Math.max(x1, p.getX() + p.getWidth());
            y0 = Math.min(y0, p.getY() - h * 1.15f); y1 = Math.max(y1, p.getY() + h * .3f);
            r |= rtl(p.getUnicode());
        }
        List<String> c = new ArrayList<>();
        if (r) { // الحروف من اليمين. الحرف المركب مثل "لا" يبقى بترتيبه، والأرقام من اليسار
            List<TextPosition> v = new ArrayList<>(ps);
            java.util.Collections.sort(v, (a, b) -> Float.compare(b.getX(), a.getX()));
            for (TextPosition p : v) c.add(p.getUnicode());
            for (int a = 0; a < c.size(); a++) {
                int b = a;
                while (b < c.size() && !rtl(c.get(b)) && Character.isLetterOrDigit(c.get(b).charAt(0))) b++;
                if (b - a > 1) java.util.Collections.reverse(c.subList(a, b));
                a = Math.max(a, b - 1);
            }
        } else for (TextPosition p : ps) c.add(p.getUnicode());
        StringBuilder t = new StringBuilder();
        for (String x : c) t.append(x);
        Word w = new Word();
        w.x = x0 * k; w.y = y0 * k; w.w = (x1 - x0) * k; w.h = (y1 - y0) * k; w.t = t.toString().trim();
        if (!w.t.isEmpty()) out.add(w);
    }
    /** ترتيب القراءة: السطر العربي من اليمين، والكلمات اللاتينية داخله من اليسار */
    static List<Word> order(List<Word> in) {
        List<Word> out = new ArrayList<>();
        for (int i = 0; i < in.size(); ) {
            List<Word> line = new ArrayList<>();
            line.add(in.get(i++));
            while (i < in.size()) {
                Word a = line.get(0), b = in.get(i);
                if (Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) < Math.min(a.h, b.h) * .5f) break;
                line.add(b);
                i++;
            }
            int r = 0, l = 0;
            for (Word w : line) if (rtl(w)) r += w.t.length(); else if (ltr(w)) l += w.t.length();
            final boolean right = r > l;
            java.util.Collections.sort(line, (a, b) -> right ? Float.compare(b.x + b.w, a.x + a.w) : Float.compare(a.x, b.x));
            // مقطع بالاتجاه المعاكس يُقرأ باتجاهه
            for (int a = 0; a < line.size(); a++) if (right ? ltr(line.get(a)) : rtl(line.get(a))) {
                int b = a;
                for (int c = a + 1; c < line.size() && !(right ? rtl(line.get(c)) : ltr(line.get(c))); c++) if (right ? ltr(line.get(c)) : rtl(line.get(c))) b = c;
                java.util.Collections.reverse(line.subList(a, b + 1));
                a = b;
            }
            out.addAll(line);
        }
        return out;
    }
    private static boolean rtl(Word w) { return rtl(w.t); }
    private static boolean rtl(String t) { for (int i = 0; i < t.length(); i++) { byte d = Character.getDirectionality(t.charAt(i)); if (d == Character.DIRECTIONALITY_RIGHT_TO_LEFT || d == Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC) return true; } return false; }
    private static boolean ltr(Word w) { if (rtl(w)) return false; for (int i = 0; i < w.t.length(); i++) if (Character.isLetter(w.t.charAt(i))) return true; return false; }
    private static JSONArray rect(Word w) throws org.json.JSONException { return new JSONArray().put(r1(w.x)).put(r1(w.y)).put(r1(w.w)).put(r1(w.h)); }
    private static double r1(float v) { return Math.round(v * 10) / 10.0; }

    static synchronized String wordsOf(Context c, Files files, String id, int page) {
        init(c);
        JSONArray a = new JSONArray();
        try {
            if (!id.equals(curId)) { closeText(); cur = load(files, id); curId = id; }
            for (Word w : words(page)) a.put(rect(w).put(w.t));
        } catch (Exception | OutOfMemoryError e) { return "[]"; }
        return a.toString();
    }

    /** أ إ آ واحدة، وبلا تشكيل، حتى يجد "احمد" كلمة "أحمَد" */
    static String norm(String s) {
        s = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFKC).toLowerCase(java.util.Locale.ROOT);
        return s.replaceAll("[\\u0610-\\u061a\\u064b-\\u065f\\u0670\\u0640\\u200b-\\u200f]", "").replaceAll("[أإآٱ]", "ا").replace('ى', 'ي').replace('ی', 'ي').replace('ک', 'ك').replace('ة', 'ه').replaceAll("\\s+", " ").trim();
    }

    static synchronized String find(Context c, Files files, String id, String query, int from, int to) {
        init(c);
        JSONArray out = new JSONArray();
        String q = norm(query);
        try {
            if (!id.equals(curId)) { closeText(); cur = load(files, id); curId = id; }
            for (int p = from; p < Math.min(to, cur.getNumberOfPages()) && !q.isEmpty(); p++) {
                List<Word> w = words(p);
                StringBuilder b = new StringBuilder();
                int[] at = new int[w.size()];
                for (int i = 0; i < at.length; i++) { if (i > 0) b.append(' '); at[i] = b.length(); b.append(norm(w.get(i).t)); }
                for (int i = b.indexOf(q); i >= 0; i = b.indexOf(q, i + q.length())) {
                    JSONArray r = new JSONArray();
                    for (int k = 0; k < at.length; k++) if (at[k] < i + q.length() && (k + 1 < at.length ? at[k + 1] - 1 : b.length()) > i) r.put(rect(w.get(k)));
                    if (r.length() > 0) out.put(new JSONObject().put("p", p).put("r", r));
                }
            }
        } catch (Exception | OutOfMemoryError e) { return out.toString(); }
        return out.toString();
    }

    // ---- طباعة الإضافات داخل نسخة جديدة ----
    private static PDColor color(String c) { int v = Integer.parseInt(c.substring(1), 16); return new PDColor(new float[]{(v >> 16 & 255) / 255f, (v >> 8 & 255) / 255f, (v & 255) / 255f}, PDDeviceRGB.INSTANCE); }
    private static void stroke(PDPageContentStream s, JSONArray p, float k, float dx, float dy, float m, float top) throws Exception {
        for (int i = 0; i < p.length(); i++) {
            float x = (dx + (float) p.getJSONArray(i).getDouble(0) * m) * k, y = top - (dy + (float) p.getJSONArray(i).getDouble(1) * m) * k;
            if (i == 0) s.moveTo(x, y); else s.lineTo(x, y);
            if (p.length() == 1) s.lineTo(x + .1f, y);
        }
        s.stroke();
    }
    private static Bitmap text(JSONObject o, float z) throws Exception {
        TextPaint tp = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
        tp.setTextSize((float) o.getDouble("s") * z);
        tp.setColor(Color.parseColor(o.getString("c")));
        String v = o.getString("v");
        StaticLayout l = StaticLayout.Builder.obtain(v, 0, v.length(), tp, Math.max(1, Math.round((float) o.getDouble("w") * z))).setTextDirection(TextDirectionHeuristics.FIRSTSTRONG_LTR).setLineSpacing(0, 1.08f).setIncludePad(false).build();
        Bitmap b = Bitmap.createBitmap(l.getWidth(), Math.max(1, l.getHeight()), Bitmap.Config.ARGB_8888);
        l.draw(new Canvas(b));
        return b;
    }

    static int stamp(Context c, Files files, String id, File to, String json) {
        init(c);
        try (PDDocument d = load(files, id)) {
            if (d.isEncrypted()) d.setAllSecurityToBeRemoved(true);
            JSONObject all = new JSONObject(json);
            for (java.util.Iterator<String> it = all.keys(); it.hasNext(); ) {
                String key = it.next();
                int n = Integer.parseInt(key);
                if (n >= d.getNumberOfPages()) continue;
                PDPage p = d.getPage(n);
                PDRectangle b = p.getCropBox();
                float w = b.getWidth(), h = b.getHeight(), k = shown(p)[0] / 1000f, top = shown(p)[1];
                int rot = ((p.getRotation() % 360) + 360) % 360;
                JSONArray L = all.getJSONArray(key);
                try (PDPageContentStream s = new PDPageContentStream(d, p, PDPageContentStream.AppendMode.APPEND, true, true)) {
                    // من إحداثيات الصفحة كما تظهر إلى إحداثيات الملف
                    Matrix m = rot == 90 ? new Matrix(0, 1, -1, 0, w, 0) : rot == 180 ? new Matrix(-1, 0, 0, -1, w, h) : rot == 270 ? new Matrix(0, -1, 1, 0, 0, h) : new Matrix(1, 0, 0, 1, 0, 0);
                    s.transform(new Matrix(1, 0, 0, 1, b.getLowerLeftX(), b.getLowerLeftY()));
                    s.transform(m);
                    s.setLineCapStyle(1);
                    s.setLineJoinStyle(1);
                    for (int i = 0; i < L.length(); i++) {
                        JSONObject o = L.getJSONObject(i);
                        String t = o.getString("k");
                        s.saveGraphicsState();
                        boolean mark = t.equals("hl") || o.optInt("m") == 1;
                        if (mark) { PDExtendedGraphicsState g = new PDExtendedGraphicsState(); g.setBlendMode(BlendMode.MULTIPLY); float a = t.equals("hl") ? 1f : .5f; g.setStrokingAlphaConstant(a); g.setNonStrokingAlphaConstant(a); s.setGraphicsStateParameters(g); }
                        if (t.equals("hl")) {
                            s.setNonStrokingColor(color(o.getString("c")));
                            JSONArray r = o.getJSONArray("r");
                            for (int j = 0; j < r.length(); j++) { JSONArray q = r.getJSONArray(j); s.addRect((float) q.getDouble(0) * k, top - (float) (q.getDouble(1) + q.getDouble(3)) * k, (float) q.getDouble(2) * k, (float) q.getDouble(3) * k); s.fill(); }
                        } else if (t.equals("ink")) {
                            s.setStrokingColor(color(o.getString("c")));
                            s.setLineWidth((float) o.getDouble("w") * k);
                            stroke(s, o.getJSONArray("p"), k, 0, 0, 1, top);
                        } else if (t.equals("sig")) {
                            float z = (float) (o.getDouble("w") / o.getDouble("vw"));
                            s.setStrokingColor(color(o.getString("c")));
                            s.setLineWidth(5 * z * k);
                            JSONArray st = o.getJSONArray("st");
                            for (int j = 0; j < st.length(); j++) stroke(s, st.getJSONArray(j), k, (float) o.getDouble("x"), (float) o.getDouble("y"), z, top);
                        } else if (t.equals("txt")) {
                            Bitmap bm = text(o, 3);
                            float iw = bm.getWidth() / 3f * k, ih = bm.getHeight() / 3f * k;
                            s.drawImage(LosslessFactory.createFromImage(d, bm), (float) o.getDouble("x") * k, top - (float) o.getDouble("y") * k - ih, iw, ih);
                            bm.recycle();
                        }
                        s.restoreGraphicsState();
                    }
                }
            }
            d.save(to);
            return d.getNumberOfPages();
        } catch (InvalidPasswordException e) { return -2;
        } catch (Exception | OutOfMemoryError e) { to.delete(); android.util.Log.e("Shadow", "stamp", e); return -1; }
    }
    static synchronized void closeText() { if (cur != null) try { cur.close(); } catch (Exception ignored) { } cur = null; curId = null; }
}
