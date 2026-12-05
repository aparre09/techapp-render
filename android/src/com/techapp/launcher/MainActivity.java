package com.techapp.launcher;

import android.app.KeyguardManager;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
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

public final class MainActivity extends AppCompatActivity {
    private static final Uri SITE = Uri.parse("https://techapp-render.onrender.com/#saved");
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean launched = false, bound = false;
    private static final String PREFS = "techapp_launcher_security";
    private static final String LOCK = "biometric_lock_enabled";
    private static final int AUTHENTICATORS = BiometricManager.Authenticators.BIOMETRIC_WEAK
            | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
    private SharedPreferences security;
    private BiometricPrompt biometricPrompt;
    private TextView status;
    private String pendingAction;
    private boolean authorized = false, opening = false;
    private boolean locked() { return security.getBoolean(LOCK, false); }

    private final Runnable fallback = () -> launchBrowser();
    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (!opening || (locked() && !authorized) || launched || isFinishing()) return;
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
        security = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (state != null) pendingAction = state.getString("pendingAction");
        biometricPrompt = new BiometricPrompt(this, ContextCompat.getMainExecutor(this),
            new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    if (isFinishing() || isDestroyed() || pendingAction == null) return;
                    String action = pendingAction;
                    pendingAction = null;
                    if ("enable".equals(action)) {
                        if (!security.edit().putBoolean(LOCK, true).commit()) {
                            showSecurityScreen("Unable to save your lock setting. Please retry.");
                            return;
                        }
                        authorized = true;
                        openSite();
                    } else if ("disable".equals(action)) {
                        if (!security.edit().putBoolean(LOCK, false).commit()) {
                            showSecurityScreen("Unable to save your lock setting. App lock remains enabled.");
                            return;
                        }
                        authorized = false;
                        showSecurityScreen("App lock disabled.");
                    } else if ("open".equals(action)) {
                        authorized = true;
                        openSite();
                    }
                }
                @Override public void onAuthenticationError(int code, CharSequence message) {
                    if (isFinishing() || isDestroyed()) return;
                    pendingAction = null;
                    authorized = false;
                    if (status != null) status.setText(message + ". You can try again.");
                }
                @Override public void onAuthenticationFailed() {
                    if (status != null) status.setText("Not recognized. Try again.");
                }
            });
        showSecurityScreen(null);
        if (locked() && state == null) authenticate("open");
    }
    @Override protected void onSaveInstanceState(Bundle out) {
        out.putString("pendingAction", pendingAction);
        super.onSaveInstanceState(out);
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void addButton(LinearLayout layout, String title, Runnable action) {
        Button b = new Button(this);
        b.setText(title);
        b.setAllCaps(false);
        b.setOnClickListener(v -> action.run());
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(8);
        layout.addView(b, params);
    }
    private void showSecurityScreen(String message) {
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setPadding(dp(28), dp(40), dp(28), dp(32));
        layout.setBackgroundColor(Color.WHITE);
        TextView title = new TextView(this);
        title.setText("TechApp");
        title.setTextColor(Color.rgb(32,52,79));
        title.setTextSize(28);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);
        status = new TextView(this);
        status.setTextSize(15);
        status.setTextColor(Color.rgb(71,85,105));
        status.setGravity(Gravity.CENTER);
        status.setPadding(0,dp(16),0,dp(20));
        status.setText(message != null ? message : locked()
            ? "App lock is enabled. Verify your identity to open TechApp."
            : "App lock is off. You can enable fingerprint or device screen-lock verification.");
        layout.addView(status);
        if (locked()) {
            addButton(layout, "Unlock TechApp", () -> authenticate("open"));
            addButton(layout, "Disable app lock", () -> authenticate("disable"));
        } else {
            addButton(layout, "Open TechApp", this::openSite);
            addButton(layout, "Enable fingerprint / app lock", () -> authenticate("enable"));
        }
        addButton(layout, "Android security settings", () -> {
            try { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); }
            catch (ActivityNotFoundException e) { status.setText("Open your phone's Settings to manage fingerprints and screen lock."); }
        });
        scroll.addView(layout);
        setContentView(scroll);
    }
    private void authenticate(String action) {
        if (opening || launched || isFinishing() || isDestroyed()) return;
        KeyguardManager kg = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (kg == null || !kg.isDeviceSecure()) {
            status.setText("Set up a secure screen lock and optionally a fingerprint in Android security settings first.");
            return;
        }
        int available = BiometricManager.from(this).canAuthenticate(AUTHENTICATORS);
        if (available != BiometricManager.BIOMETRIC_SUCCESS) {
            status.setText("Device authentication is unavailable. Check Android security settings and try again.");
            return;
        }
        pendingAction = action;
        try {
            BiometricPrompt.PromptInfo prompt = new BiometricPrompt.PromptInfo.Builder()
                .setTitle("TechApp security")
                .setSubtitle("enable".equals(action) ? "Enable app lock" :
                    "disable".equals(action) ? "Disable app lock" : "Unlock TechApp")
                .setAllowedAuthenticators(AUTHENTICATORS)
                .build();
            biometricPrompt.authenticate(prompt);
        } catch (RuntimeException e) {
            pendingAction = null;
            status.setText("Unable to start authentication. Please try again.");
        }
    }
    private void openSite() {
        if (opening || launched || isFinishing() || (locked() && !authorized)) return;
        opening = true;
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
