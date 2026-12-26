package com.shadowoffice.app;

import android.content.Context;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.TimeUnit;

/** يحول الفصل إلى ملف M4A يعمل على أي مشغل */
final class AudioExport {
    interface Progress { void at(int percent); }
    private static final int RATE = 24000;
    static volatile boolean cancel;

    private final MediaMuxer mux;
    private final MediaCodec enc;
    private final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
    private int track = -1;
    private long samples;

    private AudioExport(File out) throws IOException {
        MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 1);
        f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        f.setInteger(MediaFormat.KEY_BIT_RATE, 64000);
        f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        enc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
        mux = new MediaMuxer(out.getPath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        enc.start();
    }

    private void drain(boolean end) {
        for (int idle = 0; idle < (end ? 200 : 1); ) {
            int i = enc.dequeueOutputBuffer(info, end ? 10000 : 0);
            if (i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { track = mux.addTrack(enc.getOutputFormat()); mux.start(); }
            else if (i >= 0) {
                if (info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && track >= 0) mux.writeSampleData(track, enc.getOutputBuffer(i), info);
                boolean last = (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
                enc.releaseOutputBuffer(i, false);
                if (last) return;
            } else idle++;
        }
    }
    private void feed(short[] s, int n) {
        for (int o = 0; o < n; ) {
            int i = enc.dequeueInputBuffer(10000);
            if (i < 0) { drain(false); continue; }
            ByteBuffer b = enc.getInputBuffer(i).order(ByteOrder.nativeOrder());
            b.clear();
            int k = Math.min(n - o, b.remaining() / 2);
            for (int j = 0; j < k; j++) b.putShort(s[o + j]);
            enc.queueInputBuffer(i, 0, k * 2, samples * 1000000 / RATE, 0);
            samples += k; o += k;
            drain(false);
        }
    }
    private void finish() {
        int i;
        while ((i = enc.dequeueInputBuffer(10000)) < 0) drain(false);
        enc.queueInputBuffer(i, 0, 0, samples * 1000000 / RATE, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
        drain(true);
        mux.stop();
    }
    private void close() { try { enc.stop(); } catch (Exception ignored) { } enc.release(); try { mux.release(); } catch (Exception ignored) { } }

    /** ملف WAV من محرك الكلام، بأي تردد، إلى 24000 أحادي */
    private void wav(File f) throws IOException {
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
            byte[] all = new byte[(int) Math.min(r.length(), 200 << 20)];
            r.readFully(all);
            ByteBuffer b = ByteBuffer.wrap(all).order(ByteOrder.LITTLE_ENDIAN);
            if (all.length < 44 || b.getInt(0) != 0x46464952) throw new IOException("wav");
            int rate = 0, ch = 1, bits = 16, p = 12;
            while (p + 8 <= all.length) {
                int id = b.getInt(p), sz = b.getInt(p + 4);
                if (id == 0x20746d66) { ch = b.getShort(p + 10); rate = b.getInt(p + 12); bits = b.getShort(p + 22); }
                else if (id == 0x61746164) { p += 8; if (sz <= 0 || p + sz > all.length) sz = all.length - p; if (bits != 16 || rate <= 0 || ch < 1) throw new IOException("format");
                    int n = sz / 2 / ch, m = (int) ((long) n * RATE / rate); short[] o = new short[m];
                    for (int i = 0; i < m; i++) { double x = (double) i * rate / RATE; int a = (int) x; double t = x - a; int u = b.getShort(p + a * 2 * ch), v = a + 1 < n ? b.getShort(p + (a + 1) * 2 * ch) : u; o[i] = (short) (u + (v - u) * t); }
                    feed(o, m); return; }
                if (sz < 0) break;
                p += 8 + sz + (sz & 1);
            }
            throw new IOException("data");
        }
    }

    /** يرجع {secs, size} أو {error} */
    static String run(Context c, Narrator nar, JSONArray blocks, File out, Progress pr) throws Exception {
        cancel = false;
        SynchronousQueue<Integer> init = new SynchronousQueue<>();
        TextToSpeech t = new TextToSpeech(c, s -> new Thread(() -> { try { init.offer(s, 5, TimeUnit.SECONDS); } catch (InterruptedException ignored) { } }).start());
        PowerManager.WakeLock w = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "shadow:export");
        w.acquire(3 * 3600000L);
        File tmp = new File(c.getCacheDir(), "seg.wav");
        AudioExport x = null;
        boolean ok = false;
        try {
            Integer s = init.poll(15, TimeUnit.SECONDS);
            if (s == null || s != TextToSpeech.SUCCESS) return "{\"error\":\"engine\"}";
            java.util.concurrent.LinkedBlockingQueue<String> done = new java.util.concurrent.LinkedBlockingQueue<>();
            t.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String i) { }
                @Override public void onDone(String i) { done.offer(i); }
                @Override public void onError(String i) { done.offer("!" + i); }
            });
            Map<String, Voice> v = new HashMap<>();
            Set<Voice> vs = t.getVoices();
            if (vs != null) for (Voice q : vs) v.put(q.getName(), q);
            StringBuilder all = new StringBuilder();
            long chars = 0, at = 0;
            for (int i = 0; i < blocks.length(); i++) { chars += blocks.getString(i).length(); if (all.length() < 6000) all.append(blocks.getString(i)).append(' '); }
            String latin = Segments.latin(all.toString());
            x = new AudioExport(out);
            int bad = 0, good = 0;
            for (int i = 0; i < blocks.length(); i++) {
                List<Segments.Seg> l = Segments.split(blocks.getString(i), latin);
                for (int k = 0; k < l.size(); k++) {
                    if (cancel) return "{\"error\":\"cancel\"}";
                    Segments.Seg g = l.get(k);
                    if (!Narrator.dress(t, v, nar.cfg(), g.lang)) return new JSONObject().put("error", "lang").put("lang", g.lang).toString();
                    String id = i + "-" + k;
                    tmp.delete();
                    done.clear();
                    if (t.synthesizeToFile(g.text, null, tmp, id) != TextToSpeech.SUCCESS) return "{\"error\":\"engine\"}";
                    String r = done.poll(90, TimeUnit.SECONDS);
                    if (id.equals(r) && tmp.length() > 44) { x.wav(tmp); good++; } else if (++bad > 3) return "{\"error\":\"voice\"}";
                    at += g.text.length();
                    pr.at((int) Math.min(99, at * 100 / Math.max(1, chars)));
                }
                if (!l.isEmpty()) x.feed(new short[RATE / 3], RATE / 3);
            }
            if (good == 0) return "{\"error\":\"empty\"}";
            x.finish();
            ok = true;
            return new JSONObject().put("secs", x.samples / RATE).put("size", out.length()).put("skipped", bad).toString();
        } finally {
            if (x != null) x.close();
            t.shutdown();
            tmp.delete();
            if (w.isHeld()) w.release();
            if (!ok) out.delete();
        }
    }
}
