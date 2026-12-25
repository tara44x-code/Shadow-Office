package com.shadowoffice.app;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.Locale;

/** القراءة بصوت الجهاز */
final class Speech {
    interface Event { void done(String id, int ok); }
    private final Context c;
    private final Event ev;
    private TextToSpeech tts;
    private int state; // 0 لم يبدأ، 1 يبدأ، 2 جاهز، 3 غير متوفر
    private Runnable next;

    Speech(Context c, Event e) { this.c = c; ev = e; }

    void speak(String id, String text, String lang, float rate) {
        Runnable r = () -> {
            if (state != 2 || tts.setLanguage(lang.equals("ar") ? new Locale("ar") : Locale.US) < TextToSpeech.LANG_AVAILABLE) { ev.done(id, 0); return; }
            tts.setSpeechRate(rate);
            if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) ev.done(id, 0);
        };
        if (state >= 2) { r.run(); return; }
        next = r;
        if (state == 1) return;
        state = 1;
        tts = new TextToSpeech(c, s -> {
            state = s == TextToSpeech.SUCCESS ? 2 : 3;
            if (state == 2) tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { ev.done(id, 1); }
                @Override public void onError(String id) { ev.done(id, 0); }
            });
            Runnable n = next;
            next = null;
            if (n != null) n.run();
        });
    }
    void stop() { next = null; if (state == 2) tts.stop(); }
    void close() { next = null; if (tts != null) tts.shutdown(); }
}
