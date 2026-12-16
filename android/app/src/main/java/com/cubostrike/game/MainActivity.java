
@Override
protected void onCreate(Bundle savedInstanceState) {
    try {
        super.onCreate(savedInstanceState);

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
        checkAndRequestPermissions();

    } catch (Exception e) {
        Log.e(TAG, "Startup error", e);

        android.widget.TextView errorView =
            new android.widget.TextView(this);

        errorView.setText(
            "CUBOSTRIKE - ERROR DE INICIO\n\n"
            + Log.getStackTraceString(e)
        );

        errorView.setTextColor(android.graphics.Color.WHITE);
        errorView.setBackgroundColor(android.graphics.Color.BLACK);
        errorView.setTextSize(14);
        errorView.setPadding(24, 24, 24, 24);

        android.widget.ScrollView scroll =
            new android.widget.ScrollView(this);

        scroll.addView(errorView);
        setContentView(scroll);
    }
}
