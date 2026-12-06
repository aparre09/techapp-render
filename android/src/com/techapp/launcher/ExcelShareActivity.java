package com.techapp.launcher;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

public final class ExcelShareActivity extends Activity {
    private static final String MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private static final int PICK = 101;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) return;
        Uri uri = getIntent().getData();
        if (uri == null || !"techapp-share".equals(uri.getScheme()) || !"excel".equals(uri.getHost())) { finish(); return; }
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType(MIME);
        picker.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivityForResult(picker, PICK); }
        catch (RuntimeException e) { Toast.makeText(this, "File picker unavailable", Toast.LENGTH_LONG).show(); finish(); }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK) return;
        if (result != RESULT_OK || data == null || data.getData() == null) { finish(); return; }
        Uri file = data.getData();
        if (!"content".equals(file.getScheme())) { finish(); return; }
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(MIME);
        send.putExtra(Intent.EXTRA_STREAM, file);
        send.setClipData(ClipData.newUri(getContentResolver(), "Excel report", file));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            Intent chooser = Intent.createChooser(send, "Share Excel report");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(chooser);
        } catch (RuntimeException e) { Toast.makeText(this, "No compatible sharing app found", Toast.LENGTH_LONG).show(); }
        finish();
    }
}
