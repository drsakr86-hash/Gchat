package com.sakr.gchat;

import android.webkit.JavascriptInterface;

import com.google.firebase.messaging.FirebaseMessaging;

/** What bridge.js can call. These run on a background thread. */
final class WebBridge {
    private final MainActivity activity;

    WebBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public void saveFile(String name, String mime, String base64) {
        activity.saveFile(name, mime, base64);
    }

    @JavascriptInterface
    public void saveFailed() {
        activity.toast(R.string.save_failed);
    }

    /** "granted", "denied" or "default", as in a browser. */
    @JavascriptInterface
    public String notificationPermission() {
        return activity.notificationPermission();
    }

    @JavascriptInterface
    public void requestNotifications() {
        activity.runOnUiThread(activity::requestNotifications);
    }

    @JavascriptInterface
    public void getToken() {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (task.isSuccessful() && task.getResult() != null) {
                activity.tellPage("token", "ok " + task.getResult());
            } else {
                Exception e = task.getException();
                activity.tellPage("token", e == null || e.getMessage() == null ? "no-token" : e.getMessage());
            }
        });
    }

    /** The call answered on the ringing screen, or "" if there is none. */
    @JavascriptInterface
    public String takeCall() {
        return activity.takeAnsweredCall();
    }

    @JavascriptInterface
    public void callAudio(boolean on) {
        activity.runOnUiThread(() -> activity.callAudio.call(on));
    }

    @JavascriptInterface
    public void speaker(boolean on) {
        activity.runOnUiThread(() -> activity.callAudio.speaker(on));
    }

    @JavascriptInterface
    public void deleteToken() {
        FirebaseMessaging.getInstance().deleteToken();
        activity.clearNotifications();
    }
}
