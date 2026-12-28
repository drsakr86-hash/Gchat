package com.sakr.gchat;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The screen over the lock screen while a call rings. It shows no chats and no names. */
public class IncomingCallActivity extends Activity {
    static final String ACTION_SHOW = "com.sakr.gchat.CALL";
    static final String ACTION_IGNORE = "com.sakr.gchat.IGNORE_CALL";

    private static IncomingCallActivity current; // used on the main thread only

    private final Handler timer = new Handler(Looper.getMainLooper());
    private String callId;

    /** The caller hung up, or the call was taken elsewhere. */
    static void end(String callId) {
        new Handler(Looper.getMainLooper()).post(() -> {
            if (current != null && callId.equals(current.callId)) current.finishAndRemoveTask();
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        handle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handle(intent);
    }

    private void handle(Intent intent) {
        String id = intent.getStringExtra(MainActivity.EXTRA_CALL);
        if (!CallAlert.isCallId(id)) {
            finishAndRemoveTask();
            return;
        }
        callId = id;
        current = this;
        if (ACTION_IGNORE.equals(intent.getAction())) {
            ignore();
            return;
        }
        setContentView(createView());
        timer.removeCallbacksAndMessages(null);
        timer.postDelayed(this::finishAndRemoveTask, CallAlert.RING_MS);
    }

    @Override
    protected void onDestroy() {
        timer.removeCallbacksAndMessages(null);
        if (current == this) current = null;
        super.onDestroy();
    }

    private void answer() {
        KeyguardManager keyguard = getSystemService(KeyguardManager.class);
        if (!keyguard.isKeyguardLocked()) {
            open();
            return;
        }
        // The chats stay behind the lock: the app opens only after the phone is unlocked.
        keyguard.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
            @Override
            public void onDismissSucceeded() {
                open();
            }
        });
    }

    private void open() {
        CallAlert.cancel(this, callId);
        startActivity(CallAlert.answerIntent(this, callId));
        finishAndRemoveTask();
    }

    /** Only stops ringing here: the caller keeps ringing until they give up. */
    private void ignore() {
        CallAlert.cancel(this, callId);
        finishAndRemoveTask();
    }

    private LinearLayout createView() {
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(pad, pad, pad, pad);
        box.setBackgroundColor(getColor(R.color.brand));
        TextView title = new TextView(this);
        title.setText(R.string.call_title);
        title.setTextColor(Color.WHITE);
        title.setTextSize(28);
        title.setGravity(Gravity.CENTER);
        TextView app = new TextView(this);
        app.setText(R.string.app_name);
        app.setTextColor(Color.LTGRAY);
        app.setTextSize(16);
        app.setGravity(Gravity.CENTER);
        app.setPadding(0, pad / 2, 0, pad * 3);
        box.addView(title);
        box.addView(app);
        box.addView(button(R.string.call_answer, 0xFF2F855A, this::answer), buttonSize(pad));
        box.addView(button(R.string.call_ignore, 0xFF4A5568, this::ignore), buttonSize(pad));
        return box;
    }

    private Button button(int text, int color, Runnable onClick) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(20);
        b.setTextColor(Color.WHITE);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(color));
        b.setOnClickListener(v -> onClick.run());
        return b;
    }

    private static LinearLayout.LayoutParams buttonSize(int pad) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, pad * 3);
        p.topMargin = pad / 2;
        return p;
    }
}
