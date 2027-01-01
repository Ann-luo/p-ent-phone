package com.annluo.pentphone;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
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
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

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
    private volatile boolean updateCancel = false;
    private volatile boolean updateDownloading = false;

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
                    // Internal trigger (file picker), not user backgrounding:
                    // tell the web layer not to lock on the way out/back.
                    view.evaluateJavascript(
                            "window.pentLockGuard&&pentLockGuard.begin('file')", null);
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
            if (webView != null) webView.evaluateJavascript(
                    "window.pentLockGuard&&pentLockGuard.begin('camera')", null);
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
                Toast.makeText(this, uiText("没有录音权限，语音输入不可用", "Microphone permission denied. Voice input is unavailable."), Toast.LENGTH_SHORT).show();
                req.deny();
            }
            return;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if ((requestCode == FILE_REQ || requestCode == CAMERA_REQ) && webView != null) {
            webView.evaluateJavascript(
                    "window.pentLockGuard&&pentLockGuard.returned()", null);
        }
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

    private boolean isEnglishUi() {
        String chosen = getSharedPreferences("pent_ui_locale", MODE_PRIVATE).getString("language", "");
        if ("en".equals(chosen)) return true;
        if ("zh-CN".equals(chosen)) return false;
        return !java.util.Locale.getDefault().getLanguage().equals("zh");
    }
    private String uiText(String zh, String en) { return isEnglishUi() ? en : zh; }
    public class NativeBridge {
        @JavascriptInterface
        public boolean setUiLanguage(String token, String language) {
            if (!tokenOk(token) || (!"en".equals(language) && !"zh-CN".equals(language))) return false;
            getSharedPreferences("pent_ui_locale", MODE_PRIVATE).edit().putString("language", language).apply();
            return true;
        }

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
                        uiText("已保存到系统相册 Pictures/p-ent-phone", "Saved to Pictures/p-ent-phone"), Toast.LENGTH_SHORT).show());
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
                        uiText("已保存到 Download/p-ent-phone/", "Saved to Download/p-ent-phone/") + name, Toast.LENGTH_SHORT).show());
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
                            "pent_alerts_v2", uiText("小手机提醒", "Phone reminders"),
                            NotificationManager.IMPORTANCE_HIGH);
                    ch.setDescription(uiText("主动消息、闹钟与后台活动", "Proactive messages, alarms and background activity"));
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
                                .setContentText(uiText("有新提醒，解锁查看", "New notification. Unlock to view."))
                                .build());
                nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), b.build());
                return true;
            } catch (Exception e) {
                return false;
            }
        }



        // ── Key 系统密钥库（重构第6步）──────────────────────────
        // API Key 用 Android Keystore 里的 AES-256-GCM 密钥加密后存
        // 私有 SharedPreferences；明文只在 JS 内存里短暂存在供发请求，
        // 不落 localStorage/IndexedDB、不进备份。卸载即全清，换机重填。
        private static final String KV_ALIAS = "pent_keyvault_v1";
        private static final String KV_PREFS = "pent_keyvault";

        private SecretKey kvKey() throws Exception {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(KV_ALIAS)) {
                return ((KeyStore.SecretKeyEntry) ks.getEntry(KV_ALIAS, null)).getSecretKey();
            }
            KeyGenerator kg = KeyGenerator.getInstance(
                    KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(KV_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build());
            return kg.generateKey();
        }

        private boolean kvNameOk(String name) {
            return name != null && name.length() >= 1 && name.length() <= 120
                    && name.matches("[A-Za-z0-9_.:\\-]+");
        }

        @JavascriptInterface
        public boolean keystorePut(String token, String name, String value) {
            if (!tokenOk(token) || !kvNameOk(name)) return false;
            String v = value == null ? "" : value;
            if (v.length() > 20000) return false;
            try {
                return kvPutOnce(name, v);
            } catch (Exception e) {
                // 旧密钥失效: 删别名重建再试一次(旧密文反正已解不开)
                try {
                    KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
                    ks.load(null);
                    if (ks.containsAlias(KV_ALIAS)) ks.deleteEntry(KV_ALIAS);
                    return kvPutOnce(name, v);
                } catch (Exception e2) {
                    return false;
                }
            }
        }

        private boolean kvPutOnce(String name, String v) throws Exception {
            {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, kvKey());
                byte[] iv = c.getIV();
                byte[] cipher = c.doFinal(v.getBytes(StandardCharsets.UTF_8));
                byte[] blob = new byte[iv.length + cipher.length];
                System.arraycopy(iv, 0, blob, 0, iv.length);
                System.arraycopy(cipher, 0, blob, iv.length, cipher.length);
                SharedPreferences sp = getSharedPreferences(KV_PREFS, MODE_PRIVATE);
                return sp.edit()
                        .putString(name, iv.length + ":" +
                                Base64.encodeToString(blob, Base64.NO_WRAP))
                        .commit();
            }
        }

        /** 返回 "OK:<明文>" / "EMPTY" / "ERR:<原因>"，JS 据此说人话。 */
        @JavascriptInterface
        public String keystoreGet(String token, String name) {
            if (!tokenOk(token) || !kvNameOk(name)) return "ERR:bad-request";
            try {
                SharedPreferences sp = getSharedPreferences(KV_PREFS, MODE_PRIVATE);
                String stored = sp.getString(name, null);
                if (stored == null) return "EMPTY";
                int colon = stored.indexOf(':');
                int ivLen = Integer.parseInt(stored.substring(0, colon));
                byte[] blob = Base64.decode(stored.substring(colon + 1), Base64.NO_WRAP);
                if (ivLen < 8 || ivLen > 32 || blob.length <= ivLen) return "ERR:corrupt";
                byte[] iv = new byte[ivLen];
                System.arraycopy(blob, 0, iv, 0, ivLen);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, kvKey(), new GCMParameterSpec(128, iv));
                byte[] plain = c.doFinal(blob, ivLen, blob.length - ivLen);
                return "OK:" + new String(plain, StandardCharsets.UTF_8);
            } catch (Exception e) {
                // 密钥失效（卸载重装/系统重置后旧密文解不开）等
                return "ERR:" + e.getClass().getSimpleName();
            }
        }

        @JavascriptInterface
        public boolean keystoreDelete(String token, String name) {
            if (!tokenOk(token) || !kvNameOk(name)) return false;
            try {
                SharedPreferences sp = getSharedPreferences(KV_PREFS, MODE_PRIVATE);
                return sp.edit().remove(name).commit();
            } catch (Exception e) {
                return false;
            }
        }

        // ── In-app update: GitHub Release APK -> system installer ──
        @JavascriptInterface
        public String appPackage(String token) {
            return tokenOk(token) ? getPackageName() : "";
        }

        @JavascriptInterface
        public boolean canInstallPackages(String token) {
            if (!tokenOk(token)) return false;
            if (Build.VERSION.SDK_INT < 26) return true;
            return getPackageManager().canRequestPackageInstalls();
        }

        @JavascriptInterface
        public boolean openInstallSettings(String token) {
            if (!tokenOk(token)) return false;
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                runOnUiThread(() -> { try { startActivity(i); } catch (Exception ignored) {} });
                return true;
            } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public void cancelUpdate(String token) {
            if (tokenOk(token)) updateCancel = true;
        }

        private void jsUpdate(String state, int pct, String msg) {
            final String js = "window.pupdate&&pupdate.onNativeUpdate("
                    + org.json.JSONObject.quote(state) + "," + pct + ","
                    + org.json.JSONObject.quote(msg == null ? "" : msg) + ")";
            runOnUiThread(() -> { try { webView.evaluateJavascript(js, null); } catch (Exception ignored) {} });
        }

        private boolean updateHostOk(String host) {
            return host != null && (host.equals("github.com")
                    || host.endsWith(".githubusercontent.com"));
        }

        private int cmpVersionName(String a, String b) {
            String[] pa = String.valueOf(a).replaceFirst("(?i)^v", "").split("\\.");
            String[] pb = String.valueOf(b).replaceFirst("(?i)^v", "").split("\\.");
            for (int i = 0; i < Math.max(pa.length, pb.length); i++) {
                int x = 0, y = 0;
                try { x = Integer.parseInt(pa[i].replaceAll("[^0-9].*$", "")); } catch (Exception ignored) {}
                try { y = Integer.parseInt(pb[i].replaceAll("[^0-9].*$", "")); } catch (Exception ignored) {}
                if (x != y) return x > y ? 1 : -1;
            }
            return 0;
        }

        /** Download a Release APK (GitHub hosts only), verify package +
         *  version against the installed app, then open the system
         *  installer. Same signature = overwrite install, data kept.
         *  Test build (…​.test) rejects formal APKs by package check. */
        @JavascriptInterface
        public boolean downloadUpdate(String token, String url, String expectedVersion) {
            if (!tokenOk(token) || updateDownloading) return false;
            try {
                URL u = new URL(url);
                if (!"https".equals(u.getProtocol()) || !"github.com".equals(u.getHost())
                        || !u.getPath().startsWith("/Ann-luo/p-ent-phone/releases/download/")
                        || !u.getPath().toLowerCase().endsWith(".apk")) return false;
            } catch (Exception e) { return false; }
            updateCancel = false;
            updateDownloading = true;
            new Thread(() -> {
                File out = null;
                try {
                    jsUpdate("downloading", 0, uiText("正在下载更新包…", "Downloading update…"));
                    String cur = url;
                    HttpURLConnection conn = null;
                    for (int hop = 0; hop < 6; hop++) {
                        conn = (HttpURLConnection) new URL(cur).openConnection();
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(30000);
                        conn.setRequestProperty("User-Agent", "p-ent-phone-updater");
                        int code = conn.getResponseCode();
                        if (code >= 300 && code < 400) {
                            String loc = conn.getHeaderField("Location");
                            conn.disconnect();
                            if (loc == null) throw new Exception("redirect without location");
                            URL next = new URL(new URL(cur), loc);
                            if (!"https".equals(next.getProtocol()) || !updateHostOk(next.getHost()))
                                throw new Exception("untrusted redirect host");
                            cur = next.toString();
                            continue;
                        }
                        if (code != 200) throw new Exception("HTTP " + code);
                        break;
                    }
                    if (conn == null) throw new Exception("no connection");
                    long total = conn.getContentLengthLong();
                    File dir = new File(getCacheDir(), "update");
                    if (!dir.exists()) dir.mkdirs();
                    out = new File(dir, "p-ent-phone-update.apk");
                    long done = 0; int lastPct = -1;
                    try (InputStream in = conn.getInputStream();
                         FileOutputStream fos = new FileOutputStream(out)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) {
                            if (updateCancel) throw new Exception("cancelled");
                            done += n;
                            if (done > 100L * 1024 * 1024) throw new Exception("apk too large");
                            fos.write(buf, 0, n);
                            if (total > 0) {
                                int pct = (int) (done * 100 / total);
                                if (pct != lastPct) {
                                    lastPct = pct;
                                    jsUpdate("downloading", pct,
                                            uiText("正在下载 v", "Downloading v") + expectedVersion + "… " + pct + "%");
                                }
                            }
                        }
                    } finally { conn.disconnect(); }
                    if (out.length() < 100000) throw new Exception("downloaded file too small");
                    // Verify: same package as installed app + newer version.
                    PackageInfo arc = getPackageManager()
                            .getPackageArchiveInfo(out.getAbsolutePath(), 0);
                    if (arc == null) throw new Exception(uiText("不是有效的安装包", "Invalid APK file"));
                    if (!getPackageName().equals(arc.packageName))
                        throw new Exception(uiText("包名不一致（", "Package name mismatch (") + arc.packageName + uiText("），已拦截", "). Update blocked."));
                    PackageInfo curInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                    long arcCode = Build.VERSION.SDK_INT >= 28 ? arc.getLongVersionCode() : arc.versionCode;
                    long curCode = Build.VERSION.SDK_INT >= 28 ? curInfo.getLongVersionCode() : curInfo.versionCode;
                    if (arcCode <= curCode || cmpVersionName(arc.versionName, curInfo.versionName) <= 0)
                        throw new Exception(uiText("下载的不是新版（v", "Not a newer version (v") + arc.versionName + uiText("），已拦截", "). Update blocked."));
                    if (expectedVersion != null && !expectedVersion.isEmpty()
                            && cmpVersionName(arc.versionName, expectedVersion) != 0)
                        throw new Exception(uiText("版本与 Release 不一致（v", "Version does not match the release (v") + arc.versionName + uiText("），已拦截", "). Update blocked."));
                    if (Build.VERSION.SDK_INT >= 26
                            && !getPackageManager().canRequestPackageInstalls()) {
                        jsUpdate("need-permission", 100,
                                uiText("更新包已下载校验好。先允许本应用安装未知应用，回来再点一次更新。", "Update verified. Allow this app to install unknown apps, then tap update again."));
                        openInstallSettings(bridgeToken);
                        return;
                    }
                    Uri uri = CameraFileProvider.uriForFile(MainActivity.this, out);
                    Intent install = new Intent(Intent.ACTION_VIEW);
                    install.setDataAndType(uri, "application/vnd.android.package-archive");
                    install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_ACTIVITY_NEW_TASK);
                    jsUpdate("installing", 100, uiText("校验通过，正在打开系统安装…同签名覆盖，数据不丢。", "Verified. Opening the Android installer. Upgrading with the same certificate preserves data."));
                    runOnUiThread(() -> {
                        try { startActivity(install); }
                        catch (Exception e) { jsUpdate("error", 0, uiText("打不开系统安装器：", "Unable to open installer: ") + e.getMessage()); }
                    });
                } catch (Exception e) {
                    if ("cancelled".equals(e.getMessage()))
                        jsUpdate("cancelled", 0, uiText("已取消下载。", "Download canceled."));
                    else
                        jsUpdate("error", 0, uiText("更新失败：", "Update failed: ") + e.getMessage()
                                + uiText("。可去 GitHub Releases 手动自取。", ". Download manually from GitHub Releases."));
                } finally { updateDownloading = false; }
            }).start();
            return true;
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
