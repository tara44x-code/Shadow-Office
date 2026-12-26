package com.shadowoffice.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

/** إشعار التحكم وأزرار السماعة، ويبقي القراءة مستمرة والتطبيق بالخلفية */
public class SpeakService extends Service {
    private static volatile SpeakService live;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private MediaSession session;

    static void update(Context c, Narrator n) {
        MAIN.post(() -> {
            SpeakService s = live;
            if (!n.active) { if (s != null) s.stopSelf(); return; }
            if (s != null) { s.show(n); return; }
            if (!n.playing) return;
            Intent i = new Intent(c, SpeakService.class);
            try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (Exception ignored) { /* الخلفية ممنوعة: تستمر القراءة ما دام التطبيق مفتوحاً */ }
        });
    }

    @Override public void onCreate() {
        super.onCreate();
        T.load(this);
        live = this;
        Narrator n = Narrator.get(this);
        session = new MediaSession(this, "ShadowOffice");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { n.cmd("play"); }
            @Override public void onPause() { n.cmd("pause"); }
            @Override public void onSkipToNext() { n.cmd("next"); }
            @Override public void onSkipToPrevious() { n.cmd("prev"); }
            @Override public void onFastForward() { n.cmd("next"); }
            @Override public void onRewind() { n.cmd("prev"); }
            @Override public void onStop() { n.cmd("stop"); }
        });
        session.setActive(true);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("read", T.r("القراءة بصوت"), NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        Narrator n = Narrator.get(this);
        show(n);
        if (i != null && i.getAction() != null) n.cmd(i.getAction());
        if (!n.active) stopSelf();
        return START_NOT_STICKY;
    }

    private Notification.Action act(int icon, String t, String a) {
        PendingIntent p = PendingIntent.getService(this, a.hashCode(), new Intent(this, SpeakService.class).setAction(a), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), t, p).build();
    }

    private void show(Narrator n) {
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, n.title).putString(MediaMetadata.METADATA_KEY_ARTIST, "Shadow Office").build());
        session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP)
            .setState(n.playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1).build());
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "read") : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_read).setContentTitle(n.title).setContentText(n.playing ? T.r("يقرأ الآن") : T.r("متوقف مؤقتاً")).setShowWhen(false).setOngoing(n.playing).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE))
            .addAction(act(android.R.drawable.ic_media_previous, T.r("السابق"), "prev")).addAction(act(n.playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, n.playing ? T.r("إيقاف مؤقت") : T.r("تشغيل"), "toggle")).addAction(act(android.R.drawable.ic_media_next, T.r("التالي"), "next")).addAction(act(android.R.drawable.ic_menu_close_clear_cancel, T.r("إنهاء"), "stop"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (Build.VERSION.SDK_INT >= 29) startForeground(7, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(7, b.build());
    }

    @Override public void onTaskRemoved(Intent i) { Narrator.get(this).cmd("stop"); stopSelf(); }
    @Override public void onDestroy() { live = null; session.release(); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
