#!/usr/bin/env python3
"""
Sakura Dry Cleaners — Android Native & Play Store Patcher (v19)
1. Patches AndroidManifest.xml (Location, Camera, Gallery, POST_NOTIFICATIONS, VIBRATE, <queries>)
2. Adds free Google Play Services Location (play-services-location:21.3.0) in android/app/build.gradle
3. Auto-increments versionCode & versionName for Google Play Store uploads
4. Optional Play Store Release Keystore signing via GitHub Secrets
5. Injects into MainActivity.java:
   - Native Android Single-Beep High-Priority Notifications (NotificationChannel + NotificationCompat)
   - Android 13+ POST_NOTIFICATIONS runtime permission
   - Tap-to-Open Deep Linking into exact Order / Customer Details (onCreate + onNewIntent)
   - Native Background Firebase Notification Poller (works even when minimized/screen locked!)
   - Blinkit-style GPS Auto-ON popup + Camera/Gallery permissions
"""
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
    '<uses-permission android:name="android.permission.VIBRATE" />',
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

# 2. Patch android/app/build.gradle
gradle_path = "android/app/build.gradle"
with open(gradle_path, "r", encoding="utf-8") as f:
    g = f.read()

dep_line = "    implementation 'com.google.android.gms:play-services-location:21.3.0'"
if "play-services-location" not in g:
    g = re.sub(r'(dependencies\s*\{)', r'\1\n' + dep_line, g, count=1)
    print("OK: Added play-services-location to build.gradle")

run_num_raw = os.environ.get("GITHUB_RUN_NUMBER", "1")
try:
    run_num = max(1, int(run_num_raw))
except ValueError:
    run_num = 1
ver_code = 40 + run_num
ver_name = f"2.0.{run_num}"

if re.search(r'versionCode\s+\d+', g):
    g = re.sub(r'versionCode\s+\d+', f'versionCode {ver_code}', g, count=1)
if re.search(r'versionName\s+"[^"]*"', g):
    g = re.sub(r'versionName\s+"[^"]*"', f'versionName "{ver_name}"', g, count=1)
print(f"OK: Set Android versionCode={ver_code}, versionName={ver_name}")

ks_path = os.environ.get("SAKURA_KEYSTORE_PATH", "").strip()
ks_pass = os.environ.get("SAKURA_KEYSTORE_PASS", "").strip()
ks_alias = os.environ.get("SAKURA_KEY_ALIAS", "").strip()
ks_key_pass = os.environ.get("SAKURA_KEY_PASS", "").strip()

if ks_path and os.path.exists(ks_path) and ks_pass and ks_alias and ks_key_pass and "signingConfigs" not in g:
    signing_block = """
    signingConfigs {
        release {
            storeFile file(System.getenv("SAKURA_KEYSTORE_PATH"))
            storePassword System.getenv("SAKURA_KEYSTORE_PASS")
            keyAlias System.getenv("SAKURA_KEY_ALIAS")
            keyPassword System.getenv("SAKURA_KEY_PASS")
        }
    }
"""
    g = re.sub(r'(buildTypes\s*\{)', signing_block + r'    \1', g, count=1)
    g = re.sub(r'(release\s*\{)', r'\1\n            signingConfig signingConfigs.release', g, count=1)
    print("OK: Configured Play Store Release Signing in build.gradle")
else:
    print("INFO: No Release Keystore secrets provided; building standard unsigned release AAB + debug APK.")

with open(gradle_path, "w", encoding="utf-8") as f:
    f.write(g)

# 3. Auto-detect MainActivity.java & inject Native Notifications + Background Poller + GPS + Camera Bridge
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
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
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
import org.json.JSONObject;
import android.database.Cursor;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class MainActivity extends BridgeActivity {
    private static final int REQ_LOC_PERM = 4101;
    private static final int REQ_MEDIA_PERM = 4102;
    private static final int REQ_CHECK_GPS_SETTINGS = 4103;
    private static final int REQ_NOTIF_PERM = 4104;
    private static final int REQ_PICK_EXCEL = 4105;

    private static final String NOTIF_CHANNEL_ID = "sakura_order_alerts_v1";
    private static final String PREFS_NAME = "sakura_native_notif_prefs";
    private static final String EXTRA_NOTIF_ROLE = "sakura_notif_role";
    private static final String EXTRA_NOTIF_ORDER_ID = "sakura_notif_order_id";

    private volatile double cachedLat = Double.NaN;
    private volatile double cachedLng = Double.NaN;
    private volatile String pendingTapRole = "";
    private volatile String pendingTapOrderId = "";
    private volatile boolean permRequestInFlight = false;
    private volatile boolean pendingNotifPermQueued = false;
    private FusedLocationProviderClient fusedClient;
    private ScheduledExecutorService bgPoller;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        fusedClient = LocationServices.getFusedLocationProviderClient(this);
        createSakuraNotificationChannel();
        captureNotificationIntent(getIntent());
        try {
            WebView wv = getBridge().getWebView();
            if (wv != null) {
                wv.addJavascriptInterface(new SakuraNativeBridge(), "SakuraAndroid");
                wv.getSettings().setGeolocationEnabled(true);
            }
        } catch (Exception ignored) {}
        startBackgroundNotificationPoller();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureNotificationIntent(intent);
        dispatchPendingNotifTapToJs();
    }

    @Override
    public void onResume() {
        super.onResume();
        notifyJsNotifPermission(hasNotificationPermissionInternal());
    }

    private boolean hasNotificationPermissionInternal() {
        try {
            boolean enabled = NotificationManagerCompat.from(this).areNotificationsEnabled();
            if (Build.VERSION.SDK_INT >= 33) {
                boolean perm = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
                return perm && enabled;
            }
            return enabled;
        } catch (Exception e) {
            return true;
        }
    }

    private void notifyJsNotifPermission(final boolean granted) {
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv == null) return;
                String js = "if(window.__sakuraOnNotifPermChanged){window.__sakuraOnNotifPermChanged(" + (granted ? "true" : "false") + ");}";
                wv.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    private void openAppNotificationSettingsInternal() {
        try {
            Intent intent = new Intent();
            if (Build.VERSION.SDK_INT >= 26) {
                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            } else {
                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", getPackageName(), null));
            }
            startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                fallback.setData(Uri.fromParts("package", getPackageName(), null));
                startActivity(fallback);
            } catch (Exception ignored) {}
        }
    }

    private void launchExcelDocumentPicker() {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "application/vnd.ms-excel",
                "text/csv",
                "text/comma-separated-values",
                "text/tab-separated-values",
                "application/octet-stream"
            });
            startActivityForResult(intent, REQ_PICK_EXCEL);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                fallback.addCategory(Intent.CATEGORY_OPENABLE);
                fallback.setType("*/*");
                startActivityForResult(fallback, REQ_PICK_EXCEL);
            } catch (Exception ex) {
                notifyJsExcelPicked("", "", "Could not open file manager.");
            }
        }
    }

    private String queryFileNameFromUri(Uri uri) {
        if (uri == null) return "Product_Master_Data.xlsx";
        Cursor cursor = null;
        try {
            cursor = getContentResolver().query(uri, null, null, null, null);
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String n = cursor.getString(idx);
                    if (n != null && !n.trim().isEmpty()) return n.trim();
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) { try { cursor.close(); } catch (Exception ignored) {} }
        }
        String last = uri.getLastPathSegment();
        return (last != null && !last.trim().isEmpty()) ? last.trim() : "Product_Master_Data.xlsx";
    }

    private void notifyJsExcelPicked(final String fileName, final String base64Data, final String errMsg) {
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv == null) return;
                String safeName = (fileName == null ? "" : fileName).replace("\\", "\\\\").replace("'", "\\'");
                String safeErr = (errMsg == null ? "" : errMsg).replace("\\", "\\\\").replace("'", "\\'");
                String safeB64 = (base64Data == null ? "" : base64Data).replace("\n", "").replace("\r", "");
                String js = "if(window.__sakuraOnNativeExcelPicked){window.__sakuraOnNativeExcelPicked('"
                    + safeName + "','" + safeB64 + "','" + safeErr + "');}";
                wv.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    private void handlePickedExcelUri(final Uri uri) {
        if (uri == null) {
            notifyJsExcelPicked("", "", "No file selected.");
            return;
        }
        new Thread(() -> {
            InputStream is = null;
            try {
                String fname = queryFileNameFromUri(uri);
                is = getContentResolver().openInputStream(uri);
                if (is == null) {
                    notifyJsExcelPicked(fname, "", "Could not open selected Excel file.");
                    return;
                }
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int len;
                while ((len = is.read(buf)) != -1) {
                    bos.write(buf, 0, len);
                    if (bos.size() > 12 * 1024 * 1024) {
                        notifyJsExcelPicked(fname, "", "Excel file is too large (max 12 MB).");
                        return;
                    }
                }
                String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                notifyJsExcelPicked(fname, b64, "");
            } catch (Exception e) {
                notifyJsExcelPicked("", "", "Could not read selected Excel file.");
            } finally {
                if (is != null) { try { is.close(); } catch (Exception ignored) {} }
            }
        }).start();
    }

    @Override
    public void onDestroy() {
        try {
            if (bgPoller != null) bgPoller.shutdownNow();
        } catch (Exception ignored) {}
        super.onDestroy();
    }

    private void createSakuraNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                NotificationChannel ch = new NotificationChannel(
                    NOTIF_CHANNEL_ID,
                    "Sakura Order & Delivery Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ch.setDescription("Single-beep order status, pickup, handover and rider arrival notifications.");
                ch.enableVibration(true);
                ch.setVibrationPattern(new long[]{0, 180});
                Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                AudioAttributes aa = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                ch.setSound(soundUri, aa);
                nm.createNotificationChannel(ch);
            } catch (Exception ignored) {}
        }
    }

    private void captureNotificationIntent(Intent intent) {
        if (intent == null) return;
        try {
            String role = intent.getStringExtra(EXTRA_NOTIF_ROLE);
            String oid = intent.getStringExtra(EXTRA_NOTIF_ORDER_ID);
            if (role != null && !role.trim().isEmpty()) {
                pendingTapRole = role.trim();
                pendingTapOrderId = (oid != null) ? oid.trim() : "";
            }
        } catch (Exception ignored) {}
    }

    private void dispatchPendingNotifTapToJs() {
        final String role = pendingTapRole;
        final String oid = pendingTapOrderId;
        if (role == null || role.isEmpty()) return;
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv == null) return;
                String safeRole = role.replace("'", "");
                String safeOid = (oid == null ? "" : oid).replace("'", "");
                String js = "if(window.__sakuraOnNotificationTap){window.__sakuraOnNotificationTap('"
                    + safeRole + "','" + safeOid + "');}";
                wv.evaluateJavascript(js, null);
                pendingTapRole = "";
                pendingTapOrderId = "";
            } catch (Exception ignored) {}
        });
    }

    private synchronized boolean isNotifIdSeenNative(String notifId) {
        if (notifId == null || notifId.isEmpty()) return true;
        try {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            Set<String> set = sp.getStringSet("seen_ids", new HashSet<>());
            return set != null && set.contains(notifId);
        } catch (Exception e) {
            return false;
        }
    }

    private synchronized void markNotifIdSeenNative(String notifId) {
        if (notifId == null || notifId.isEmpty()) return;
        try {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            Set<String> prev = sp.getStringSet("seen_ids", new HashSet<>());
            Set<String> next = new HashSet<>();
            if (prev != null) next.addAll(prev);
            next.add(notifId);
            if (next.size() > 300) {
                Iterator<String> it = next.iterator();
                while (next.size() > 240 && it.hasNext()) {
                    it.next();
                    it.remove();
                }
            }
            sp.edit().putStringSet("seen_ids", next).apply();
        } catch (Exception ignored) {}
    }

    private String normalizePhone10(String raw) {
        if (raw == null) return "";
        String d = raw.replaceAll("\\D", "");
        if (d.length() == 12 && d.startsWith("91")) d = d.substring(2);
        if (d.length() == 11 && d.startsWith("0")) d = d.substring(1);
        return d;
    }

    private long parseIsoToMillis(String iso) {
        if (iso == null || iso.isEmpty()) return 0L;
        try {
            String cleaned = iso.replace("Z", "+0000");
            if (cleaned.contains(".")) {
                int dot = cleaned.indexOf('.');
                int tz = cleaned.indexOf('+', dot);
                if (tz == -1) tz = cleaned.indexOf('-', dot);
                if (tz > dot) {
                    cleaned = cleaned.substring(0, dot) + cleaned.substring(tz);
                }
            }
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", Locale.US);
            sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
            return sdf.parse(cleaned).getTime();
        } catch (Exception e) {
            return System.currentTimeMillis();
        }
    }

    private void postSingleBeepNotification(String title, String body, String notifId, String targetRole, String orderId) {
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        try {
            createSakuraNotificationChannel();
            Intent tapIntent = new Intent(this, MainActivity.class);
            tapIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            tapIntent.putExtra(EXTRA_NOTIF_ROLE, targetRole == null ? "" : targetRole);
            tapIntent.putExtra(EXTRA_NOTIF_ORDER_ID, orderId == null ? "" : orderId);

            int reqCode = (notifId != null ? notifId.hashCode() : (int) System.currentTimeMillis()) & 0x7FFFFFFF;
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) piFlags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(this, reqCode, tapIntent, piFlags);

            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            int smallIcon = getApplicationInfo().icon != 0 ? getApplicationInfo().icon : android.R.drawable.ic_dialog_info;

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, NOTIF_CHANNEL_ID)
                .setSmallIcon(smallIcon)
                .setContentTitle(title == null ? "Sakura Dry Cleaners" : title)
                .setContentText(body == null ? "" : body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body == null ? "" : body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setSound(soundUri)
                .setVibrate(new long[]{0, 180})
                .setOnlyAlertOnce(true)
                .setAutoCancel(true)
                .setContentIntent(pi);

            NotificationManagerCompat.from(this).notify(reqCode, builder.build());
        } catch (Exception ignored) {}
    }

    private void startBackgroundNotificationPoller() {
        try {
            if (bgPoller != null && !bgPoller.isShutdown()) return;
            bgPoller = Executors.newSingleThreadScheduledExecutor();
            bgPoller.scheduleWithFixedDelay(this::pollFirebaseNotificationsNative, 10, 10, TimeUnit.SECONDS);
        } catch (Exception ignored) {}
    }

    private void pollFirebaseNotificationsNative() {
        HttpURLConnection conn = null;
        try {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String fbBase = sp.getString("fb_url", "").trim();
            String fbAuth = sp.getString("fb_auth", "").trim();
            String activeRole = sp.getString("active_role", "").trim().toLowerCase(Locale.US);
            String custPhone = normalizePhone10(sp.getString("cust_phone", ""));
            String myDevId = sp.getString("device_id", "").trim();

            if (fbBase.isEmpty() || activeRole.isEmpty()) return;
            if (fbBase.endsWith("/")) fbBase = fbBase.substring(0, fbBase.length() - 1);
            String urlStr = fbBase + "/sakura/notifications.json";
            if (!fbAuth.isEmpty()) {
                urlStr += "?auth=" + URLEncoder.encode(fbAuth, "UTF-8");
            }

            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            if (conn.getResponseCode() != 200) return;

            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();

            String bodyStr = sb.toString().trim();
            if (bodyStr.isEmpty() || "null".equals(bodyStr) || bodyStr.charAt(0) != '{') return;

            JSONObject root = new JSONObject(bodyStr);
            long nowMs = System.currentTimeMillis();
            boolean seeded = sp.getBoolean("native_seeded", false);

            Iterator<String> keys = root.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                JSONObject n = root.optJSONObject(k);
                if (n == null) continue;
                String id = n.optString("id", k);
                if (id.isEmpty() || isNotifIdSeenNative(id)) continue;

                long createdMs = parseIsoToMillis(n.optString("createdAt", ""));
                long ageMs = nowMs - createdMs;
                if ((!seeded && ageMs > 120000L) || ageMs > 20L * 60L * 1000L) {
                    markNotifIdSeenNative(id);
                    continue;
                }

                String senderDev = n.optString("senderDeviceId", "");
                if (!myDevId.isEmpty() && myDevId.equals(senderDev)) {
                    markNotifIdSeenNative(id);
                    continue;
                }

                String tRole = n.optString("targetRole", "").trim().toLowerCase(Locale.US);
                if (!tRole.equals(activeRole) && !"all".equals(tRole)) continue;

                if ("customer".equals(activeRole)) {
                    String tPhone = normalizePhone10(n.optString("targetPhone", ""));
                    if (custPhone.isEmpty() || tPhone.isEmpty() || !custPhone.equals(tPhone)) continue;
                }

                markNotifIdSeenNative(id);
                postSingleBeepNotification(
                    n.optString("title", "Sakura Dry Cleaners"),
                    n.optString("body", ""),
                    id,
                    tRole,
                    n.optString("orderId", "")
                );
            }

            if (!seeded) {
                sp.edit().putBoolean("native_seeded", true).apply();
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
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

    private void maybeRequestQueuedNotificationPerm() {
        if (!pendingNotifPermQueued || permRequestInFlight) return;
        pendingNotifPermQueued = false;
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                permRequestInFlight = true;
                ActivityCompat.requestPermissions(
                    MainActivity.this,
                    new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                    REQ_NOTIF_PERM
                );
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        permRequestInFlight = false;
        if (requestCode == REQ_LOC_PERM) {
            if (hasLocationPermission()) {
                promptTurnOnDeviceGps();
            } else {
                notifyJsGps(false, null, null, "Location permission denied");
                maybeRequestQueuedNotificationPerm();
            }
        } else if (requestCode == REQ_MEDIA_PERM) {
            maybeRequestQueuedNotificationPerm();
        } else if (requestCode == REQ_NOTIF_PERM) {
            notifyJsNotifPermission(hasNotificationPermissionInternal());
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
            maybeRequestQueuedNotificationPerm();
        } else if (requestCode == REQ_PICK_EXCEL) {
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                handlePickedExcelUri(data.getData());
            }
        }
    }

    private class SakuraNativeBridge {
        @JavascriptInterface
        public void pickExcelFile() {
            runOnUiThread(() -> launchExcelDocumentPicker());
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            return hasNotificationPermissionInternal();
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(() -> openAppNotificationSettingsInternal());
        }

        @JavascriptInterface
        public void requestNotificationPermissionPrompt() {
            runOnUiThread(() -> {
                createSakuraNotificationChannel();
                if (hasNotificationPermissionInternal()) {
                    notifyJsNotifPermission(true);
                    return;
                }
                if (Build.VERSION.SDK_INT >= 33) {
                    SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                    int askedCount = sp.getInt("notif_asked_count", 0);
                    boolean showRat = ActivityCompat.shouldShowRequestPermissionRationale(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS);
                    if (askedCount >= 1 && !showRat) {
                        openAppNotificationSettingsInternal();
                        return;
                    }
                    sp.edit().putInt("notif_asked_count", askedCount + 1).apply();
                    permRequestInFlight = true;
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                        REQ_NOTIF_PERM
                    );
                } else {
                    openAppNotificationSettingsInternal();
                }
            });
        }

        @JavascriptInterface
        public void ensureNotificationPermission() {
            runOnUiThread(() -> {
                createSakuraNotificationChannel();
                if (Build.VERSION.SDK_INT >= 33) {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        if (permRequestInFlight) {
                            pendingNotifPermQueued = true;
                        } else {
                            permRequestInFlight = true;
                            ActivityCompat.requestPermissions(
                                MainActivity.this,
                                new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                                REQ_NOTIF_PERM
                            );
                        }
                    }
                }
            });
        }

        @JavascriptInterface
        public void configureNotificationSync(String fbUrl, String fbAuth, String activeRole, String custPhone, String deviceId) {
            try {
                SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                sp.edit()
                    .putString("fb_url", fbUrl == null ? "" : fbUrl)
                    .putString("fb_auth", fbAuth == null ? "" : fbAuth)
                    .putString("active_role", activeRole == null ? "" : activeRole)
                    .putString("cust_phone", custPhone == null ? "" : custPhone)
                    .putString("device_id", deviceId == null ? "" : deviceId)
                    .apply();
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void showNativeNotification(String title, String body, String notifId, String targetRole, String orderId) {
            markNotifIdSeenNative(notifId);
            postSingleBeepNotification(title, body, notifId, targetRole, orderId);
        }

        @JavascriptInterface
        public void markNotificationSeen(String notifId) {
            markNotifIdSeenNative(notifId);
        }

        @JavascriptInterface
        public boolean isNotificationSeen(String notifId) {
            return isNotifIdSeenNative(notifId);
        }

        @JavascriptInterface
        public String consumePendingNotificationTap() {
            if (pendingTapRole != null && !pendingTapRole.isEmpty()) {
                String res = pendingTapRole + "|" + (pendingTapOrderId == null ? "" : pendingTapOrderId);
                pendingTapRole = "";
                pendingTapOrderId = "";
                return res;
            }
            return "";
        }

        @JavascriptInterface
        public void ensureGpsAndFetch() {
            runOnUiThread(() -> {
                if (!hasLocationPermission()) {
                    permRequestInFlight = true;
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
                    permRequestInFlight = true;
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
print("OK: Injected Native Single-Beep Notifications + Background Poller + GPS + Camera bridge into:", main_act)
