package com.sakr.gchat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;

/** The ringing notification of an incoming call. It knows only the call's random id: the page shows who is calling. */
final class CallAlert {
    private static final String CHANNEL = "calls";
    private static final int ID = 2;
    /** Same as RING_MS in the page: after this the caller has given up. */
    static final long RING_MS = 45_000;

    static boolean isCallId(String id) {
        return id != null && id.matches("[A-Za-z0-9_-]{1,64}");
    }

    static void ring(Context c, String callId) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, c.getString(R.string.call_channel),
                NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[]{0, 800, 800});
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); // it says nothing private
        nm.createNotificationChannel(ch);

        PendingIntent screen = incoming(c, callId, IncomingCallActivity.ACTION_SHOW);
        // «رد» opens the app itself; Android asks to unlock the phone first if it is locked.
        PendingIntent answer = PendingIntent.getActivity(c, callId.hashCode(), answerIntent(c, callId),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification n = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_gchat)
                .setColor(c.getColor(R.color.accent))
                .setContentTitle(c.getString(R.string.call_title))
                .setContentText(c.getString(R.string.call_text))
                .setCategory(Notification.CATEGORY_CALL)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setTimeoutAfter(RING_MS)
                .setContentIntent(screen)
                .setFullScreenIntent(screen, true)
                .addAction(action(c, R.string.call_answer, answer))
                .addAction(action(c, R.string.call_ignore, incoming(c, callId, IncomingCallActivity.ACTION_IGNORE)))
                .build();
        n.flags |= Notification.FLAG_INSISTENT; // keep ringing until answered, ignored or timed out
        nm.notify(callId, ID, n);
    }

    static void cancel(Context c, String callId) {
        c.getSystemService(NotificationManager.class).cancel(callId, ID);
    }

    static Intent answerIntent(Context c, String callId) {
        return new Intent(c, MainActivity.class)
                .putExtra(MainActivity.EXTRA_CALL, callId)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private static PendingIntent incoming(Context c, String callId, String act) {
        Intent i = new Intent(c, IncomingCallActivity.class)
                .setAction(act)
                .putExtra(MainActivity.EXTRA_CALL, callId)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, callId.hashCode(), i,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Action action(Context c, int title, PendingIntent p) {
        return new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat_gchat),
                c.getString(title), p).build();
    }
}
