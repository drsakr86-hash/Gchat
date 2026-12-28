package com.sakr.gchat;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Notification;
import android.app.PendingIntent;
import android.content.Intent;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/** Messages from Gchat's Cloud Function (data only). Runs even when the app is closed. */
public class PushService extends FirebaseMessagingService {
    private static final String CHANNEL = "messages";

    @Override
    public void onMessageReceived(RemoteMessage message) {
        if (MainActivity.onScreen) return; // the page shows its own alert
        Map<String, String> d = message.getData();
        String type = d.get("type");
        if ("call".equals(type) || "call-end".equals(type)) {
            call(type, d.get("callId"));
            return;
        }
        String chat = text(d.get("chatId"), "");
        String title = text(d.get("title"), getString(R.string.app_name));
        String body = text(d.get("body"), getString(R.string.push_default));

        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, getString(R.string.push_channel),
                NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        nm.createNotificationChannel(ch);

        Intent open = new Intent(this, MainActivity.class)
                .putExtra(MainActivity.EXTRA_CHAT, chat)
                .putExtra(MainActivity.EXTRA_FROM, text(d.get("senderId"), ""))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        nm.notify(chat, 1, new Notification.Builder(this, CHANNEL) // one notification per chat
                .setSmallIcon(R.drawable.ic_stat_gchat)
                .setColor(getColor(R.color.accent))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setContentIntent(PendingIntent.getActivity(this, chat.hashCode(), open,
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
                .setAutoCancel(true)
                .build());
    }

    private void call(String type, String id) {
        if (!CallAlert.isCallId(id)) return;
        if ("call".equals(type)) {
            CallAlert.ring(this, id);
        } else {
            CallAlert.cancel(this, id);
            IncomingCallActivity.end(id);
        }
    }

    // A changed token needs nothing here: the page registers the current one every time the app opens.

    private static String text(String s, String fallback) {
        return s == null || s.isEmpty() ? fallback : s;
    }
}
