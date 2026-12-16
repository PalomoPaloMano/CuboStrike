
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

import java.io.InputStream;

public class MainActivity extends AppCompatActivity {

    private static final String TAG = "CuboStrike";

    private WebView webView;
    private Vibrator vibrator;
    private boolean startupFailed = false;

    private ValueCallback<Uri[]> fileUploadCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;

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

    private void showStartupError(Throwable error) {
        startupFailed = true;

        Log.e(TAG, "Startup error", error);

        TextView text = new TextView(this);

        text.setText(
            "CUBOSTRIKE - ERROR DE INICIO\n\n"
            + Log.getStackTraceString(error)
        );

        text.setTextColor(Color.WHITE);
        text.setBackgroundColor(Color.BLACK);
        text.setTextSize(14);
        text.setPadding(24, 24, 24, 24);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(text);

        setContentView(scroll);
    }

    private void setupFileChooserLauncher() {
        fileChooserLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (fileUploadCallback == null) return;

                Uri[] results = WebChromeClient.FileChooserParams
                    .parseResult(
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
        setContentView(webView);

        WebSettings settings = webView.getSettings();

        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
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
                    String origin = request.getOrigin().toString();

                    if (!origin.equals(
                        "https://ais-dev-xz4lr66duwjyujtjjigrf5-1040931664511.europe-west2.run.app"
                    ) && !origin.equals(
                        "https://ais-dev-xz4lr66duwjyujtjjigrf5-1040931664511.europe-west2.run.app/"
                    )) {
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
                                request.deny();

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
                    return false;
                }
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                Log.d(TAG, message.message());
                return true;
            }
        });

        webView.setWebViewClient(new WebViewClient() {

            @Override
            public boolean shouldOverrideUrlLoading(
                WebView view,
                WebResourceRequest request
            ) {
                Uri uri = request.getUrl();

                String host = uri.getHost();
                String scheme = uri.getScheme();

                if ("https".equals(scheme)
                    && "ais-dev-xz4lr66duwjyujtjjigrf5-1040931664511.europe-west2.run.app"
                    .equals(host)) {
                    return false;
                }

                if ("file".equals(scheme)
                    && uri.toString().startsWith(
                        "file:///android_asset/public/"
                    )) {
                    return false;
                }

                if (request.isForMainFrame()
                    && ("https".equals(scheme)
                    || "http".equals(scheme))) {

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
                        )
                    );
                }
            }

            @Override
            public boolean onRenderProcessGone(
                WebView view,
                RenderProcessGoneDetail detail
            ) {
                if (view.getParent() instanceof android.view.ViewGroup) {
                    ((android.view.ViewGroup) view.getParent())
                        .removeView(view);
                }

                view.destroy();
                webView = null;

                showStartupError(
                    new Exception(
                        "El proceso de WebView se ha cerrado."
                        + " Crash: " + detail.didCrash()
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

            webView.loadUrl(
                "file:///android_asset/public/index.html"
            );

            return;

        } catch (Exception ignored) {
            Log.i(TAG, "Loading online game");
        }

        webView.loadUrl(
            "https://ais-dev-xz4lr66duwjyujtjjigrf5-1040931664511.europe-west2.run.app"
        );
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
        if (webView != null) {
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
