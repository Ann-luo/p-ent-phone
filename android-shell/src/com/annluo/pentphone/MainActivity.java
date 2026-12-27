package com.annluo.pentphone;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class MainActivity extends Activity {
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private Uri captureUri;
    private File captureFile;
    private static final int FILE_REQ = 1001;
    private static final int CAMERA_REQ = 1002;
    private static final int AUDIO_PERM_REQ = 1004;
    private static final int NOTIF_PERM_REQ = 1005;
    private String pendingTarget;
    // Per-process bridge token, injected only into the main frame
    // (file:///android_asset). Cross-origin iframes (video/map embeds)
    // can see the PentNative object but cannot read the token from the
    // parent frame, so they cannot call export/notify methods.
    private final String bridgeToken = UUID.randomUUID().toString();
    private boolean tokenOk(String t) { return bridgeToken.equals(t); }
    private PermissionRequest pendingAudioRequest;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        // Local pages must not read other local files or reach across origins.
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setSafeBrowsingEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);

        webView.addJavascriptInterface(new NativeBridge(), "PentNative");

        if (getIntent() != null) pendingTarget = getIntent().getStringExtra("pent_target");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (url != null && url.startsWith("file:///android_asset/")) {
                    view.evaluateJavascript(
                            "window.__pentBridgeToken='" + bridgeToken + "'", null);
                }
                openPendingTarget();
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
                if (request.isForMainFrame()) {
                    // Main frame only ever shows the bundled app.
                    if (url.startsWith("file:///android_asset/")) return false;
                    if (("http".equals(scheme) || "https".equals(scheme))
                            && request.hasGesture()) {
                        try {
                            startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        } catch (Exception ignored) {}
                    }
                    return true; // block data:/javascript:/intent:/file: escapes etc.
                }
                // Subframes: web embeds (video/map players) only.
                if ("https".equals(scheme) || "http".equals(scheme)
                        || "about".equals(scheme) || "blob".equals(scheme)
                        || "data".equals(scheme)) {
                    return false;
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                // <input capture> is the camera entry: go straight to the
                // system camera. Plain file inputs (album import etc.)
                // keep using the system picker. The two entries stay apart.
                if (params.isCaptureEnabled()) {
                    // No CAMERA permission declared: ACTION_IMAGE_CAPTURE
                    // delegates to the system camera app, which holds its
                    // own permission. (No in-page video capture exists.)
                    return launchCamera();
                }
                try {
                    startActivityForResult(params.createIntent(), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    // Only the bundled app frame may use the mic. Embedded
                    // web content (iframes) is always denied, as is video
                    // capture (the app has no in-page camera).
                    Uri origin = request.getOrigin();
                    String o = origin == null ? "" : origin.toString();
                    if (!o.startsWith("file:///android_asset")) {
                        request.deny();
                        return;
                    }
                    boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                            == PackageManager.PERMISSION_GRANTED;
                    List<String> grant = new ArrayList<>();
                    boolean wantAudio = false;
                    for (String r : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                            wantAudio = true;
                            if (mic) grant.add(r);
                        }
                    }
                    if (wantAudio && !mic) {
                        // Voice input tapped: ask once at runtime, then
                        // answer the pending WebView request either way.
                        pendingAudioRequest = request;
                        requestPermissions(
                                new String[]{Manifest.permission.RECORD_AUDIO},
                                AUDIO_PERM_REQ);
                        return;
                    }
                    if (grant.isEmpty()) request.deny();
                    else request.grant(grant.toArray(new String[0]));
                });
            }
        });

        // Predictive back gesture (Android 13+): route it through the
        // same handler as the back key so behaviour stays identical.
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    this::handleBack);
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    /** System camera writing into app-private cache, NOT the gallery.
     *  The web layer copies the shot into the in-app album. */
    private boolean launchCamera() {
        try {
            captureFile = new File(CameraFileProvider.cameraDir(this),
                    "capture_" + System.currentTimeMillis() + ".jpg");
            captureUri = CameraFileProvider.uriForFile(this, captureFile);
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, captureUri);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(intent, CAMERA_REQ);
            return true;
        } catch (Exception e) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(null);
                fileCallback = null;
            }
            return false;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == AUDIO_PERM_REQ && pendingAudioRequest != null) {
            PermissionRequest req = pendingAudioRequest;
            pendingAudioRequest = null;
            if (grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                Toast.makeText(this, "没有录音权限，语音输入不可用", Toast.LENGTH_SHORT).show();
                req.deny();
            }
            return;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CAMERA_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && captureUri != null
                    && captureFile != null && captureFile.length() > 0) {
                result = new Uri[]{captureUri};
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            return;
        }
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    result = new Uri[n];
                    for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    /**
     * JS bridge for user-initiated export only. Nothing is written to the
     * system gallery / Downloads unless the user taps download/export.
     */
    /** Strip path separators / traversal / control chars, cap length,
     *  force a whitelisted extension. */
    private static String sanitizeName(String fileName, String fallbackBase,
                                       String[] allowedExt, String defaultExt) {
        String name = fileName == null ? "" : fileName;
        name = name.replaceAll("[\\\\/:*?\"<>|\u0000-\u001f\u007f]", "_");
        name = name.replaceAll("^\\.+", "").replaceAll("\\.+$", "").trim();
        if (name.isEmpty() || name.replace(".", "").isEmpty()) name = fallbackBase;
        String ext = defaultExt;
        int dot = name.lastIndexOf('.');
        if (dot > 0) {
            String e = name.substring(dot + 1).toLowerCase();
            for (String a : allowedExt) if (a.equals(e)) ext = e;
            name = name.substring(0, dot);
        }
        name = name.replaceAll("^\\.+", "").trim();
        if (name.isEmpty()) name = fallbackBase;
        if (name.length() > 80) name = name.substring(0, 80);
        return name + "." + ext;
    }

    public class NativeBridge {
        @JavascriptInterface
        public boolean saveImageToGallery(String token, String fileName, String base64Jpeg) {
            if (!tokenOk(token)) return false;
            try {
                if (base64Jpeg == null || base64Jpeg.length() > 40_000_000) return false;
                byte[] bytes = Base64.decode(base64Jpeg, Base64.DEFAULT);
                String name = sanitizeName(fileName,
                        "pent_" + System.currentTimeMillis(),
                        new String[]{"jpg", "jpeg", "png"}, "jpg");
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH,
                            Environment.DIRECTORY_PICTURES + "/p-ent-phone");
                    Uri uri = getContentResolver().insert(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return false;
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return false;
                        out.write(bytes);
                    }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                    if (dir == null) return false;
                    try (FileOutputStream out =
                                 new FileOutputStream(new File(dir, name))) {
                        out.write(bytes);
                    }
                }
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "已保存到系统相册 Pictures/p-ent-phone", Toast.LENGTH_SHORT).show());
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Save a text export (backup / memory / album html) to Downloads. */
        @JavascriptInterface
        public boolean saveTextFile(String token, String fileName, String mimeType, String content) {
            if (!tokenOk(token)) return false;
            try {
                if (content == null || content.length() > 64_000_000) return false;
                String name = sanitizeName(fileName,
                        "pent_export_" + System.currentTimeMillis(),
                        new String[]{"txt", "json", "html", "md", "csv", "js", "css"}, "txt");
                String mime = "text/plain";
                if (mimeType != null) {
                    String m = mimeType.split(";")[0].trim().toLowerCase();
                    if (m.equals("text/plain") || m.equals("application/json")
                            || m.equals("text/html") || m.equals("text/markdown")
                            || m.equals("text/csv") || m.equals("image/jpeg")) mime = m;
                }
                byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    values.put(MediaStore.Downloads.MIME_TYPE, mime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH,
                            Environment.DIRECTORY_DOWNLOADS + "/p-ent-phone");
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return false;
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) return false;
                        out.write(bytes);
                    }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) return false;
                    try (FileOutputStream out =
                                 new FileOutputStream(new File(dir, name))) {
                        out.write(bytes);
                    }
                }
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "已保存到 Download/p-ent-phone/" + name, Toast.LENGTH_SHORT).show());
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** System notification (lock-screen visible). Tap opens target app. */
        @JavascriptInterface
        public boolean notify(String token, String title, String text, String target) {
            if (!tokenOk(token)) return false;
            try {
                NotificationManager nm = (NotificationManager)
                        getSystemService(NOTIFICATION_SERVICE);
                if (nm == null) return false;
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                                != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
                if (Build.VERSION.SDK_INT >= 26) {
                    // New channel id: lockscreen visibility of an existing
                    // channel cannot be changed after creation.
                    nm.deleteNotificationChannel("pent_alerts");
                    NotificationChannel ch = new NotificationChannel(
                            "pent_alerts_v2", "小手机提醒",
                            NotificationManager.IMPORTANCE_HIGH);
                    ch.setDescription("主动消息、闹钟与后台活动");
                    ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
                    nm.createNotificationChannel(ch);
                }
                Intent intent = new Intent(MainActivity.this, MainActivity.class);
                intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                if (target != null && !target.isEmpty()) {
                    intent.putExtra("pent_target", target);
                }
                PendingIntent pi = PendingIntent.getActivity(
                        MainActivity.this,
                        (int) (System.currentTimeMillis() & 0xffff),
                        intent,
                        PendingIntent.FLAG_UPDATE_CURRENT
                                | PendingIntent.FLAG_IMMUTABLE);
                Notification.Builder b = Build.VERSION.SDK_INT >= 26
                        ? new Notification.Builder(MainActivity.this, "pent_alerts_v2")
                        : new Notification.Builder(MainActivity.this);
                String safeTitle = title == null ? "p-ent-phone"
                        : title.substring(0, Math.min(80, title.length()));
                String safeText = text == null ? ""
                        : text.substring(0, Math.min(500, text.length()));
                b.setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(safeTitle)
                        .setContentText(safeText)
                        .setStyle(new Notification.BigTextStyle().bigText(safeText))
                        .setContentIntent(pi)
                        .setAutoCancel(true)
                        // Lock screen shows only a generic public version;
                        // full text appears after unlocking the phone.
                        .setVisibility(Notification.VISIBILITY_PRIVATE)
                        .setPublicVersion(new Notification.Builder(MainActivity.this)
                                .setSmallIcon(android.R.drawable.ic_dialog_info)
                                .setContentTitle("p-ent-phone")
                                .setContentText("有新提醒，解锁查看")
                                .build());
                nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), b.build());
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean hasNotificationPermission(String token) {
            if (!tokenOk(token)) return false;
            if (Build.VERSION.SDK_INT < 33) return true;
            return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void requestNotificationPermission(String token) {
            if (!tokenOk(token)) return;
            if (Build.VERSION.SDK_INT >= 33) {
                runOnUiThread(() -> requestPermissions(
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        NOTIF_PERM_REQ));
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        pendingTarget = intent != null ? intent.getStringExtra("pent_target") : null;
        openPendingTarget();
    }

    /** Notification tap: open the target mini-app (chat / cottage / clock…). */
    private void openPendingTarget() {
        if (pendingTarget == null || pendingTarget.isEmpty() || webView == null) return;
        final String t = pendingTarget.replaceAll("[^A-Za-z0-9_]", "");
        pendingTarget = null;
        if (t.isEmpty()) return;
        // Whole-app lock first: pwlOpenTarget queues the target until
        // the user unlocks, then opens it. Fall back to direct open.
        webView.postDelayed(() -> webView.evaluateJavascript(
                "(function(){if(typeof pwlOpenTarget==='function'){pwlOpenTarget('" + t + "');return}" +
                "try{if(typeof plsUnlock==='function')plsUnlock()}catch(e){}" +
                "setTimeout(function(){try{popenApp('" + t + "')}catch(e){}},450)})()",
                null), 300);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    /** Back key and back gesture share one path: the web router
     *  (pHandleBack) steps popup -> subpage -> app -> desktop -> lock,
     *  and only at the lock layer may the activity finish. */
    private void handleBack() {
        webView.evaluateJavascript("(window.pHandleBack&&pHandleBack())?'1':'0'", value -> {
            if (!"\"1\"".equals(value)) {
                if (webView.canGoBack()) webView.goBack();
                else finish();
            }
        });
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }
}
