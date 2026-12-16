
package com.cubostrike.game;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.TextView;
import android.widget.ScrollView;
import android.graphics.Color;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.InputStream;

public class MainActivity extends AppCompatActivity {

    private static final String TAG = "CuboStrike";

    private static final String LOCAL_HOST =
        "appassets.androidplatform.net";

    private static final String LOCAL_URL =
        "https://appassets.androidplatform.net/index.html";

    private static final String SERVER_HOST =
        "ais-dev-xz4lr66duwjyujtjjigrf5-1040931664511.europe-west2.run.app";

    private static final String SERVER_URL =
        "https://" + SERVER_HOST;

    private WebView webView;
    private Vibrator vibrator;
    private boolean startupFailed = false;

    private ValueCallback<Uri[]> fileUploadCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;

    private PermissionRequest pendingMicRequest;

    private final StringBuilder jsErrors =
        new StringBuilder();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            );

            setVolumeControlStream(AudioManager.STREAM_MUSIC);

            vibrator = (Vibrator) getSystemService(
                Context.VIBRATOR_SERVICE
            );

            setupFileChooserLauncher();
            setupWebView();
            enableImmersiveStickyMode();

        } catch (Exception e) {
            showStartupError(e);
        }
    }

    private boolean isTrustedOrigin(Uri uri) {
        if (uri == null) return false;

        return "https".equals(uri.getScheme())
            && (LOCAL_HOST.equals(uri.getHost())
            || SERVER_HOST.equals(uri.getHost()))
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private void showStartupError(Throwable error) {
        startupFailed = true;

        Log.e(TAG, "Startup error", error);

        TextView text = new TextView(this);

        text.setText(
            "CUBOSTRIKE - ERROR DE INICIO\n\n"
            + Log.getStackTraceString(error)
            + "\n\nERRORES JAVASCRIPT:\n"
            + jsErrors.toString()
        );

        text.setTextColor(Color.WHITE);
        text.setBackgroundColor(Color.BLACK);
        text.setTextSize(14);
        text.setPadding(24, 24, 24, 24);
        text.setTextIsSelectable(true);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.BLACK);
        scroll.addView(text);

        setContentView(scroll);
    }

    private void setupFileChooserLauncher() {
        fileChooserLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (fileUploadCallback == null) return;

                Uri[] results =
                    WebChromeClient.FileChooserParams.parseResult(
                        result.getResultCode(),
                        result.getData()
                    );

                fileUploadCallback.onReceiveValue(results);
                fileUploadCallback = null;
            }
        );
    }

    private void enableImmersiveStickyMode() {
        if (startupFailed) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {

            WindowInsetsController controller =
                getWindow().getInsetsController();

            if (controller != null) {
                controller.hide(
                    WindowInsets.Type.statusBars()
                    | WindowInsets.Type.navigationBars()
                );

                controller.setSystemBarsBehavior(
                    WindowInsetsController
                    .BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }

        } else {

            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            );
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView() {

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(11, 14, 20));

        setContentView(webView);

        WebSettings settings = webView.getSettings();

        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);

        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);

        settings.setMediaPlaybackRequiresUserGesture(false);

        settings.setMixedContentMode(
            WebSettings.MIXED_CONTENT_NEVER_ALLOW
        );

        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setLoadsImagesAutomatically(true);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        settings.setUserAgentString(
            settings.getUserAgentString()
            + " CuboStrikeAndroidApp/1.0.0"
        );

        final WebViewAssetLoader.AssetsPathHandler assetsHandler =
            new WebViewAssetLoader.AssetsPathHandler(this);

        final WebViewAssetLoader assetLoader =
            new WebViewAssetLoader.Builder()
                .addPathHandler(
                    "/",
                    path -> assetsHandler.handle(
                        "public/" + path
                    )
                )
                .build();

        webView.addJavascriptInterface(
            new WebAppInterface(),
            "AndroidApp"
        );

        webView.setWebChromeClient(new WebChromeClient() {

            @Override
            public void onPermissionRequest(
                PermissionRequest request
            ) {
                runOnUiThread(() -> {

                    if (!isTrustedOrigin(request.getOrigin())) {
                        request.deny();
                        return;
                    }

                    for (String resource : request.getResources()) {

                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE
                            .equals(resource)) {

                            if (ContextCompat.checkSelfPermission(
                                MainActivity.this,
                                Manifest.permission.RECORD_AUDIO
                            ) == PackageManager.PERMISSION_GRANTED) {

                                request.grant(new String[]{
                                    PermissionRequest.RESOURCE_AUDIO_CAPTURE
                                });

                            } else {

                                if (pendingMicRequest != null) {
                                    pendingMicRequest.deny();
                                }

                                pendingMicRequest = request;

                                requestPermissions(
                                    new String[]{
                                        Manifest.permission.RECORD_AUDIO
                                    },
                                    101
                                );
                            }

                            return;
                        }
                    }

                    request.deny();
                });
            }

            @Override
            public void onPermissionRequestCanceled(
                PermissionRequest request
            ) {
                if (pendingMicRequest == request) {
                    pendingMicRequest = null;
                }
            }

            @Override
            public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> callback,
                FileChooserParams params
            ) {

                if (fileUploadCallback != null) {
                    fileUploadCallback.onReceiveValue(null);
                }

                fileUploadCallback = callback;

                try {
                    Intent intent = new Intent(
                        Intent.ACTION_GET_CONTENT
                    );

                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("image/*");

                    fileChooserLauncher.launch(
                        Intent.createChooser(
                            intent,
                            "Seleccionar foto de perfil"
                        )
                    );

                    return true;

                } catch (Exception e) {

                    fileUploadCallback.onReceiveValue(null);
                    fileUploadCallback = null;

                    return true;
                }
            }

            @Override
            public boolean onConsoleMessage(
                ConsoleMessage message
            ) {

                Log.d(
                    TAG,
                    message.message()
                    + " Line: " + message.lineNumber()
                );

                if (message.messageLevel()
                    == ConsoleMessage.MessageLevel.ERROR) {

                    if (jsErrors.length() < 12000) {
                        jsErrors.append(message.message())
                            .append("\nLinea: ")
                            .append(message.lineNumber())
                            .append("\n\n");
                    }
                }

                return true;
            }
        });

        webView.setWebViewClient(new WebViewClient() {

            @Override
            public WebResourceResponse shouldInterceptRequest(
                WebView view,
                WebResourceRequest request
            ) {

                return assetLoader.shouldInterceptRequest(
                    request.getUrl()
                );
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                WebView view,
                WebResourceRequest request
            ) {

                Uri uri = request.getUrl();

                if (isTrustedOrigin(uri)) {
                    return false;
                }

                if (!request.isForMainFrame()) {
                    return true;
                }

                String scheme = uri.getScheme();

                if ("https".equals(scheme)
                    || "http".equals(scheme)
                    || "whatsapp".equals(scheme)) {

                    try {
                        startActivity(
                            new Intent(Intent.ACTION_VIEW, uri)
                        );
                    } catch (Exception e) {
                        Log.e(TAG, "External link error", e);
                    }
                }

                return true;
            }

            @Override
            public void onPageFinished(
                WebView view,
                String url
            ) {

                super.onPageFinished(view, url);

                view.postDelayed(() -> {

                    if (webView != view || startupFailed) {
                        return;
                    }

                    view.evaluateJavascript(
                        "(function(){"
                        + "var root=document.getElementById('root');"
                        + "return root ? root.childElementCount : -1;"
                        + "})()",
                        result -> {

                            if ("0".equals(result)
                                && !startupFailed) {

                                showStartupError(
                                    new Exception(
                                        "React no ha cargado el menu."
                                        + "\nURL: " + url
                                        + "\nComprueba los errores JavaScript."
                                    )
                                );
                            }
                        }
                    );

                }, 20000);
            }

            @Override
            public void onReceivedError(
                WebView view,
                WebResourceRequest request,
                WebResourceError error
            ) {

                if (request.isForMainFrame()) {

                    showStartupError(
                        new Exception(
                            "Error WebView: "
                            + error.getDescription()
                            + "\nURL: "
                            + request.getUrl()
                        )
                    );
                }
            }

            @Override
            public void onReceivedHttpError(
                WebView view,
                WebResourceRequest request,
                WebResourceResponse response
            ) {

                if (request.isForMainFrame()) {

                    showStartupError(
                        new Exception(
                            "Error HTTP: "
                            + response.getStatusCode()
                            + "\nURL: "
                            + request.getUrl()
                        )
                    );
                }
            }

            @Override
            public boolean onRenderProcessGone(
                WebView view,
                RenderProcessGoneDetail detail
            ) {

                if (view.getParent() instanceof ViewGroup) {

                    ((ViewGroup) view.getParent())
                        .removeView(view);
                }

                view.destroy();
                webView = null;

                showStartupError(
                    new Exception(
                        "El proceso de WebView se ha cerrado."
                        + "\nCrash: " + detail.didCrash()
                    )
                );

                return true;
            }
        });

        loadGame();
    }

    private void loadGame() {

        try (InputStream input =
                 getAssets().open("public/index.html")) {

            Log.i(TAG, "Loading local HTTPS game");

            webView.loadUrl(LOCAL_URL);

        } catch (Exception e) {

            showStartupError(
                new Exception(
                    "No se encuentra public/index.html dentro del APK.",
                    e
                )
            );
        }
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        String[] permissions,
        int[] grantResults
    ) {

        super.onRequestPermissionsResult(
            requestCode,
            permissions,
            grantResults
        );

        if (requestCode == 101
            && pendingMicRequest != null) {

            if (grantResults.length > 0
                && grantResults[0]
                    == PackageManager.PERMISSION_GRANTED) {

                pendingMicRequest.grant(new String[]{
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE
                });

            } else {
                pendingMicRequest.deny();
            }

            pendingMicRequest = null;
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {

        super.onWindowFocusChanged(hasFocus);

        if (hasFocus && !startupFailed) {
            enableImmersiveStickyMode();
        }
    }

    @Override
    protected void onResume() {

        super.onResume();

        if (webView != null && !startupFailed) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {

        if (webView != null) {
            webView.onPause();
        }

        super.onPause();
    }

    @Override
    protected void onDestroy() {

        if (pendingMicRequest != null) {
            pendingMicRequest.deny();
            pendingMicRequest = null;
        }

        if (fileUploadCallback != null) {
            fileUploadCallback.onReceiveValue(null);
            fileUploadCallback = null;
        }

        if (webView != null) {

            if (webView.getParent() instanceof ViewGroup) {
                ((ViewGroup) webView.getParent())
                    .removeView(webView);
            }

            webView.destroy();
            webView = null;
        }

        super.onDestroy();
    }

    @Override
    public void onBackPressed() {

        if (startupFailed) {
            finish();
            return;
        }

        new AlertDialog.Builder(this)
            .setTitle(R.string.exit_confirm_title)
            .setMessage(R.string.exit_confirm_msg)
            .setPositiveButton(
                R.string.action_exit,
                (dialog, which) -> finish()
            )
            .setNegativeButton(
                R.string.action_resume,
                null
            )
            .show();
    }

    public class WebAppInterface {

        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public String getAppVersion() {
            return "1.0.0";
        }

        @JavascriptInterface
        public void vibrate(long milliseconds) {

            if (vibrator == null || !vibrator.hasVibrator()) {
                return;
            }

            long duration = Math.max(
                10,
                Math.min(500, milliseconds)
            );

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {

                vibrator.vibrate(
                    VibrationEffect.createOneShot(
                        duration,
                        VibrationEffect.DEFAULT_AMPLITUDE
                    )
                );

            } else {
                vibrator.vibrate(duration);
            }
        }

        @JavascriptInterface
        public void keepScreenOn(boolean keep) {

            runOnUiThread(() -> {

                if (keep) {

                    getWindow().addFlags(
                        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                    );

                } else {

                    getWindow().clearFlags(
                        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                    );
                }
            });
        }

        @JavascriptInterface
        public void shareText(String title, String text) {

            runOnUiThread(() -> {

                Intent intent = new Intent(Intent.ACTION_SEND);

                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_TEXT, text);

                startActivity(
                    Intent.createChooser(intent, title)
                );
            });
        }
    }
}
