package com.shadowoffice.app;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** يرتب الكلام الذي وُجد في صورة الصفحة: يجمع السطور في فقاعات، ويرتبها حسب المربعات. بلا أي اعتماد على أندرويد */
final class Comic {
    static final class Word { float x, y, w, h; String t; Word(float x, float y, float w, float h, String t) { this.x = x; this.y = y; this.w = w; this.h = h; this.t = t; } }
    static final class Line { float x, y, w, h, angle, conf = 1; List<Word> words = new ArrayList<>(); }
    static class Box { float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f; void add(float a, float b, float c, float d) { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); } }
    static final class Bubble extends Box { List<Line> lines = new ArrayList<>(); }

    /** @param px ألوان الصورة، w×h. @param rtl مانغا: المربعات من اليمين. النتيجة بإحداثيات الصورة */
    static List<Word> read(int[] px, int w, int h, List<Line> in, boolean rtl) {
        List<Bubble> b = new ArrayList<>();
        for (Bubble x : bubbles(in)) if (speech(x) && plain(px, w, h, x)) b.add(x);
        List<Word> out = new ArrayList<>();
        if (b.isEmpty()) return out;
        List<int[]> panels = panels(px, w, h, rtl);
        List<List<Bubble>> by = new ArrayList<>();
        for (int i = 0; i < panels.size(); i++) by.add(new ArrayList<>());
        for (Bubble x : b) {
            int best = 0; float top = -1e18f;
            for (int i = 0; i < panels.size(); i++) {
                int[] p = panels.get(i);
                float ox = Math.min(p[2], x.x1) - Math.max(p[0], x.x0), oy = Math.min(p[3], x.y1) - Math.max(p[1], x.y0);
                float v = ox > 0 && oy > 0 ? ox * oy : Math.min(0, ox) + Math.min(0, oy);
                if (v > top) { top = v; best = i; }
            }
            by.get(best).add(x);
        }
        for (List<Bubble> l : by) for (Bubble x : order(l, rtl)) say(x, out);
        return out;
    }

    // ---- السطور إلى فقاعات ----
    static List<Bubble> bubbles(List<Line> in) {
        List<Line> l = new ArrayList<>();
        for (Line x : in) if (!x.words.isEmpty() && Math.abs(x.angle) < 9 && x.conf >= .4f) l.add(x);
        Collections.sort(l, (a, b) -> Float.compare(a.y, b.y));
        int n = l.size();
        int[] g = new int[n];
        for (int i = 0; i < n; i++) g[i] = i;
        for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) {
            Line a = l.get(i), b = l.get(j);
            float hh = Math.min(a.h, b.h), gap = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h), over = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            boolean below = gap < hh * .75f && over > Math.min(a.w, b.w) * .4f, beside = gap < -hh * .6f && over > -hh * .9f;
            if (Math.max(a.h, b.h) < hh * 1.9f && (below || beside)) { int p = root(g, i), q = root(g, j); g[Math.max(p, q)] = Math.min(p, q); }
        }
        java.util.Map<Integer, Bubble> m = new java.util.LinkedHashMap<>();
        for (int i = 0; i < n; i++) {
            Bubble b = m.get(root(g, i));
            if (b == null) m.put(root(g, i), b = new Bubble());
            Line x = l.get(i);
            b.lines.add(x);
            b.add(x.x, x.y, x.x + x.w, x.y + x.h);
        }
        return new ArrayList<>(m.values());
    }
    private static int root(int[] g, int i) { while (g[i] != i) i = g[i]; return i; }

    /** رقم الصفحة والحروف الوحيدة ليست كلاماً */
    private static boolean speech(Bubble b) {
        int letters = 0, all = 0;
        for (Line l : b.lines) for (Word w : l.words) for (int i = 0; i < w.t.length(); i++) { all++; if (Character.isLetter(w.t.charAt(i))) letters++; }
        return letters >= 2 && letters * 2 > all || letters == 1 && all <= 3 && "IiAaOo".indexOf(b.lines.get(0).words.get(0).t.charAt(0)) >= 0;
    }

    /** الفقاعة خلفيتها لون واحد. الكتابة على الرسم (لافتات ومؤثرات) تُترك */
    private static boolean plain(int[] px, int w, int h, Bubble b) {
        float pad = b.lines.get(0).h * .25f;
        int x0 = (int) Math.max(0, b.x0 - pad), y0 = (int) Math.max(0, b.y0 - pad), x1 = (int) Math.min(w, b.x1 + pad), y1 = (int) Math.min(h, b.y1 + pad);
        if (x1 <= x0 || y1 <= y0) return false;
        int[] bin = new int[512];
        long[] r = new long[512], g = new long[512], u = new long[512];
        int sx = Math.max(1, (x1 - x0) / 160), sy = Math.max(1, (y1 - y0) / 120), n = 0;
        for (int y = y0; y < y1; y += sy) for (int x = x0; x < x1; x += sx) { int c = px[y * w + x], R = c >> 16 & 255, G = c >> 8 & 255, B = c & 255, k = R >> 5 << 6 | G >> 5 << 3 | B >> 5; bin[k]++; r[k] += R; g[k] += G; u[k] += B; n++; }
        int m = 0;
        for (int i = 1; i < 512; i++) if (bin[i] > bin[m]) m = i;
        long R = r[m] / bin[m], G = g[m] / bin[m], B = u[m] / bin[m];
        int same = 0;
        for (int y = y0; y < y1; y += sy) for (int x = x0; x < x1; x += sx) { int c = px[y * w + x]; if (Math.abs((c >> 16 & 255) - R) < 22 && Math.abs((c >> 8 & 255) - G) < 22 && Math.abs((c & 255) - B) < 22) same++; }
        return same > n * .42f;
    }

    // ---- المربعات: نقطع الصفحة عند الفراغات بين الرسوم ----
    static List<int[]> panels(int[] px, int w, int h, boolean rtl) {
        int k = Math.max(1, Math.max(w, h) / 900), W = w / k, H = h / k;
        // لون الهامش: الأكثر على أطراف الصورة
        int[] hist = new int[16];
        for (int x = 0; x < W; x++) { hist[lum(px[Math.min(h - 1, k) * w + x * k]) >> 4]++; hist[lum(px[(H - 2) * k * w + x * k]) >> 4]++; }
        for (int y = 0; y < H; y++) { hist[lum(px[y * k * w + Math.min(w - 1, k)]) >> 4]++; hist[lum(px[y * k * w + (W - 2) * k]) >> 4]++; }
        int m = 0;
        for (int i = 1; i < 16; i++) if (hist[i] > hist[m]) m = i;
        int bg = m * 16 + 8;
        int[][] sum = new int[H + 1][W + 1]; // عدد النقاط المرسومة
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) sum[y + 1][x + 1] = sum[y][x + 1] + sum[y + 1][x] - sum[y][x] + (Math.abs(lum(px[y * k * w + x * k]) - bg) > 26 ? 1 : 0);
        List<int[]> o = new ArrayList<>();
        cut(sum, 0, 0, W, H, rtl, 0, o, Math.max(3, H / 180), W * H / 60);
        for (int[] p : o) for (int i = 0; i < 4; i++) p[i] *= k;
        if (o.isEmpty()) o.add(new int[]{0, 0, w, h});
        return o;
    }
    private static int lum(int c) { return ((c >> 16 & 255) * 77 + (c >> 8 & 255) * 150 + (c & 255) * 29) >> 8; }
    private static int ink(int[][] s, int x0, int y0, int x1, int y1) { return s[y1][x1] - s[y0][x1] - s[y1][x0] + s[y0][x0]; }
    private static void cut(int[][] s, int x0, int y0, int x1, int y1, boolean rtl, int deep, List<int[]> o, int gap, int min) {
        if ((x1 - x0) * (y1 - y0) < min) return;
        for (int dir = 0; dir < 2 && deep < 8; dir++) {
            List<int[]> parts = new ArrayList<>();
            int len = dir == 0 ? y1 - y0 : x1 - x0, side = dir == 0 ? x1 - x0 : y1 - y0, from = -1, empty = 0;
            for (int i = 0; i <= len; i++) {
                boolean blank = i == len || (dir == 0 ? ink(s, x0, y0 + i, x1, y0 + i + 1) : ink(s, x0 + i, y0, x0 + i + 1, y1)) <= side / 150;
                if (!blank) { if (from < 0) from = i; empty = 0; }
                else if (++empty >= gap && from >= 0 || i == len && from >= 0) { parts.add(new int[]{from, i - empty + 1}); from = -1; }
            }
            int real = 0;
            for (int[] p : parts) if ((p[1] - p[0]) * side >= min) real++;
            if (real > 1 || real == 1 && parts.size() == 1 && parts.get(0)[1] - parts.get(0)[0] < len * .97f) {
                if (dir == 1 && rtl) Collections.reverse(parts);
                for (int[] p : parts) if (dir == 0) cut(s, x0, y0 + p[0], x1, y0 + p[1], rtl, deep + 1, o, gap, min); else cut(s, x0 + p[0], y0, x0 + p[1], y1, rtl, deep + 1, o, gap, min);
                return;
            }
        }
        o.add(new int[]{x0, y0, x1, y1});
    }

    // ---- ترتيب الفقاعات داخل المربع: ما كان أعلى بالكامل أولاً، ثم المتجاور حسب اتجاه القراءة ----
    static List<Bubble> order(List<Bubble> l, boolean rtl) {
        if (l.size() < 2) return l;
        for (int dir = 0; dir < 2; dir++) {
            final boolean v = dir == 0, back = !v && rtl;
            List<Bubble> s = new ArrayList<>(l);
            Collections.sort(s, (a, b) -> back ? Float.compare(b.x1, a.x1) : v ? Float.compare(a.y0, b.y0) : Float.compare(a.x0, b.x0));
            List<Bubble> out = new ArrayList<>(), part = new ArrayList<>();
            float end = 0;
            int n = 0;
            for (Bubble b : s) {
                float a = v ? b.y0 : back ? -b.x1 : b.x0, z = v ? b.y1 : back ? -b.x0 : b.x1, soft = b.lines.get(0).h * .4f;
                if (!part.isEmpty() && a >= end - soft) { n++; out.addAll(order(part, rtl)); part = new ArrayList<>(); end = z; }
                else end = part.isEmpty() ? z : Math.max(end, z);
                part.add(b);
            }
            if (n > 0) { out.addAll(order(part, rtl)); return out; }
        }
        List<Bubble> s = new ArrayList<>(l);
        Collections.sort(s, (a, b) -> Float.compare(a.y0 + a.y1, b.y0 + b.y1));
        return s;
    }

    // ---- الفقاعة إلى كلمات تُقرأ ----
    private static void say(Bubble b, List<Word> out) {
        Collections.sort(b.lines, (p, q) -> Math.abs(p.y + p.h / 2 - q.y - q.h / 2) < Math.min(p.h, q.h) * .5f ? Float.compare(p.x, q.x) : Float.compare(p.y, q.y));
        List<Word> l = new ArrayList<>();
        int up = 0, low = 0;
        boolean join = false;
        for (Line x : b.lines) {
            for (int i = 0; i < x.words.size(); i++) {
                Word w = x.words.get(i);
                String t = w.t.replaceAll("[\\s\\u00a0]+", "").replace('|', 'I').replace('’', '\'').replace('‘', '\'');
                if (t.equals("l")) t = "I";
                if (t.isEmpty()) continue;
                for (int k = 0; k < t.length(); k++) { if (Character.isUpperCase(t.charAt(k))) up++; else if (Character.isLowerCase(t.charAt(k))) low++; }
                if (join) { Word p = l.get(l.size() - 1); p.t = p.t.substring(0, p.t.length() - 1) + t; join = false; }
                else l.add(new Word(w.x, w.y, w.w, w.h, t));
                // كلمة مقطوعة في آخر السطر
                join = i == x.words.size() - 1 && t.length() > 2 && t.endsWith("-") && !t.endsWith("--") && Character.isLetter(t.charAt(t.length() - 2));
            }
        }
        if (l.isEmpty()) return;
        if (up > 2 && up > low * 2) { // الكوميكس كله حروف كبيرة، وبعض الأصوات تتهجاها
            boolean start = true;
            for (Word w : l) {
                String t = w.t.toLowerCase(java.util.Locale.ROOT);
                int i = 0;
                while (i < t.length() && !Character.isLetter(t.charAt(i))) i++;
                if (i < t.length() && (start || t.matches("[^a-z]*i('.*|[^a-z]*)"))) t = t.substring(0, i) + Character.toUpperCase(t.charAt(i)) + t.substring(i + 1);
                w.t = t;
                start = t.matches(".*[.!?…][\"')]*");
            }
        }
        Word e = l.get(l.size() - 1);
        if (Character.isLetterOrDigit(e.t.charAt(e.t.length() - 1))) e.t += "."; // وقفة بين فقاعة وأخرى
        out.addAll(l);
    }
}
