package com.sakura.drycleaners;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends AppCompatActivity {
    private static final int REQ_LOCATION = 1001;
    private static final int REQ_CAMERA_FOR_CHOOSER = 1002;
    private static final int REQ_FILE_CHOOSER = 1003;
    private static final int REQ_ENABLE_GPS = 1004;
    private static final int REQ_NOTIF = 1005;

    private WebView webView;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;

    private ValueCallback<Uri[]> pendingFileCallback;
    private WebChromeClient.FileChooserParams pendingFileParams;
    private Uri pendingCameraUri;
    private boolean gpsDialogShownOnce = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 1. Request Location (+ Notification on Android 13+) on launch
        requestInitialPermissions();

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        // Native JS Bridge so index.html gets instant Android GPS + GPS Turn-On prompt
        webView.addJavascriptInterface(new SakuraAndroidBridge(), "SakuraAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleExternalUrl(request != null && request.getUrl() != null ? request.getUrl().toString() : "");
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleExternalUrl(url);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                    promptToEnableGpsIfOff(false);
                } else {
                    pendingGeoOrigin = origin;
                    pendingGeoCallback = callback;
                    ActivityCompat.requestPermissions(MainActivity.this,
                            new String[]{
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                            }, REQ_LOCATION);
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                if (request == null) return;
                runOnUiThread(() -> {
                    try {
                        request.grant(request.getResources());
                    } catch (Exception ignored) {}
                });
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (pendingFileCallback != null) {
                    try { pendingFileCallback.onReceiveValue(null); } catch (Exception ignored) {}
                    pendingFileCallback = null;
                }
                pendingFileCallback = filePathCallback;
                pendingFileParams = fileChooserParams;

                boolean wantsImage = isImageAcceptType(fileChooserParams);
                if (wantsImage && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                        != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(MainActivity.this,
                            new String[]{Manifest.permission.CAMERA}, REQ_CAMERA_FOR_CHOOSER);
                    return true;
                }

                launchFileAndCameraChooser(wantsImage);
                return true;
            }
        });

        webView.loadUrl("https://sakura09985.github.io/Sakura/");
    }

    private void requestInitialPermissions() {
        List<String> perms = new ArrayList<>();
        if (!hasLocationPermission()) {
            perms.add(Manifest.permission.ACCESS_FINE_LOCATION);
            perms.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            perms.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!perms.isEmpty()) {
            ActivityCompat.requestPermissions(this, perms.toArray(new String[0]), REQ_LOCATION);
        } else {
            promptToEnableGpsIfOff(false);
        }
    }

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isGpsEnabled() {
        try {
            LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return false;
            boolean gps = false;
            boolean net = false;
            try { gps = lm.isProviderEnabled(LocationManager.GPS_PROVIDER); } catch (Exception ignored) {}
            try { net = lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER); } catch (Exception ignored) {}
            return gps || net;
        } catch (Exception e) {
            return false;
        }
    }

    private void promptToEnableGpsIfOff(boolean forceShow) {
        if (isGpsEnabled()) return;
        if (!forceShow && gpsDialogShownOnce) return;
        gpsDialogShownOnce = true;

        runOnUiThread(() -> {
            if (isFinishing()) return;
            new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Turn On Location (GPS)")
                    .setMessage("Pickup pin aur accurate delivery distance ke liye phone ki Location ON karein.")
                    .setCancelable(true)
                    .setPositiveButton("Turn On Location", (dialog, which) -> {
                        try {
                            Intent intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                            startActivityForResult(intent, REQ_ENABLE_GPS);
                        } catch (Exception ignored) {}
                    })
                    .setNegativeButton("Later", null)
                    .show();
        });
    }

    private boolean handleExternalUrl(String url) {
        if (url == null || url.isEmpty()) return false;
        String lower = url.toLowerCase();
        if (lower.startsWith("tel:") || lower.startsWith("mailto:") || lower.startsWith("whatsapp:")
                || lower.startsWith("https://wa.me/") || lower.startsWith("http://wa.me/")
                || lower.startsWith("https://maps.google.com/") || lower.startsWith("https://www.google.com/maps")
                || lower.startsWith("https://instagram.com/") || lower.startsWith("https://www.instagram.com/")) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(intent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
        return false;
    }

    private boolean isImageAcceptType(WebChromeClient.FileChooserParams params) {
        if (params == null) return true;
        String[] types = params.getAcceptTypes();
        if (types == null || types.length == 0) return true;
        for (String t : types) {
            if (t != null && t.toLowerCase().contains("image")) return true;
        }
        return false;
    }

    private void launchFileAndCameraChooser(boolean includeCamera) {
        pendingCameraUri = null;
        Intent contentIntent = new Intent(Intent.ACTION_GET_CONTENT);
        contentIntent.addCategory(Intent.CATEGORY_OPENABLE);
        contentIntent.setType(includeCamera ? "image/*" : "*/*");

        List<Intent> extraIntents = new ArrayList<>();
        if (includeCamera && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED) {
            try {
                Intent camIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Images.Media.DISPLAY_NAME, "sakura_" + System.currentTimeMillis() + ".jpg");
                    cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Sakura");
                    Uri camUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                    if (camUri != null) {
                        pendingCameraUri = camUri;
                        camIntent.putExtra(MediaStore.EXTRA_OUTPUT, camUri);
                        camIntent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    }
                }
                extraIntents.add(camIntent);
            } catch (Exception ignored) {
                pendingCameraUri = null;
            }
        }

        Intent chooser = Intent.createChooser(contentIntent, includeCamera ? "Camera ya Gallery Chunein" : "Select File");
        if (!extraIntents.isEmpty()) {
            chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, extraIntents.toArray(new Intent[0]));
        }

        try {
            startActivityForResult(chooser, REQ_FILE_CHOOSER);
        } catch (Exception e) {
            if (pendingFileCallback != null) {
                pendingFileCallback.onReceiveValue(null);
                pendingFileCallback = null;
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_ENABLE_GPS) {
            if (isGpsEnabled() && webView != null) {
                webView.evaluateJavascript("if(typeof showToast==='function'){showToast('GPS ON! Location ready.');}", null);
            }
            return;
        }

        if (requestCode == REQ_FILE_CHOOSER) {
            if (pendingFileCallback == null) return;
            Uri[] results = null;
            try {
                if (resultCode == Activity.RESULT_OK) {
                    if (data != null && (data.getData() != null || data.getClipData() != null)) {
                        if (data.getData() != null) {
                            results = new Uri[]{data.getData()};
                        } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                            results = new Uri[]{data.getClipData().getItemAt(0).getUri()};
                        }
                        cleanupUnusedCameraUri();
                    } else if (pendingCameraUri != null) {
                        results = new Uri[]{pendingCameraUri};
                    } else if (data != null && data.getExtras() != null && data.getExtras().get("data") instanceof Bitmap) {
                        Bitmap bmp = (Bitmap) data.getExtras().get("data");
                        File outFile = new File(getCacheDir(), "sakura_cam_" + System.currentTimeMillis() + ".jpg");
                        try (FileOutputStream fos = new FileOutputStream(outFile)) {
                            bmp.compress(Bitmap.CompressFormat.JPEG, 90, fos);
                        }
                        results = new Uri[]{Uri.fromFile(outFile)};
                    }
                } else {
                    cleanupUnusedCameraUri();
                }
            } catch (Exception ignored) {
                cleanupUnusedCameraUri();
            }
            pendingCameraUri = null;
            pendingFileCallback.onReceiveValue(results);
            pendingFileCallback = null;
            pendingFileParams = null;
        }
    }

    private void cleanupUnusedCameraUri() {
        if (pendingCameraUri != null) {
            try { getContentResolver().delete(pendingCameraUri, null, null); } catch (Exception ignored) {}
            pendingCameraUri = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQ_LOCATION) {
            boolean granted = hasLocationPermission();
            if (pendingGeoCallback != null) {
                pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
                pendingGeoCallback = null;
                pendingGeoOrigin = null;
            }
            if (granted) {
                promptToEnableGpsIfOff(false);
            }
            return;
        }

        if (requestCode == REQ_CAMERA_FOR_CHOOSER) {
            boolean wantsImage = isImageAcceptType(pendingFileParams);
            launchFileAndCameraChooser(wantsImage);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private class SakuraAndroidBridge {
        @JavascriptInterface
        public boolean isGpsEnabled() {
            return MainActivity.this.isGpsEnabled();
        }

        @JavascriptInterface
        public void openLocationSettings() {
            promptToEnableGpsIfOff(true);
        }

        @JavascriptInterface
        public String getLastKnownLocation() {
            if (!hasLocationPermission()) return "";
            if (!MainActivity.this.isGpsEnabled()) {
                promptToEnableGpsIfOff(false);
                return "";
            }
            try {
                LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                if (lm == null) return "";
                Location best = null;
                String[] providers = new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER};
                for (String p : providers) {
                    try {
                        @SuppressLint("MissingPermission")
                        Location loc = lm.getLastKnownLocation(p);
                        if (loc != null && (best == null || loc.getAccuracy() < best.getAccuracy())) {
                            best = loc;
                        }
                    } catch (Exception ignored) {}
                }
                if (best != null) {
                    return "{\"lat\":" + best.getLatitude()
                            + ",\"lng\":" + best.getLongitude()
                            + ",\"accuracy\":" + best.getAccuracy() + "}";
                }
            } catch (Exception ignored) {}
            return "";
        }
    }
}
