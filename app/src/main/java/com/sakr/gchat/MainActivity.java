package com.sakr.gchat;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

/** Gchat in one full-screen WebView, plus what a browser normally does for the site. */
public class MainActivity extends Activity {
    static final String EXTRA_CHAT = "chat";
    static final String EXTRA_FROM = "from";
    static final String EXTRA_CALL = "call";
    /** True while the user is looking at the app. */
    static volatile boolean onScreen;

    private static final int REQ_FILES = 1;
    private static final int REQ_SAVE_AS = 2;
    private static final int REQ_MEDIA = 3;
    private static final int REQ_NOTIFY = 4;

    CallAudio callAudio;

    private FrameLayout root;
    private WebView web;
    private View errorView;
    private boolean loadFailed;
    private String bridgeJs;

    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;

    private ValueCallback<Uri[]> filesCallback;
    private PermissionRequest mediaRequest;
    private byte[] pendingSave;
    /** A call the user chose to answer, waiting for the page to take it. */
    private final AtomicReference<String> answeredCall = new AtomicReference<>();

    private String home() {
        return getString(R.string.app_url);
    }

    // ---- set-up ----------------------------------------------------------------------------------

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        bridgeJs = readAsset("bridge.js");
        callAudio = new CallAudio(this);

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.brand));
        setContentView(root);
        keepClearOfSystemBars();

        createWebView();
        errorView = createErrorView();
        root.addView(errorView, fill());

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        if (state == null) keepAnsweredCall(getIntent());
        web.loadUrl(home() + chatQuery(getIntent()));
    }

    /** Opened from a notification: the page reads ?chat=…&from=… and opens that chat. */
    private static String chatQuery(Intent i) {
        String chat = i.getStringExtra(EXTRA_CHAT);
        String from = i.getStringExtra(EXTRA_FROM);
        if (chat == null || chat.isEmpty() || from == null || from.isEmpty()) return "";
        return "?chat=" + Uri.encode(chat) + "&from=" + Uri.encode(from);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (keepAnsweredCall(intent)) {
            web.evaluateJavascript("window.GchatAnswerCall&&GchatAnswerCall()", null);
            return;
        }
        if (chatQuery(intent).isEmpty()) return;
        // Same message the service worker sends in a browser; the page checks it before opening the chat.
        web.evaluateJavascript("window.GchatOpen&&GchatOpen(" + JSONObject.quote(intent.getStringExtra(EXTRA_CHAT)) + ","
                + JSONObject.quote(intent.getStringExtra(EXTRA_FROM)) + ")", null);
    }

    /** Only our ringing screen knows a call's random id, so another app cannot use this to answer one. */
    private boolean keepAnsweredCall(Intent i) {
        String id = i.getStringExtra(EXTRA_CALL);
        // Reopening from the recent apps list replays the old intent: that is not a new answer.
        if (!CallAlert.isCallId(id) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        answeredCall.set(id);
        return true;
    }

    /** Called by the page, once per answer. */
    String takeAnsweredCall() {
        String id = answeredCall.getAndSet(null);
        return id == null ? "" : id;
    }

    @Override
    protected void onStart() {
        super.onStart();
        onScreen = true;
        clearNotifications();
    }

    @Override
    protected void onStop() {
        onScreen = false;
        super.onStop();
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.brand));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new WebBridge(this), "GchatAndroid"); // only our own site is ever loaded here
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            Uri home = Uri.parse(home());
            WebViewCompat.addDocumentStartJavaScript(web, bridgeJs,
                    Collections.singleton(home.getScheme() + "://" + home.getHost()));
        } // otherwise it runs when the page has finished loading (PageClient)
        web.setWebViewClient(new PageClient());
        web.setWebChromeClient(new ChromeClient());
        web.setDownloadListener((url, userAgent, disposition, mime, length) -> {
            if (url.startsWith("https://")) openOutside(Uri.parse(url));
        });
        root.addView(web, 0, fill());
    }

    private void keepClearOfSystemBars() {
        if (Build.VERSION.SDK_INT < 30) return; // older versions do this by themselves
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            Insets i = fullscreenView != null ? Insets.NONE : in.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    private View createErrorView() {
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(pad, pad, pad, pad);
        box.setBackgroundColor(getColor(R.color.brand));
        box.setClickable(true);
        TextView title = new TextView(this);
        title.setText(R.string.offline_title);
        title.setTextColor(Color.WHITE);
        title.setTextSize(20);
        title.setGravity(Gravity.CENTER);
        TextView text = new TextView(this);
        text.setText(R.string.offline_text);
        text.setTextColor(Color.LTGRAY);
        text.setTextSize(16);
        text.setGravity(Gravity.CENTER);
        text.setPadding(0, pad / 2, 0, pad);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(v -> web.loadUrl(home()));
        box.addView(title);
        box.addView(text);
        box.addView(retry, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        box.setVisibility(View.GONE);
        return box;
    }

    private static FrameLayout.LayoutParams fill() {
        return new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onDestroy() {
        if (filesCallback != null) filesCallback.onReceiveValue(null);
        filesCallback = null;
        callAudio.call(false);
        root.removeAllViews();
        web.destroy();
        super.onDestroy();
    }

    // ---- back button -----------------------------------------------------------------------------

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { // Android 12 and older; newer versions call goBack() directly
        goBack();
    }

    private void goBack() {
        if (fullscreenView != null) exitFullscreen();
        else if (errorView.getVisibility() != View.VISIBLE && web.canGoBack()) web.goBack();
        else moveTaskToBack(true); // like the Home button: coming back does not reload the page
    }

    // ---- links -----------------------------------------------------------------------------------

    /** True for pages of Gchat itself; everything else opens outside the app. */
    protected boolean isOwnPage(String url) {
        Uri u = Uri.parse(url);
        Uri home = Uri.parse(home());
        return "https".equals(u.getScheme()) && home.getHost().equals(u.getHost())
                && u.getPath() != null && u.getPath().startsWith(home.getPath());
    }

    void openOutside(Uri uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme();
        switch (scheme) {
            case "https":
            case "http":
            case "mailto":
            case "sms":
            case "whatsapp":
                launch(new Intent(Intent.ACTION_VIEW, uri));
                break;
            case "tel":
                launch(new Intent(Intent.ACTION_DIAL, uri));
                break;
            default:
                break;
        }
    }

    private void launch(Intent intent) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            toast(R.string.no_app);
        }
    }

    private final class PageClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame() || isOwnPage(request.getUrl().toString())) return false;
            openOutside(request.getUrl());
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            loadFailed = false;
            callAudio.call(false); // a reload ends the page's call without telling us
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            errorView.setVisibility(loadFailed ? View.VISIBLE : View.GONE);
            if (!loadFailed && isOwnPage(url)) view.evaluateJavascript(bridgeJs, null);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            loadFailed = true;
            errorView.setVisibility(View.VISIBLE);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view == web) recreate(); // Android closed the page to free memory: open it again
            return true;
        }
    }

    // ---- new windows, microphone, files, full screen ---------------------------------------------

    private final class ChromeClient extends WebChromeClient {
        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, Message result) {
            // A throw-away view that only tells us which address was asked for.
            WebView probe = new WebView(MainActivity.this);
            probe.setWebViewClient(new WebViewClient() {
                private boolean done;

                private void route(String url) {
                    if (done || url == null || url.startsWith("about:")) return;
                    done = true;
                    openOutside(Uri.parse(url));
                    root.post(() -> { // not probe.post(): a view that is not on screen never runs it
                        probe.stopLoading();
                        probe.destroy();
                    });
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                    route(request.getUrl().toString());
                    return true;
                }

                @Override
                public void onPageStarted(WebView v, String url, Bitmap favicon) {
                    route(url);
                }
            });
            ((WebView.WebViewTransport) result.obj).setWebView(probe);
            result.sendToTarget();
            return true;
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            List<String> missing = new ArrayList<>();
            for (String p : androidPermissions(request)) {
                if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
            }
            if (androidPermissions(request).isEmpty()
                    || !Uri.parse(home()).getHost().equals(request.getOrigin().getHost())) {
                request.deny();
            } else if (missing.isEmpty()) {
                answer(request);
            } else {
                if (mediaRequest != null) mediaRequest.deny();
                mediaRequest = request;
                requestPermissions(missing.toArray(new String[0]), REQ_MEDIA);
            }
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (request == mediaRequest) mediaRequest = null;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (filesCallback != null) filesCallback.onReceiveValue(null);
            filesCallback = callback;
            try {
                startActivityForResult(fileChooser(params), REQ_FILES);
            } catch (ActivityNotFoundException e) {
                filesCallback = null;
                toast(R.string.no_app);
                return false;
            }
            return true;
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullscreenView != null) {
                callback.onCustomViewHidden();
                return;
            }
            fullscreenView = view;
            fullscreenCallback = callback;
            view.setBackgroundColor(Color.BLACK);
            root.addView(view, fill());
            showSystemBars(false);
        }

        @Override
        public void onHideCustomView() {
            exitFullscreen();
        }
    }

    private void exitFullscreen() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        WebChromeClient.CustomViewCallback cb = fullscreenCallback;
        fullscreenCallback = null;
        showSystemBars(true);
        if (cb != null) cb.onCustomViewHidden();
    }

    @SuppressWarnings("deprecation")
    private void showSystemBars(boolean show) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if (show) c.show(WindowInsets.Type.systemBars());
                else c.hide(WindowInsets.Type.systemBars());
            }
            root.requestApplyInsets();
        } else {
            getWindow().getDecorView().setSystemUiVisibility(show ? View.SYSTEM_UI_FLAG_VISIBLE
                    : View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == REQ_NOTIFY) tellPage("permission", notificationPermission());
        if (code != REQ_MEDIA || mediaRequest == null) return;
        answer(mediaRequest);
        mediaRequest = null;
    }

    private static List<String> androidPermissions(PermissionRequest request) {
        List<String> list = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) list.add(Manifest.permission.RECORD_AUDIO);
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) list.add(Manifest.permission.CAMERA);
        }
        return list;
    }

    /** Gives the page the camera / microphone only when the user allowed all it asked for. */
    private void answer(PermissionRequest request) {
        List<String> give = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) || PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) give.add(r);
        }
        for (String p : androidPermissions(request)) {
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                request.deny();
                toast(R.string.media_denied);
                return;
            }
        }
        request.grant(give.toArray(new String[0]));
    }

    // ---- notifications ---------------------------------------------------------------------------

    String notificationPermission() {
        if (getSystemService(NotificationManager.class).areNotificationsEnabled()) return "granted";
        boolean asked = getPreferences(MODE_PRIVATE).getBoolean("askedNotify", false);
        boolean canAsk = Build.VERSION.SDK_INT >= 33
                && (!asked || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS));
        return canAsk ? "default" : "denied";
    }

    void requestNotifications() {
        if (Build.VERSION.SDK_INT < 33 || !"default".equals(notificationPermission())) {
            tellPage("permission", notificationPermission());
            return;
        }
        getPreferences(MODE_PRIVATE).edit().putBoolean("askedNotify", true).apply();
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
    }

    /** Answers a waiting call in bridge.js. */
    void tellPage(String what, String value) {
        runOnUiThread(() -> {
            if (isDestroyed()) return;
            web.evaluateJavascript("window.__gchatAnswer&&window.__gchatAnswer("
                    + JSONObject.quote(what) + "," + JSONObject.quote(value) + ")", null);
        });
    }

    void clearNotifications() {
        getSystemService(NotificationManager.class).cancelAll();
    }

    // ---- choosing files --------------------------------------------------------------------------

    private Intent fileChooser(WebChromeClient.FileChooserParams params) {
        Set<String> types = new LinkedHashSet<>();
        for (String accept : params.getAcceptTypes()) {
            for (String part : accept.split(",")) {
                String p = part.trim().toLowerCase();
                if (p.startsWith(".")) p = MimeTypeMap.getSingleton().getMimeTypeFromExtension(p.substring(1));
                if (p != null && p.contains("/")) types.add(p);
            }
        }
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType(types.size() == 1 ? types.iterator().next() : "*/*");
        if (types.size() > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);

        return Intent.createChooser(pick, getString(R.string.choose_file));
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_FILES) {
            if (filesCallback != null) filesCallback.onReceiveValue(result == RESULT_OK ? pickedFiles(data) : null);
            filesCallback = null;
        } else if (code == REQ_SAVE_AS) {
            byte[] bytes = pendingSave;
            pendingSave = null;
            if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                out.write(bytes);
            } catch (IOException | RuntimeException e) {
                toast(R.string.save_failed);
            }
        }
    }

    private Uri[] pickedFiles(Intent data) {
        List<Uri> uris = new ArrayList<>();
        if (data != null && data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                Uri u = data.getClipData().getItemAt(i).getUri();
                if (u != null) uris.add(u);
            }
        } else if (data != null && data.getData() != null) {
            uris.add(data.getData());
        }
        return uris.isEmpty() ? null : uris.toArray(new Uri[0]);
    }

    // ---- saving files ----------------------------------------------------------------------------

    /** Called on the bridge's background thread. */
    void saveFile(String name, String mime, String base64) {
        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            toast(R.string.save_failed);
            return;
        }
        String file = safeName(name);
        String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime.split(";")[0];
        if (Build.VERSION.SDK_INT >= 29) saveToDownloads(file, type, bytes);
        else runOnUiThread(() -> askWhereToSave(file, type, bytes));
    }

    @android.annotation.TargetApi(29)
    private void saveToDownloads(String name, String mime, byte[] bytes) {
        ContentResolver cr = getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = null;
        try {
            uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new IOException("no uri");
            try (OutputStream out = cr.openOutputStream(uri)) {
                if (out == null) throw new IOException("no stream");
                out.write(bytes);
            }
            v.clear();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, v, null, null);
            runOnUiThread(() -> Toast.makeText(this, getString(R.string.saved, name), Toast.LENGTH_LONG).show());
        } catch (IOException | RuntimeException e) {
            if (uri != null) cr.delete(uri, null, null);
            toast(R.string.save_failed);
        }
    }

    private void askWhereToSave(String name, String mime, byte[] bytes) {
        pendingSave = bytes;
        try {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
                    .putExtra(Intent.EXTRA_TITLE, name), REQ_SAVE_AS);
        } catch (ActivityNotFoundException e) {
            pendingSave = null;
            toast(R.string.save_failed);
        }
    }

    private static String safeName(String name) {
        String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        while (n.startsWith(".")) n = n.substring(1);
        return n.isEmpty() ? "file" : n;
    }

    // ---- small helpers ---------------------------------------------------------------------------

    void toast(int text) {
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show());
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
