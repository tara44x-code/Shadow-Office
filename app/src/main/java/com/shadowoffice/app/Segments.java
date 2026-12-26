package com.shadowoffice.app;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** يقسم النص إلى جمل قصيرة ويعرف لغة كل جملة. بلا أي اعتماد على أندرويد */
final class Segments {
    static final class Seg { String text, lang; int at; }
    private static final Map<String, String[]> WORDS = new HashMap<>();
    static {
        WORDS.put("en", " the and of to in is that was for with ".trim().split(" "));
        WORDS.put("fr", "le la les des est une dans que pour et".split(" "));
        WORDS.put("de", "der die und das ist nicht ein mit den von".split(" "));
        WORDS.put("es", "el los una que por con para las del es".split(" "));
        WORDS.put("tr", "bir ve bu için ile da de çok gibi olarak".split(" "));
        WORDS.put("it", "il che di una per non sono con della gli".split(" "));
        WORDS.put("pt", "o que não uma para com os dos em é".split(" "));
    }

    /** لغة النص اللاتيني من الكلمات الشائعة */
    static String latin(String t) {
        String best = "en";
        int top = 0;
        Map<String, Integer> n = new HashMap<>();
        for (String w : t.toLowerCase(Locale.ROOT).split("[^\\p{L}]+")) for (Map.Entry<String, String[]> e : WORDS.entrySet()) for (String x : e.getValue()) if (x.equals(w)) n.merge(e.getKey(), 1, Integer::sum);
        for (Map.Entry<String, Integer> e : n.entrySet()) if (e.getValue() > top || (e.getValue() == top && e.getKey().equals("en"))) { top = e.getValue(); best = e.getKey(); }
        return best;
    }

    static String lang(String t, String latin) {
        int ar = 0, la = 0, ru = 0, zh = 0, ja = 0, ko = 0, he = 0, hi = 0, fa = 0;
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            if (!Character.isLetter(c)) continue;
            if (c >= 0x600 && c <= 0x6ff || c >= 0xfb50 && c <= 0xfeff) { ar++; if ("پچژگکی".indexOf(c) >= 0) fa++; }
            else if (c < 0x250 || c >= 0x1e00 && c < 0x1f00) la++;
            else if (c >= 0x400 && c < 0x530) ru++;
            else if (c >= 0x590 && c < 0x600) he++;
            else if (c >= 0x900 && c < 0x980) hi++;
            else if (c >= 0x3040 && c < 0x3100) ja++;
            else if (c >= 0xac00 && c < 0xd7b0) ko++;
            else if (c >= 0x4e00 && c < 0xa000) zh++;
        }
        int m = Math.max(ar, Math.max(la, Math.max(ru, Math.max(he, Math.max(hi, Math.max(ko, zh + ja))))));
        if (m == 0) return null;
        if (m == ar) return fa * 12 > ar ? "fa" : "ar";
        return m == la ? latin : m == ru ? "ru" : m == he ? "he" : m == hi ? "hi" : m == ko ? "ko" : ja > 0 ? "ja" : "zh";
    }

    static List<Seg> split(String raw, String latin) {
        String t = raw.replaceAll("\\s+", " ").trim();
        List<Seg> o = new ArrayList<>();
        int s = 0;
        String last = null;
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            boolean stop = ".!?؟؛…。！？।".indexOf(c) >= 0 && (i + 1 == t.length() || t.charAt(i + 1) == ' ' || c >= 0x3000 || "\"»”)".indexOf(t.charAt(i + 1)) >= 0);
            if (stop) while (i + 1 < t.length() && ".!?؟…\"»”)".indexOf(t.charAt(i + 1)) >= 0) i++;
            // "د." أو "3." ليست نهاية جملة
            if (stop && c == '.' && i + 1 < t.length() && (i - s < 3 || i >= 2 && t.charAt(i - 2) == ' ' && Character.isLetterOrDigit(t.charAt(i - 1)))) stop = false;
            boolean longOne = i - s >= 280;
            if (longOne && !stop) { int b = Math.max(t.lastIndexOf('،', i), Math.max(t.lastIndexOf(',', i), -1)); if (b <= s + 80) b = t.lastIndexOf(' ', i); if (b > s + 80) i = b; stop = true; }
            if (stop || i + 1 >= t.length()) {
                String x = t.substring(s, Math.min(t.length(), i + 1)).trim();
                if (!x.isEmpty()) {
                    Seg g = new Seg();
                    g.text = x; g.at = s;
                    while (g.at < t.length() && t.charAt(g.at) == ' ') g.at++;
                    String l = lang(x, latin);
                    boolean num = l == null && x.chars().anyMatch(Character::isDigit);
                    g.lang = l != null ? l : last != null ? last : "ar";
                    if (l != null || num) { o.add(g); last = g.lang; }
                }
                s = i + 1;
            }
        }
        return o;
    }
}
