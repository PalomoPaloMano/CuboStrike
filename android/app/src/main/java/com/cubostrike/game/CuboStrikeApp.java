
package com.cubostrike.game;

import android.app.Application;
import android.util.Log;
import android.webkit.WebView;

public class CuboStrikeApp extends Application {

    @Override
    public void onCreate() {
        super.onCreate();

        try {
            if (BuildConfig.DEBUG) {
                WebView.setWebContentsDebuggingEnabled(true);
            }
        } catch (Exception e) {
            Log.e("CuboStrike", "WebView initialization error", e);
        }
    }
}
