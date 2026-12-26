package com.shadowoffice.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.GridLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** شاشة القفل. مرسومة خارج صفحة الويب حتى لا يستطيع محتوى أي ملف تجاوزها. الرمز لا يُحفظ، بل بصمته المشفرة فقط */
final class Lock {
    interface Done { void done(boolean ok); }
    private static final int ROUNDS = 150000;
    private final Activity act;
    private final FrameLayout root;
    private final View content;
    private final SharedPreferences p;
    private View panel;
    private TextView title, dots;
    private final StringBuilder pin = new StringBuilder();
    private String first;
    private int mode; // 0 فتح، 1 رمز جديد، 2 تأكيد، 3 تحقق قبل التعطيل، 4 تحقق قبل التغيير
    private boolean busy;
    private Done done;

    Lock(Activity a, FrameLayout r, View c) { act = a; root = r; content = c; p = a.getSharedPreferences("lock", Context.MODE_PRIVATE); }

    boolean on() { return p.contains("hash"); }
    boolean showing() { return panel != null; }
    boolean locked() { return panel != null && mode == 0; }
    boolean bio() { return p.getBoolean("bio", false); }
    void bio(boolean v) { p.edit().putBoolean("bio", v).apply(); }

    boolean canBio() {
        if (Build.VERSION.SDK_INT < 30) return false;
        BiometricManager m = act.getSystemService(BiometricManager.class);
        return m != null && m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    void lock() {
        if (!on() || locked()) return;
        if (showing()) end(false);
        open(0, null);
    }
    void set(Done d) { open(on() ? 4 : 1, d); }
    void remove(Done d) { if (on()) open(3, d); else d.done(false); }

    /** زر الرجوع. يرجع true إذا كانت الشاشة قفلاً حقيقياً ويجب الخروج */
    boolean back() { if (mode == 0) return true; if (!busy) end(false); return false; }

    private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, act.getResources().getDisplayMetrics())); }

    private void open(int m, Done d) {
        if (panel != null) root.removeView(panel);
        mode = m; done = d; first = null; pin.setLength(0);
        content.clearFocus();
        android.view.inputmethod.InputMethodManager im = (android.view.inputmethod.InputMethodManager) act.getSystemService(Context.INPUT_METHOD_SERVICE);
        im.hideSoftInputFromWindow(root.getWindowToken(), 0);
        LinearLayout box = new LinearLayout(act);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.parseColor("#171916"));
        box.setClickable(true);
        box.setFilterTouchesWhenObscured(true);
        ImageView ic = new ImageView(act);
        ic.setImageResource(R.mipmap.ic_launcher);
        boolean small = act.getResources().getConfiguration().screenHeightDp < 560;
        if (!small) box.addView(ic, new LinearLayout.LayoutParams(dp(72), dp(72)));
        title = text(18, "#ECEEE6");
        title.setPadding(dp(24), dp(small ? 4 : 18), dp(24), dp(4));
        box.addView(title);
        dots = text(26, "#DFEE4E");
        dots.setMinHeight(dp(44));
        dots.setLetterSpacing(.25f);
        box.addView(dots);
        GridLayout g = new GridLayout(act);
        g.setColumnCount(3);
        g.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        String[] keys = {"1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "✓"};
        for (String k : keys) {
            Button b = new Button(act, null, android.R.attr.borderlessButtonStyle);
            b.setText(k);
            b.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 26);
            boolean go = k.equals("✓");
            b.setTextColor(Color.parseColor(go ? "#171916" : "#ECEEE6"));
            GradientDrawable s = new GradientDrawable();
            s.setCornerRadius(dp(22));
            s.setColor(Color.parseColor(go ? "#DFEE4E" : "#2A2D27"));
            b.setBackground(s);
            b.setFilterTouchesWhenObscured(true);
            b.setContentDescription(go ? T.r("تم") : k.equals("⌫") ? T.r("مسح") : k);
            b.setOnClickListener(v -> key(k));
            GridLayout.LayoutParams lp = new GridLayout.LayoutParams();
            lp.width = dp(78); lp.height = dp(small ? 50 : 64);
            lp.setMargins(dp(7), dp(small ? 3 : 7), dp(7), dp(small ? 3 : 7));
            g.addView(b, lp);
        }
        box.addView(g, new LinearLayout.LayoutParams(-2, -2));
        if (m == 0 && bio() && canBio()) link(box, T.r("استخدام البصمة"), v -> finger());
        else if (m != 0) link(box, T.r("إلغاء"), v -> { if (!busy) end(false); });
        panel = box;
        content.setVisibility(View.INVISIBLE);
        root.addView(box, new FrameLayout.LayoutParams(-1, -1));
        say(m == 1 ? T.r("اختر رمزاً من 4 إلى 8 أرقام") : m == 4 ? T.r("اكتب الرمز الحالي") : T.r("اكتب الرمز"));
        if (m == 0 && bio() && canBio()) finger();
    }

    private TextView text(int sp, String c) {
        TextView t = new TextView(act);
        t.setTextSize(sp);
        t.setTextColor(Color.parseColor(c));
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private void link(LinearLayout box, String s, View.OnClickListener l) {
        TextView t = text(16, "#CFAE74");
        t.setText(s);
        t.setPadding(dp(24), dp(14), dp(24), dp(14));
        t.setOnClickListener(l);
        box.addView(t);
    }

    private void say(String s) { title.setText(s); dots.setText(""); pin.setLength(0); }

    private void key(String k) {
        if (busy) return;
        if (k.equals("⌫")) { if (pin.length() > 0) pin.setLength(pin.length() - 1); }
        else if (k.equals("✓")) { submit(); return; }
        else if (pin.length() < 8) pin.append(k);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < pin.length(); i++) b.append('●');
        dots.setText(b);
    }

    private long wait0() {
        long now = SystemClock.elapsedRealtime(), start = p.getLong("start", 0), w = p.getLong("wait", 0);
        if (w == 0) return 0;
        if (now < start) { p.edit().putLong("start", now).commit(); return w; } // أُعيد تشغيل الجهاز: يبدأ الانتظار من جديد
        return Math.max(0, w - (now - start));
    }

    private void submit() {
        if (pin.length() < 4) { say(T.r("الرمز 4 أرقام على الأقل")); return; }
        final String s = pin.toString();
        if (mode == 1) { first = s; mode = 2; say(T.r("اكتب الرمز مرة ثانية للتأكيد")); return; }
        if (mode == 2) {
            if (!s.equals(first)) { mode = 1; first = null; say(T.r("الرمزان مختلفان. اختر رمزاً من جديد")); return; }
            work(() -> {
                byte[] salt = new byte[16];
                new SecureRandom().nextBytes(salt);
                byte[] h = hash(s, salt);
                p.edit().putString("salt", Base64.encodeToString(salt, Base64.NO_WRAP)).putString("hash", Base64.encodeToString(h, Base64.NO_WRAP)).putInt("fails", 0).putLong("wait", 0).commit();
                act.runOnUiThread(() -> { busy = false; end(true); });
            });
            return;
        }
        long w = wait0();
        if (w > 0) { say(T.r("محاولات كثيرة. انتظر ") + (w / 1000 + 1) + T.r(" ثانية")); return; }
        work(() -> {
            boolean ok = MessageDigest.isEqual(hash(s, Base64.decode(p.getString("salt", ""), Base64.NO_WRAP)), Base64.decode(p.getString("hash", ""), Base64.NO_WRAP));
            int n = ok ? 0 : p.getInt("fails", 0) + 1;
            long d = n < 5 ? 0 : Math.min(3600000L, 30000L << Math.min(7, n - 5));
            p.edit().putInt("fails", n).putLong("wait", d).putLong("start", SystemClock.elapsedRealtime()).commit();
            act.runOnUiThread(() -> {
                busy = false;
                if (panel == null) return;
                if (!ok) say(d > 0 ? T.r("رمز خاطئ. انتظر ") + d / 1000 + T.r(" ثانية") : T.r("رمز خاطئ، حاول مرة ثانية"));
                else if (mode == 3) { p.edit().clear().commit(); end(true); }
                else if (mode == 4) { mode = 1; say(T.r("اختر رمزاً جديداً من 4 إلى 8 أرقام")); }
                else end(true);
            });
        });
    }

    private interface Job { void run() throws Exception; }
    private void work(Job j) {
        busy = true;
        title.setText(T.r("لحظة…"));
        new Thread(() -> { try { j.run(); } catch (Exception e) { act.runOnUiThread(() -> { busy = false; if (panel != null) say(T.r("حدث خطأ، حاول مرة ثانية")); }); } }).start();
    }

    private static byte[] hash(String s, byte[] salt) throws Exception {
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1").generateSecret(new PBEKeySpec(s.toCharArray(), salt, ROUNDS, 256)).getEncoded();
    }

    private void finger() {
        if (Build.VERSION.SDK_INT < 30) return;
        new BiometricPrompt.Builder(act).setTitle(T.r("فتح Shadow Office")).setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .setNegativeButton(T.r("استخدام الرمز"), act.getMainExecutor(), (d, w) -> { }).build()
            .authenticate(new CancellationSignal(), act.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { if (locked()) end(true); }
            });
    }

    private void end(boolean ok) {
        if (panel != null) root.removeView(panel);
        panel = null; first = null; pin.setLength(0);
        content.setVisibility(View.VISIBLE);
        Done d = done;
        done = null;
        if (d != null) d.done(ok);
        if (opened != null) opened.run();
    }
    /** يُستدعى بعد فتح القفل */
    Runnable opened;
}
