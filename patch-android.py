#!/usr/bin/env python3
import os
import re
import glob

# 1. Patch AndroidManifest.xml
manifest_path = "android/app/src/main/AndroidManifest.xml"
with open(manifest_path, "r", encoding="utf-8") as f:
    m = f.read()

perms = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    '<uses-feature android:name="android.hardware.location.gps" android:required="false" />',
]

for tag in perms:
    key_m = re.search(r'android:name="([^"]+)"', tag)
    if key_m and key_m.group(1) not in m:
        m = m.replace("<application", "    " + tag + "\n    <application", 1)

if "android.media.action.IMAGE_CAPTURE" not in m:
    queries_block = (
        '    <queries>\n'
        '        <intent>\n'
        '            <action android:name="android.media.action.IMAGE_CAPTURE" />\n'
        '        </intent>\n'
        '        <intent>\n'
        '            <action android:name="android.intent.action.GET_CONTENT" />\n'
        '            <data android:mimeType="image/*" />\n'
        '        </intent>\n'
        '    </queries>\n'
        '    <application'
    )
    m = m.replace("<application", queries_block, 1)

with open(manifest_path, "w", encoding="utf-8") as f:
    f.write(m)
print("OK: Patched AndroidManifest.xml")

# 2. Add Google Play Services Location (100% FREE)
gradle_path = "android/app/build.gradle"
with open(gradle_path, "r", encoding="utf-8") as f:
    g = f.read()

dep_line = "    implementation 'com.google.android.gms:play-services-location:21.3.0'"
if "play-services-location" not in g:
    g = re.sub(r'(dependencies\s*\{)', r'\1\n' + dep_line, g, count=1)
    with open(gradle_path, "w", encoding="utf-8") as f:
        f.write(g)
    print("OK: Added play-services-location to build.gradle")

# 3. Auto-detect MainActivity.java & inject Native Bridge
matches = glob.glob("android/app/src/main/java/**/MainActivity.java", recursive=True)
if not matches:
    raise RuntimeError("MainActivity.java not found!")

main_act = matches[0]
with open(main_act, "r", encoding="utf-8") as f:
    old_java = f.read()

pkg_m = re.search(r'^package\s+[\w.]+;', old_java, re.MULTILINE)
pkg_line = pkg_m.group(0) if pkg_m else "package com.sakura.drycleaners;"

java_code = r"""__PKG__

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.common.api.ResolvableApiException;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.LocationSettingsRequest;
import com.google.android.gms.location.LocationSettingsResponse;
import com.google.android.gms.location.Priority;
import com.google.android.gms.location.SettingsClient;
import com.google.android.gms.tasks.Task;

public class MainActivity extends BridgeActivity {
    private static final int REQ_LOC_PERM = 4101;
    private static final int REQ_MEDIA_PERM = 4102;
    private static final int REQ_CHECK_GPS_SETTINGS = 4103;
    private volatile double cachedLat = Double.NaN;
    private volatile double cachedLng = Double.NaN;
    private FusedLocationProviderClient fusedClient;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        fusedClient = LocationServices.getFusedLocationProviderClient(this);
        try {
            WebView wv = getBridge().getWebView();
            if (wv != null) {
                wv.addJavascriptInterface(new SakuraNativeBridge(), "SakuraAndroid");
                wv.getSettings().setGeolocationEnabled(true);
            }
        } catch (Exception ignored) {}
    }

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void notifyJsGps(final boolean ok, final Double lat, final Double lng, final String errMsg) {
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv == null) return;
                String latArg = (lat != null && !Double.isNaN(lat)) ? String.valueOf(lat) : "null";
                String lngArg = (lng != null && !Double.isNaN(lng)) ? String.valueOf(lng) : "null";
                String safeErr = errMsg == null ? "" : errMsg.replace("'", "");
                String js = "if(window.__sakuraOnNativeGpsResult){window.__sakuraOnNativeGpsResult("
                    + (ok ? "true" : "false") + "," + latArg + "," + lngArg + ",'" + safeErr + "');}";
                wv.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    private void fetchNativeLocationAndNotify() {
        if (!hasLocationPermission()) {
            notifyJsGps(false, null, null, "Location permission not granted");
            return;
        }
        try {
            fusedClient.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null)
                .addOnSuccessListener(this, (Location loc) -> {
                    if (loc != null) {
                        cachedLat = loc.getLatitude();
                        cachedLng = loc.getLongitude();
                        notifyJsGps(true, cachedLat, cachedLng, "");
                    } else {
                        tryLastKnownOrFallback();
                    }
                })
                .addOnFailureListener(this, e -> tryLastKnownOrFallback());
        } catch (SecurityException se) {
            notifyJsGps(false, null, null, "Location permission denied");
        } catch (Exception ex) {
            notifyJsGps(true, null, null, "");
        }
    }

    private void tryLastKnownOrFallback() {
        try {
            fusedClient.getLastLocation()
                .addOnSuccessListener(this, (Location loc) -> {
                    if (loc != null) {
                        cachedLat = loc.getLatitude();
                        cachedLng = loc.getLongitude();
                        notifyJsGps(true, cachedLat, cachedLng, "");
                    } else {
                        notifyJsGps(true, null, null, "");
                    }
                })
                .addOnFailureListener(this, e -> notifyJsGps(true, null, null, ""));
        } catch (Exception e) {
            notifyJsGps(true, null, null, "");
        }
    }

    private void promptTurnOnDeviceGps() {
        try {
            LocationRequest locReq = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 5000L)
                .setMinUpdateIntervalMillis(2000L)
                .build();
            LocationSettingsRequest settingsReq = new LocationSettingsRequest.Builder()
                .addLocationRequest(locReq)
                .setAlwaysShow(true)
                .build();
            SettingsClient client = LocationServices.getSettingsClient(this);
            Task<LocationSettingsResponse> task = client.checkLocationSettings(settingsReq);

            task.addOnSuccessListener(this, response -> fetchNativeLocationAndNotify());
            task.addOnFailureListener(this, e -> {
                if (e instanceof ResolvableApiException) {
                    try {
                        ResolvableApiException resolvable = (ResolvableApiException) e;
                        resolvable.startResolutionForResult(MainActivity.this, REQ_CHECK_GPS_SETTINGS);
                    } catch (IntentSender.SendIntentException sendEx) {
                        openLocationSettingsFallback();
                    }
                } else {
                    openLocationSettingsFallback();
                }
            });
        } catch (Exception ex) {
            openLocationSettingsFallback();
        }
    }

    private void openLocationSettingsFallback() {
        try {
            startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
        } catch (Exception ignored) {}
        notifyJsGps(false, null, null, "Please enable Location in Settings");
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_LOC_PERM) {
            if (hasLocationPermission()) {
                promptTurnOnDeviceGps();
            } else {
                notifyJsGps(false, null, null, "Location permission denied");
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_CHECK_GPS_SETTINGS) {
            if (resultCode == Activity.RESULT_OK) {
                fetchNativeLocationAndNotify();
            } else {
                notifyJsGps(false, null, null, "GPS turn-on cancelled");
            }
        }
    }

    private class SakuraNativeBridge {
        @JavascriptInterface
        public void ensureGpsAndFetch() {
            runOnUiThread(() -> {
                if (!hasLocationPermission()) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        },
                        REQ_LOC_PERM
                    );
                } else {
                    promptTurnOnDeviceGps();
                }
            });
        }

        @JavascriptInterface
        public void ensureCameraAndGalleryPermissions() {
            runOnUiThread(() -> {
                String galleryPerm = (Build.VERSION.SDK_INT >= 33)
                    ? Manifest.permission.READ_MEDIA_IMAGES
                    : Manifest.permission.READ_EXTERNAL_STORAGE;
                boolean needCam = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED;
                boolean needGal = ContextCompat.checkSelfPermission(MainActivity.this, galleryPerm) != PackageManager.PERMISSION_GRANTED;
                if (needCam || needGal) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{ Manifest.permission.CAMERA, galleryPerm },
                        REQ_MEDIA_PERM
                    );
                }
            });
        }

        @JavascriptInterface
        public String getLastKnownLocation() {
            if (!Double.isNaN(cachedLat) && !Double.isNaN(cachedLng)) {
                return "{\"lat\":" + cachedLat + ",\"lng\":" + cachedLng + ",\"accuracy\":15}";
            }
            return "";
        }
    }
}
"""

with open(main_act, "w", encoding="utf-8") as f:
    f.write(java_code.replace("__PKG__", pkg_line))
print("OK: Injected Blinkit-style GPS + Camera/Gallery bridge into:", main_act)

