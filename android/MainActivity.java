package com.beiwei91.skilltree;

import android.app.*;
import android.content.Context;
import android.content.BroadcastReceiver;
import android.view.View;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String HOME = ORIGIN + "/index.html";
    private static final int OPEN = 1, SAVE = 2;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private WebMessagePort port, device;
    private View background;
    private static final String CHANNEL = "focus";
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private OutputStream output;
    private boolean saving;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.addView(web);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        background = root;
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        WebSettings settings = web.getSettings();
        // Keep the app frame fixed. Graphs handle their own touch gestures.
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        web.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"appassets.androidplatform.net".equals(uri.getHost())) return null;
                String path = uri.getPath();
                if (uri.toString().startsWith(ORIGIN + "/") && path.matches("/(assets/)?[a-zA-Z0-9_.-]+")) {
                    String type = path.endsWith(".js") ? "text/javascript" :
                        path.endsWith(".css") ? "text/css" : path.endsWith(".svg") ? "image/svg+xml" :
                        path.endsWith(".png") ? "image/png" : path.endsWith(".json") ? "application/json" : "text/html";
                    try {
                        return new WebResourceResponse(type, "UTF-8", getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() &&
                    ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))) {
                    launch(new Intent(Intent.ACTION_VIEW, uri), 0);
                }
                return true;
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (!HOME.equals(url) || port != null) return;
                WebMessagePort[] pair = view.createWebMessageChannel();
                port = pair[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort source, WebMessage message) {
                        exportMessage(message.getData());
                    }
                });
                view.postWebMessage(new WebMessage("skilltree-files", new WebMessagePort[]{pair[1]}), Uri.parse(ORIGIN));
                WebMessagePort[] events = view.createWebMessageChannel();
                device = events[0];
                device.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort source, WebMessage message) {
                        deviceAction(message.getData());
                    }
                });
                view.postWebMessage(new WebMessage("skilltree-device", new WebMessagePort[]{events[1]}), Uri.parse(ORIGIN));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                if (!launch(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*"), OPEN)) {
                    picker = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
        });
        web.loadUrl(HOME);
    }

    @Override public void onBackPressed() { handleBack(); }

    private void handleBack() {
        web.evaluateJavascript("typeof window.skilltreeBack==='function' && window.skilltreeBack()", result -> {
            if (!"true".equals(result) && !isFinishing()) moveTaskToBack(true);
        });
    }

    private void deviceAction(String action) {
        if (action == null) return;
        try {
            if ("haptic".equals(action)) web.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS);
            else if ("permission".equals(action)) {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0)
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 3);
                else reportPermission();
            } else if ("light".equals(action) || "dark".equals(action)) {
                boolean dark = "dark".equals(action);
                int color = dark ? 0xff101d24 : 0xfff6f8f8;
                background.setBackgroundColor(color);
                getWindow().setStatusBarColor(color);
                getWindow().setNavigationBarColor(color);
                getWindow().getDecorView().setSystemUiVisibility(dark ? 0 :
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            } else if (action.startsWith("alarm:")) {
                long when = Long.parseLong(action.substring(6));
                AlarmManager manager = getSystemService(AlarmManager.class);
                Intent target = new Intent(this, Reminder.class);
                int flags = PendingIntent.FLAG_ONE_SHOT | PendingIntent.FLAG_IMMUTABLE;
                PendingIntent pending = PendingIntent.getBroadcast(this, 0, target, flags | PendingIntent.FLAG_NO_CREATE);
                // If the page finishes first, deliver the pending reminder once instead of cancelling it.
                if (when != 0 && when <= System.currentTimeMillis()) {
                    if (pending != null) {
                        try { pending.send(); } catch (PendingIntent.CanceledException ignored) {}
                    }
                    return;
                }
                if (pending != null) {
                    manager.cancel(pending);
                    pending.cancel();
                }
                if (when > 0)
                    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when,
                        PendingIntent.getBroadcast(this, 0, target, flags));
            }
        } catch (RuntimeException e) {
            Toast.makeText(this, "系统功能暂不可用，请检查通知和省电设置", Toast.LENGTH_SHORT).show();
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 3) reportPermission();
    }

    private void reportPermission() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "专注计时", NotificationManager.IMPORTANCE_HIGH));
        boolean ok = manager.areNotificationsEnabled() &&
            manager.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE;
        if (device != null) device.postMessage(new WebMessage(ok ? "allowed" : "denied"));
    }

    public static final class Reminder extends BroadcastReceiver {
        @Override public void onReceive(Context context, Intent intent) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (!manager.areNotificationsEnabled()) return;
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "专注计时", NotificationManager.IMPORTANCE_HIGH));
            Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            Notification notice = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(context.getApplicationInfo().icon)
                .setContentTitle("SkillTree · 计时结束")
                .setContentText("点击返回应用确认")
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE))
                .build();
            manager.notify(1, notice);
        }
    }

    private boolean launch(Intent intent, int code) {
        try {
            startActivityForResult(intent, code);
            return true;
        } catch (RuntimeException e) {
            Toast.makeText(this, "无法打开，请检查系统应用", Toast.LENGTH_LONG).show();
            return false;
        }
    }

    // Only the local top-level document receives the port. The system picker owns the destination.
    private void exportMessage(String data) {
        if (!saving) {
            String name = data.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            String mime = name.endsWith(".json") ? "application/json" :
                name.endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" :
                "text/markdown";
            saving = launch(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime).putExtra(Intent.EXTRA_TITLE, name), SAVE);
            if (!saving) reply("error");
            return;
        }
        writer.execute(() -> {
            try {
                if (output == null) throw new IOException();
                if (data.isEmpty()) {
                    output.close();
                    output = null;
                    reply("saved");
                } else {
                    if ("!".equals(data)) throw new IOException();
                    output.write(Base64.decode(data, Base64.NO_WRAP));
                    reply("next");
                }
            } catch (Exception e) {
                closeOutput();
                reply("error");
            }
        });
    }

    private void reply(String status) {
        runOnUiThread(() -> {
            saving = "next".equals(status);
            if (port != null) port.postMessage(new WebMessage(status));
        });
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        final Uri document = uri;
        if (code == OPEN && picker != null) {
            picker.onReceiveValue(document == null ? null : new Uri[]{document});
            picker = null;
        } else if (code == SAVE && saving) {
            if (document == null) reply("cancel");
            else writer.execute(() -> {
                try {
                    output = getContentResolver().openOutputStream(document, "wt");
                    reply(output == null ? "error" : "next");
                } catch (Exception e) {
                    reply("error");
                }
            });
        }
    }

    private void closeOutput() {
        try { if (output != null) output.close(); } catch (IOException ignored) {}
        output = null;
    }

    @Override protected void onDestroy() {
        if (device != null) device.close();
        device = null;
        if (port != null) port.close();
        port = null;
        writer.execute(this::closeOutput);
        writer.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
