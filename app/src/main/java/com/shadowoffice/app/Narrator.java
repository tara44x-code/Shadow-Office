package com.shadowoffice.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * قارئ الكتب بالصوت. الطابور هنا وليس في الواجهة، حتى تستمر القراءة والشاشة مطفأة.
 * الكتاب "كتل": فقرات المستند، أو صفحات PDF. كل الأوامر تعمل على خيط واحد.
 */
final class Narrator {
    interface Host { void event(String json); String page(int p); }
    private static Narrator one;
    static synchronized Narrator get(Context c) { if (one == null) one = new Narrator(c.getApplicationContext()); return one; }

    final Context c;
    private final Handler h;
    volatile Host host;
    volatile boolean playing, active;
    volatile String title = "";
    private TextToSpeech tts;
    private int state; // 0 لم يبدأ، 1 يبدأ، 2 جاهز، 3 غير متوفر
    private final List<Runnable> waiting = new java.util.ArrayList<>();
    private Map<String, Voice> voices = Collections.emptyMap();
    private JSONObject cfg = new JSONObject();
    private JSONArray blocks;
    private int total, curB, curS, nextB, nextS, queued, gen, errors, spoken;
    private boolean sleepChapter, drained;
    private final Set<Integer> chapters = new HashSet<>();
    private String latin = "en";
    private final Map<Integer, List<Segments.Seg>> cache = new LinkedHashMap<Integer, List<Segments.Seg>>() { @Override protected boolean removeEldestEntry(Map.Entry<Integer, List<Segments.Seg>> e) { return size() > 12; } };
    private AudioTrack silent;
    private PowerManager.WakeLock wake;
    private Object focus;
    private boolean resume;
    private final Runnable sleepNow = () -> { pause(); emit("sleep", null); }, idle = this::halt;
    private final AudioManager.OnAudioFocusChangeListener onFocus = f -> post(() -> {
        if (f == AudioManager.AUDIOFOCUS_GAIN) { if (resume) { resume = false; play(); } }
        else if (playing) { pause(); resume = f != AudioManager.AUDIOFOCUS_LOSS; }
    });
    private final BroadcastReceiver noisy = new BroadcastReceiver() { @Override public void onReceive(Context x, Intent i) { post(() -> { if (playing) pause(); }); } };
    private boolean noisyOn;

    private Narrator(Context c) {
        this.c = c;
        HandlerThread t = new HandlerThread("narrator");
        t.start();
        h = new Handler(t.getLooper());
    }
    private void post(Runnable r) { h.post(r); }

    private void emit(String type, JSONObject o) {
        Host x = host;
        if (x == null) return;
        try { x.event((o == null ? new JSONObject() : o).put("type", type).toString()); } catch (JSONException ignored) { }
    }
    private void emitState() {
        try { emit("state", new JSONObject().put("playing", playing).put("active", active)); } catch (JSONException ignored) { }
        SpeakService.update(c, this);
    }
    private void fail(String why, String lang) {
        try { emit("fail", new JSONObject().put("why", why).put("lang", lang)); } catch (JSONException ignored) { }
        halt();
    }

    // ---- المحرك ----
    private void ready(Runnable r) {
        if (state == 2) { r.run(); return; }
        if (state == 3) state = 0;
        waiting.add(r);
        if (state == 1) return;
        state = 1;
        tts = new TextToSpeech(c, s -> post(() -> {
            state = s == TextToSpeech.SUCCESS ? 2 : 3;
            if (state == 2) { tts.setOnUtteranceProgressListener(progress); refresh(); }
            List<Runnable> w = new java.util.ArrayList<>(waiting);
            waiting.clear();
            for (Runnable x : w) if (state == 2) x.run(); else fail("engine", "");
        }));
    }
    private void refresh() {
        Map<String, Voice> m = new HashMap<>();
        try { Set<Voice> v = tts.getVoices(); if (v != null) for (Voice x : v) m.put(x.getName(), x); } catch (Exception ignored) { }
        voices = m;
    }

    /** قائمة أصوات الجهاز: [{n: الاسم, l: اللغة, c: البلد, q: الجودة, net, off}] */
    void voices(java.util.function.Consumer<String> to) {
        post(() -> {
            Runnable give = () -> {
                refresh();
                JSONArray a = new JSONArray();
                for (Voice v : voices.values()) try {
                    a.put(new JSONObject().put("n", v.getName()).put("l", base(v.getLocale())).put("c", v.getLocale().getCountry()).put("q", v.getQuality()).put("net", v.isNetworkConnectionRequired()).put("off", v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)));
                } catch (Exception ignored) { }
                to.accept(a.toString());
            };
            if (state == 2) { give.run(); return; }
            Host old = host;
            ready(give);
            h.postDelayed(() -> { if (state != 2 && host == old) to.accept("[]"); }, 9000);
        });
    }
    static String base(Locale l) { try { String s = l.getLanguage(); return s.length() == 3 ? new Locale(s).toLanguageTag() : s; } catch (Exception e) { return l.getLanguage(); } }

    void config(String json) { post(() -> { try { cfg = new JSONObject(json); } catch (JSONException ignored) { } if (playing) { gen++; tts.stop(); from(curB, curS); pump(); } }); }

    /** يضبط صوت الجملة. يرجع false إذا اللغة غير متوفرة في الجهاز */
    static boolean dress(TextToSpeech t, Map<String, Voice> all, JSONObject cfg, String lang) {
        t.setSpeechRate((float) cfg.optDouble("rate", 1));
        t.setPitch((float) cfg.optDouble("pitch", 1));
        JSONObject v = cfg.optJSONObject("voices");
        Voice x = v == null ? null : all.get(v.optString(lang));
        if (x != null && t.setVoice(x) == TextToSpeech.SUCCESS) return true;
        int r = t.setLanguage(lang.equals("en") ? Locale.US : new Locale(lang));
        return r >= TextToSpeech.LANG_AVAILABLE;
    }
    Map<String, Voice> known() { return voices; }
    JSONObject cfg() { return cfg; }

    void sample(String voice, String lang, String text) {
        post(() -> ready(() -> {
            if (playing) pause();
            Voice v = voices.get(voice);
            tts.setSpeechRate((float) cfg.optDouble("rate", 1));
            tts.setPitch((float) cfg.optDouble("pitch", 1));
            if (v != null) tts.setVoice(v); else tts.setLanguage(new Locale(lang));
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "sample");
        }));
    }

    // ---- الكتاب ----
    /** {title, blocks?:[نص], n, b, s, chapters:[كتلة]} */
    void load(String json) {
        post(() -> {
            try {
                JSONObject o = new JSONObject(json);
                quiet();
                title = o.optString("title");
                blocks = o.optJSONArray("blocks");
                total = blocks != null ? blocks.length() : o.optInt("n");
                chapters.clear();
                JSONArray ch = o.optJSONArray("chapters");
                for (int i = 0; ch != null && i < ch.length(); i++) chapters.add(ch.getInt(i));
                cache.clear();
                spoken = 0; sleepChapter = false;
                h.removeCallbacks(sleepNow);
                from(o.optInt("b"), o.optInt("s"));
                StringBuilder s = new StringBuilder();
                for (int i = curB; i < Math.min(total, curB + (blocks != null ? 40 : 2)); i++) s.append(raw(i)).append(' ');
                latin = Segments.latin(s.toString());
                active = true;
                ready(this::play);
            } catch (Exception e) { fail("engine", ""); }
        });
    }
    private String raw(int b) { if (blocks != null) return blocks.optString(b); Host x = host; String t = x == null ? "" : x.page(b); return t == null ? "" : t; }
    private List<Segments.Seg> segs(int b) { List<Segments.Seg> l = cache.get(b); if (l == null) cache.put(b, l = Segments.split(raw(b), latin)); return l; }
    private void from(int b, int s) { curB = nextB = Math.max(0, b); curS = nextS = Math.max(0, s); queued = 0; drained = false; }

    private void pump() {
        int empty = 0;
        long t0 = System.currentTimeMillis();
        while (playing && queued < 2 && !drained) {
            while (nextB < total && nextS >= segs(nextB).size()) {
                nextB++; nextS = 0;
                if (sleepChapter && queued + spoken > 0 && chapters.contains(nextB)) { drained = true; break; }
                if (spoken == 0 && queued == 0 && (++empty > 40 || blocks == null && empty > 3 && System.currentTimeMillis() - t0 > 20000)) { fail("empty", ""); return; }
            }
            if (drained || nextB >= total) { drained = true; break; }
            Segments.Seg g = segs(nextB).get(nextS);
            if (!dress(tts, voices, cfg, g.lang)) { if (queued > 0) return; fail("lang", g.lang); return; }
            if (tts.speak(g.text, TextToSpeech.QUEUE_ADD, new Bundle(), gen + ":" + nextB + ":" + nextS + ":" + g.at) != TextToSpeech.SUCCESS) { state = 0; fail("engine", ""); return; }
            queued++; nextS++;
        }
        if (playing && drained && queued == 0) {
            if (nextB >= total) { if (spoken == 0) fail("empty", ""); else { emit("end", null); halt(); } }
            else { sleepChapter = false; curB = nextB; curS = 0; pause(); emit("sleep", null); }
        }
    }

    private final UtteranceProgressListener progress = new UtteranceProgressListener() {
        private int[] id(String s) { String[] p = s.split(":"); if (p.length != 4) return null; int[] r = new int[4]; for (int i = 0; i < 4; i++) r[i] = Integer.parseInt(p[i]); return r; }
        @Override public void onStart(String s) { post(() -> {
            int[] i = id(s);
            if (i == null || i[0] != gen) return;
            curB = i[1]; curS = i[2];
            int len = Math.max(1, raw2(i[1]));
            List<Segments.Seg> l = segs(i[1]);
            try { emit("at", new JSONObject().put("b", i[1]).put("s", i[2]).put("a", i[3]).put("z", i[3] + (i[2] < l.size() ? l.get(i[2]).text.length() : 0)).put("f", Math.min(1, i[3] / (double) len))); } catch (JSONException ignored) { }
        }); }
        /** الكلمة التي تُنطق الآن. بعض الأصوات لا ترسلها، فتبقى الجملة وحدها مظللة */
        @Override public void onRangeStart(String s, int from, int to, int frame) { if (cfg.optBoolean("follow", true)) post(() -> {
            int[] i = id(s);
            if (i == null || i[0] != gen || !playing) return;
            try { emit("word", new JSONObject().put("b", i[1]).put("a", i[3] + from).put("z", i[3] + to)); } catch (JSONException ignored) { }
        }); }
        private int raw2(int b) { List<Segments.Seg> l = segs(b); if (l.isEmpty()) return 1; Segments.Seg e = l.get(l.size() - 1); return e.at + e.text.length(); }
        private void next(String s, boolean ok) { post(() -> {
            int[] i = id(s);
            if (i == null || i[0] != gen) return;
            queued = Math.max(0, queued - 1);
            if (ok) { errors = 0; spoken++; } else if (++errors >= 3) { fail("voice", ""); return; }
            pump();
        }); }
        @Override public void onDone(String s) { next(s, true); }
        @Override public void onError(String s) { next(s, false); }
    };

    // ---- الأوامر ----
    void cmd(String x) {
        post(() -> {
            if (x.equals("stop")) { halt(); return; }
            if (!active) return;
            switch (x) {
                case "toggle": if (playing) pause(); else play(); break;
                case "play": if (!playing) play(); break;
                case "pause": if (playing) pause(); break;
                case "next": case "prev": skip(x.equals("next") ? 1 : -1); break;
            }
        });
    }
    /** في المستند: فقرة كاملة. في PDF: جملة */
    private void skip(int d) {
        int b = curB, s = curS;
        if (blocks != null) { if (d < 0 && s > 0) s = 0; else { s = 0; do b += d; while (b > 0 && b < total && segs(b).isEmpty()); } }
        else { s += d; if (s < 0) { b--; while (b > 0 && segs(b).isEmpty()) b--; s = b >= 0 ? Math.max(0, segs(b).size() - 1) : 0; } else if (s >= segs(b).size()) { b++; s = 0; } }
        if (b >= total) return;
        gen++; tts.stop(); from(Math.max(0, b), s);
        if (playing) pump(); else try { emit("at", new JSONObject().put("b", curB).put("s", curS).put("f", 0)); } catch (JSONException ignored) { }
    }
    void go(int b) { post(() -> { if (!active) return; gen++; if (tts != null) tts.stop(); from(b, 0); if (playing) pump(); else play(); }); }

    /** دقائق، أو -1 لنهاية الفصل، أو 0 للإلغاء */
    void sleep(int min) { post(() -> { h.removeCallbacks(sleepNow); sleepChapter = min < 0; if (min > 0) h.postDelayed(sleepNow, min * 60000L); }); }

    private void play() {
        if (state != 2) { ready(this::play); return; }
        h.removeCallbacks(idle);
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        AudioAttributes at = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
        tts.setAudioAttributes(at);
        if (Build.VERSION.SDK_INT >= 26) { AudioFocusRequest r = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(at).setOnAudioFocusChangeListener(onFocus, h).build(); focus = r; am.requestAudioFocus(r); }
        playing = true; resume = false; errors = 0; gen++;
        from(curB, curS);
        if (wake == null) { wake = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "shadow:read"); wake.setReferenceCounted(false); }
        wake.acquire(12 * 3600000L);
        if (!noisyOn) { c.registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)); noisyOn = true; }
        hum(true);
        emitState();
        pump();
    }
    private void quiet() {
        gen++; queued = 0; playing = false;
        if (state == 2) tts.stop();
        hum(false);
        if (wake != null && wake.isHeld()) wake.release();
        if (noisyOn) { try { c.unregisterReceiver(noisy); } catch (Exception ignored) { } noisyOn = false; }
    }
    private void pause() { quiet(); h.postDelayed(idle, 600000); emitState(); }
    private void halt() {
        quiet();
        resume = false;
        h.removeCallbacks(idle); h.removeCallbacks(sleepNow);
        if (Build.VERSION.SDK_INT >= 26 && focus != null) ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).abandonAudioFocusRequest((AudioFocusRequest) focus);
        focus = null;
        active = false;
        emitState();
    }

    /** الصوت يخرج من تطبيق محرك الكلام، فنشغل مقطعاً صامتاً حتى تصل أزرار السماعة إلينا */
    private void hum(boolean on) {
        try {
            if (silent != null) { silent.stop(); silent.release(); silent = null; }
            if (!on) return;
            short[] z = new short[8000];
            silent = new AudioTrack(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(), new AudioFormat.Builder().setSampleRate(8000).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build(), z.length * 2, AudioTrack.MODE_STATIC, AudioManager.AUDIO_SESSION_ID_GENERATE);
            silent.write(z, 0, z.length);
            silent.setLoopPoints(0, z.length, -1);
            silent.play();
        } catch (Exception e) { silent = null; }
    }
}
