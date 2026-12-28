package com.sakr.gchat;

import android.app.Activity;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.PowerManager;
import android.view.WindowManager;

/**
 * Where a call is heard: the earpiece (or a headset) like a phone call, or the loudspeaker.
 * A web page cannot choose this. Used on the main thread only.
 */
final class CallAudio {
    private final Activity activity;
    private final AudioManager audio;
    private final PowerManager.WakeLock nearEar; // screen off while the phone is at the ear
    private boolean active;

    CallAudio(Activity activity) {
        this.activity = activity;
        audio = activity.getSystemService(AudioManager.class);
        PowerManager power = activity.getSystemService(PowerManager.class);
        nearEar = power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)
                ? power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "gchat:call") : null;
    }

    void call(boolean on) {
        if (!on && !active) return; // never touch the phone's audio outside a call
        active = on;
        if (on) {
            audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
            activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            route(false);
        } else {
            route(false);
            audio.setMode(AudioManager.MODE_NORMAL);
            activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        proximity(on);
    }

    void speaker(boolean on) {
        if (!active) return;
        route(on);
        proximity(!on);
    }

    @SuppressWarnings("deprecation")
    private void route(boolean speaker) {
        if (Build.VERSION.SDK_INT >= 31) {
            if (!speaker) {
                audio.clearCommunicationDevice(); // back to the headset or the earpiece
                return;
            }
            for (AudioDeviceInfo d : audio.getAvailableCommunicationDevices()) {
                if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                    audio.setCommunicationDevice(d);
                    return;
                }
            }
        } else {
            audio.setSpeakerphoneOn(speaker);
        }
    }

    private void proximity(boolean on) {
        if (nearEar == null) return;
        if (on && !nearEar.isHeld()) nearEar.acquire(2 * 60 * 60 * 1000L); // never longer than two hours
        else if (!on && nearEar.isHeld()) nearEar.release();
    }
}
