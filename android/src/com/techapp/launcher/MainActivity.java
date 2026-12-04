package com.techapp.launcher;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

public final class MainActivity extends Activity {
    private static final Uri SITE = Uri.parse("https://techapp-render.onrender.com/#saved");
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean launched = false, bound = false;
    private final Runnable fallback = () -> launchBrowser();
    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (launched || isFinishing()) return;
            try {
                client.warmup(0);
                CustomTabsSession session = client.newSession(null);
                if (session == null) { launchBrowser(); return; }
                handler.removeCallbacks(fallback);
                new TrustedWebActivityIntentBuilder(SITE).build(session).launchTrustedWebActivity(MainActivity.this);
                launched = true;
                finish();
            } catch (RuntimeException e) { launchBrowser(); }
        }
        @Override public void onServiceDisconnected(ComponentName name) { if (!launched) launchBrowser(); }
    };
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            bound = CustomTabsClient.bindCustomTabsService(this, "com.android.chrome", connection);
        } catch (RuntimeException ignored) { bound = false; }
        if (bound) handler.postDelayed(fallback, 2200); else launchBrowser();
    }
    private void launchBrowser() {
        if (launched || isFinishing()) return;
        launched = true;
        handler.removeCallbacks(fallback);
        Intent intent = new Intent(Intent.ACTION_VIEW, SITE).addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            intent.setPackage("com.android.chrome");
            startActivity(intent); finish();
        } catch (ActivityNotFoundException e) {
            intent.setPackage(null);
            try { startActivity(intent); finish(); }
            catch (ActivityNotFoundException noBrowser) {
                new AlertDialog.Builder(this).setTitle("Browser required")
                    .setMessage("Install Chrome or another browser, then open TechApp again.")
                    .setPositiveButton("OK", (d,w) -> finish()).setOnCancelListener(d -> finish()).show();
            }
        }
    }
    @Override protected void onDestroy() {
        handler.removeCallbacks(fallback);
        if (bound) { try { unbindService(connection); } catch (RuntimeException ignored) {} }
        super.onDestroy();
    }
}
