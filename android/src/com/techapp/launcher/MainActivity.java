package com.techapp.launcher;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

public final class MainActivity extends Activity {
    private static final Uri SITE = Uri.parse("https://techapp-render.onrender.com/");

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent intent = new Intent(Intent.ACTION_VIEW, SITE);
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        // Use the normal browser, not an embedded WebView. This preserves browser
        // storage and Google's supported account authorization flow.
        try {
            intent.setPackage("com.android.chrome");
            startActivity(intent);
            finish();
        } catch (ActivityNotFoundException noChrome) {
            intent.setPackage(null);
            try {
                startActivity(intent);
                finish();
            } catch (ActivityNotFoundException noBrowser) {
                new AlertDialog.Builder(this).setTitle("Browser required")
                    .setMessage("Install Google Chrome or another browser, then open TechApp again.")
                    .setPositiveButton("OK", (dialog, which) -> finish())
                    .setOnCancelListener(dialog -> finish()).show();
            }
        }
    }
}
