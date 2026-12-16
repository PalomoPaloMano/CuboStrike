package com.cubostrike.game;

import android.app.Application;
import android.os.Build;
import android.webkit.WebView;

public class CuboStrikeApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        // Enable WebView debugging in debug builds for developer tools
        if (BuildConfig.DEBUG && Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
    }
}
