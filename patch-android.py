#!/usr/bin/env python3
"""
Sakura Dry Cleaners — Android Native & Play Store Patcher (v23.30)
- Direct Native Android OS Location & Notification dialogs (NO in-app popup nag)
- Blocked Permission -> Direct Android App Settings / Notification Settings jump
- Background Doze/Boot Watchdog Receiver (SakuraNotifReceiver) with:
  * 30-day event-level dedupe (role|orderId|eventType) -> ZERO spam / repeat alerts
  * US English Customer notification normalization (Order Confirmed / Rider Assigned / Delivered)
  * Proper Rider event filtering (new_pickup / emp_done) & Customer feedback_request filtering
- Blinkit-style GPS Auto-ON + Mock-GPS spoof blocker + Native Excel Picker + Crash-Safe Auto-OTA
"""
import os
import re
import glob
import json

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
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />',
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
        '        <intent>\n'
        '            <action android:name="android.intent.action.OPEN_DOCUMENT" />\n'
        '            <data android:mimeType="*/*" />\n'
        '        </intent>\n'
        '        <intent>\n'
        '            <action android:name="android.intent.action.GET_CONTENT" />\n'
        '            <data android:mimeType="*/*" />\n'
        '        </intent>\n'
        '    </queries>\n'
        '    <application'
    )
    m = m.replace("<application", queries_block, 1)

if "SakuraNotifService" not in m:
    bg_components = (
        '        <service\n'
        '            android:name=".SakuraNotifService"\n'
        '            android:enabled="true"\n'
        '            android:exported="false" />\n'
        '        <receiver\n'
        '            android:name=".SakuraNotifReceiver"\n'
        '            android:enabled="true"\n'
        '            android:exported="false">\n'
        '            <intent-filter>\n'
        '                <action android:name="android.intent.action.BOOT_COMPLETED" />\n'
        '                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />\n'
        '                <action android:name="com.sakura.drycleaners.ACTION_POLL_NOTIFS" />\n'
        '            </intent-filter>\n'
        '        </receiver>\n'
        '    </application>'
    )
    m = m.replace("</application>", bg_components, 1)

# Play Store security hardening: disable auto-backup & cleartext HTTP
m = re.sub(r'android:allowBackup="true"', 'android:allowBackup="false"', m)
if 'android:allowBackup=' not in m:
    m = m.replace('<application', '<application android:allowBackup="false"', 1)
m = re.sub(r'android:usesCleartextTraffic="true"', 'android:usesCleartextTraffic="false"', m)

# Ensure Android 11+ <queries> includes smsto, tel, and https for 1-click WA / SMS / Call / Google Review
extra_queries = (
    '        <intent>\n'
    '            <action android:name="android.intent.action.SENDTO" />\n'
    '            <data android:scheme="smsto" />\n'
    '        </intent>\n'
    '        <intent>\n'
    '            <action android:name="android.intent.action.SENDTO" />\n'
    '            <data android:scheme="sms" />\n'
    '        </intent>\n'
    '        <intent>\n'
    '            <action android:name="android.intent.action.DIAL" />\n'
    '            <data android:scheme="tel" />\n'
    '        </intent>\n'
    '        <intent>\n'
    '            <action android:name="android.intent.action.VIEW" />\n'
    '            <data android:scheme="https" />\n'
    '        </intent>\n'
)
if 'android:scheme="smsto"' not in m:
    if '</queries>' in m:
        m = m.replace('</queries>', extra_queries + '    </queries>', 1)
    else:
        m = m.replace('<application', '    <queries>\n' + extra_queries + '    </queries>\n    <application', 1)

# Create res/xml/shortcuts.xml for Home Screen Long-Press Quick Shortcuts
res_xml_dir = "android/app/src/main/res/xml"
os.makedirs(res_xml_dir, exist_ok=True)
app_pkg_for_shortcuts = "com.sakuradrycleaners.app"
try:
    with open("capacitor.config.json", "r", encoding="utf-8") as cf:
        app_pkg_for_shortcuts = json.loads(cf.read()).get("appId") or app_pkg_for_shortcuts
except Exception:
    pass

res_val_dir = "android/app/src/main/res/values"
os.makedirs(res_val_dir, exist_ok=True)
with open(os.path.join(res_val_dir, "sakura_shortcuts_strings.xml"), "w", encoding="utf-8") as sf:
    sf.write(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <string name="shortcut_instant_short">Instant Pickup</string>\n'
        '    <string name="shortcut_instant_long">Book Instant Pickup</string>\n'
        '    <string name="shortcut_orders_short">Track Order</string>\n'
        '    <string name="shortcut_orders_long">Track My Orders</string>\n'
        '</resources>\n'
    )

with open(os.path.join(res_xml_dir, "shortcuts.xml"), "w", encoding="utf-8") as scf:
    scf.write(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <shortcut\n'
        '        android:shortcutId="sakura_instant_pickup"\n'
        '        android:enabled="true"\n'
        '        android:icon="@mipmap/ic_launcher"\n'
        '        android:shortcutShortLabel="@string/shortcut_instant_short"\n'
        '        android:shortcutLongLabel="@string/shortcut_instant_long">\n'
        '        <intent\n'
        '            android:action="android.intent.action.VIEW"\n'
        f'            android:targetPackage="{app_pkg_for_shortcuts}"\n'
        f'            android:targetClass="{app_pkg_for_shortcuts}.MainActivity">\n'
        '            <extra android:name="sakura_shortcut" android:value="instant" />\n'
        '        </intent>\n'
        '    </shortcut>\n'
        '    <shortcut\n'
        '        android:shortcutId="sakura_track_orders"\n'
        '        android:enabled="true"\n'
        '        android:icon="@mipmap/ic_launcher"\n'
        '        android:shortcutShortLabel="@string/shortcut_orders_short"\n'
        '        android:shortcutLongLabel="@string/shortcut_orders_long">\n'
        '        <intent\n'
        '            android:action="android.intent.action.VIEW"\n'
        f'            android:targetPackage="{app_pkg_for_shortcuts}"\n'
        f'            android:targetClass="{app_pkg_for_shortcuts}.MainActivity">\n'
        '            <extra android:name="sakura_shortcut" android:value="orders" />\n'
        '        </intent>\n'
        '    </shortcut>\n'
        '</shortcuts>\n'
    )

# Dynamic Light / Dark Home Screen Launcher Icon via activity-alias (Android 12+ exported="true")
if "MainActivityDark" not in m and "MainActivity" in m:
    launcher_filter_pat = re.compile(
        r'<intent-filter>\s*<action\s+android:name="android\.intent\.action\.MAIN"\s*/>\s*<category\s+android:name="android\.intent\.category\.LAUNCHER"\s*/>\s*</intent-filter>',
        re.S
    )
    if launcher_filter_pat.search(m):
        m = launcher_filter_pat.sub('', m, count=1)
        aliases_block = (
            '        <activity-alias\n'
            '            android:name=".MainActivityLight"\n'
            '            android:targetActivity=".MainActivity"\n'
            '            android:enabled="true"\n'
            '            android:exported="true"\n'
            '            android:icon="@mipmap/ic_launcher"\n'
            '            android:roundIcon="@mipmap/ic_launcher_round"\n'
            '            android:label="@string/app_name">\n'
            '            <intent-filter>\n'
            '                <action android:name="android.intent.action.MAIN" />\n'
            '                <category android:name="android.intent.category.LAUNCHER" />\n'
            '            </intent-filter>\n'
            '            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />\n'
            '        </activity-alias>\n'
            '        <activity-alias\n'
            '            android:name=".MainActivityDark"\n'
            '            android:targetActivity=".MainActivity"\n'
            '            android:enabled="false"\n'
            '            android:exported="true"\n'
            '            android:icon="@mipmap/ic_launcher_dark"\n'
            '            android:roundIcon="@mipmap/ic_launcher_dark_round"\n'
            '            android:label="@string/app_name">\n'
            '            <intent-filter>\n'
            '                <action android:name="android.intent.action.MAIN" />\n'
            '                <category android:name="android.intent.category.LAUNCHER" />\n'
            '            </intent-filter>\n'
            '            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />\n'
            '        </activity-alias>\n'
            '    </application>'
        )
        m = m.replace("</application>", aliases_block, 1)
        print("OK: Added Light/Dark launcher activity-alias & Home Screen Shortcuts")

with open(manifest_path, "w", encoding="utf-8") as f:
    f.write(m)
print("OK: Patched AndroidManifest.xml with Boot/Alarm Watchdog Receiver")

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
ver_code = 70 + run_num
ver_name = f"2.3.{run_num}"
bundled_ota_ver = run_num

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
    g = re.sub(r'(buildTypes\s*\{[\s\S]*?release\s*\{)', r'\1\n            signingConfig signingConfigs.release', g, count=1)
    g = re.sub(r'(buildTypes\s*\{)', signing_block + r'    \1', g, count=1)
    print("OK: Configured Play Store Release Signing in build.gradle")
else:
    print("INFO: No Release Keystore secrets provided; building standard unsigned release AAB + debug APK.")

with open(gradle_path, "w", encoding="utf-8") as f:
    f.write(g)

# 3. Locate MainActivity.java package folder
matches = glob.glob("android/app/src/main/java/**/MainActivity.java", recursive=True)
if not matches:
    raise RuntimeError("MainActivity.java not found!")

main_act = matches[0]
pkg_dir = os.path.dirname(main_act)
with open(main_act, "r", encoding="utf-8") as f:
    old_java = f.read()

pkg_m = re.search(r'^package\s+[\w.]+;', old_java, re.MULTILINE)
pkg_line = pkg_m.group(0) if pkg_m else "package com.sakura.drycleaners;"

helper_java = r"""__PKG__

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;
import java.io.BufferedReader;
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

public class SakuraNotificationHelper {
    public static final String NOTIF_CHANNEL_ID = "sakura_order_alerts_v1";
    public static final String BG_CHANNEL_ID = "sakura_bg_listener_v1";
    public static final int BG_SERVICE_NOTIF_ID = 9091;
    public static final String PREFS_NAME = "sakura_native_notif_prefs";
    public static final String EXTRA_NOTIF_ROLE = "sakura_notif_role";
    public static final String EXTRA_NOTIF_ORDER_ID = "sakura_notif_order_id";
    public static final String ACTION_POLL_NOTIFS = "com.sakura.drycleaners.ACTION_POLL_NOTIFS";
    private static final long EVENT_DEDUPE_TTL_MS = 30L * 24L * 3600L * 1000L;

    public static void createChannels(Context ctx) {
        if (ctx == null || Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            NotificationChannel alertCh = new NotificationChannel(
                NOTIF_CHANNEL_ID,
                "Sakura Order & Delivery Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            alertCh.setDescription("Single-beep order status, pickup, handover and rider arrival alerts.");
            alertCh.enableVibration(true);
            alertCh.setVibrationPattern(new long[]{0, 180});
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes aa = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            alertCh.setSound(soundUri, aa);
            nm.createNotificationChannel(alertCh);

            try {
                nm.deleteNotificationChannel(BG_CHANNEL_ID);
            } catch (Exception ignored) {}
        } catch (Exception ignored) {}
    }

    public static boolean hasNotificationPermission(Context ctx) {
        if (ctx == null) return false;
        try {
            boolean enabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
            if (Build.VERSION.SDK_INT >= 33) {
                boolean perm = ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
                return perm && enabled;
            }
            return enabled;
        } catch (Exception e) {
            return true;
        }
    }

    public static synchronized boolean isNotifIdSeen(Context ctx, String notifId) {
        if (ctx == null || notifId == null || notifId.isEmpty()) return true;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            Set<String> set = sp.getStringSet("seen_ids", new HashSet<>());
            return set != null && set.contains(notifId);
        } catch (Exception e) {
            return false;
        }
    }

    public static synchronized void markNotifIdSeen(Context ctx, String notifId) {
        if (ctx == null || notifId == null || notifId.isEmpty()) return;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            Set<String> prev = sp.getStringSet("seen_ids", new HashSet<>());
            Set<String> next = new HashSet<>();
            if (prev != null) next.addAll(prev);
            next.add(notifId);
            if (next.size() > 350) {
                Iterator<String> it = next.iterator();
                while (next.size() > 260 && it.hasNext()) {
                    it.next();
                    it.remove();
                }
            }
            sp.edit().putStringSet("seen_ids", next).apply();
        } catch (Exception ignored) {}
    }

    private static String normalizeEventType(String rawEvent, String title, String body) {
        String ev = rawEvent == null ? "" : rawEvent.trim().toLowerCase(Locale.US);
        if (!ev.isEmpty()) return ev;
        String comb = ((title == null ? "" : title) + " " + (body == null ? "" : body)).toLowerCase(Locale.US);
        if (comb.contains("order confirmed") || comb.contains("upholstery booking") || comb.contains("order placed")) return "order_placed";
        if (comb.contains("rider assigned") || comb.contains("rider appointed") || comb.contains("on the way for pickup")) return "rider_appointed";
        if (comb.contains("delivered")) return "delivered";
        if (comb.contains("ready for delivery")) return "ready_delivery";
        if (comb.contains("bill ready") || comb.contains("bill updated")) return "bill_updated";
        if (comb.contains("cancel")) return "order_cancelled";
        return "";
    }

    private static synchronized boolean isEventRecentlyFired(Context ctx, String role, String orderId, String eventType) {
        if (ctx == null || eventType == null || eventType.isEmpty()) return false;
        try {
            String key = (role == null ? "" : role) + "|" + (orderId == null || orderId.isEmpty() ? "__global__" : orderId) + "|" + eventType;
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject map = new JSONObject(sp.getString("seen_event_map", "{}"));
            long ts = map.optLong(key, 0L);
            return ts > 0L && (System.currentTimeMillis() - ts) < EVENT_DEDUPE_TTL_MS;
        } catch (Exception e) {
            return false;
        }
    }

    private static synchronized void markEventFired(Context ctx, String role, String orderId, String eventType) {
        if (ctx == null || eventType == null || eventType.isEmpty()) return;
        try {
            String key = (role == null ? "" : role) + "|" + (orderId == null || orderId.isEmpty() ? "__global__" : orderId) + "|" + eventType;
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject map = new JSONObject(sp.getString("seen_event_map", "{}"));
            long now = System.currentTimeMillis();
            map.put(key, now);
            if (map.length() > 300) {
                JSONObject pruned = new JSONObject();
                Iterator<String> it = map.keys();
                while (it.hasNext()) {
                    String k = it.next();
                    long v = map.optLong(k, 0L);
                    if (v > 0L && (now - v) < EVENT_DEDUPE_TTL_MS) pruned.put(k, v);
                }
                map = pruned;
            }
            sp.edit().putString("seen_event_map", map.toString()).apply();
        } catch (Exception ignored) {}
    }

    public static String normalizePhone10(String raw) {
        if (raw == null) return "";
        String d = raw.replaceAll("\\D", "");
        if (d.length() == 12 && d.startsWith("91")) d = d.substring(2);
        if (d.length() == 11 && d.startsWith("0")) d = d.substring(1);
        return d;
    }

    public static long parseIsoToMillis(String iso) {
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

    public static Notification buildSilentForegroundNotification(Context ctx) {
        return null;
    }

    public static void postSingleBeepNotification(Context ctx, String title, String body, String notifId, String targetRole, String orderId) {
        if (ctx == null) return;
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        try {
            createChannels(ctx);
            Intent tapIntent = new Intent(ctx, MainActivity.class);
            tapIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            tapIntent.putExtra(EXTRA_NOTIF_ROLE, targetRole == null ? "" : targetRole);
            tapIntent.putExtra(EXTRA_NOTIF_ORDER_ID, orderId == null ? "" : orderId);

            int reqCode = (notifId != null ? notifId.hashCode() : (int) System.currentTimeMillis()) & 0x7FFFFFFF;
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) piFlags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(ctx, reqCode, tapIntent, piFlags);

            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            int smallIcon = ctx.getApplicationInfo().icon != 0 ? ctx.getApplicationInfo().icon : android.R.drawable.ic_dialog_info;

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, NOTIF_CHANNEL_ID)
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

            NotificationManagerCompat.from(ctx).notify(reqCode, builder.build());
        } catch (Exception ignored) {}
    }

    public static void pollFirebaseOnce(Context ctx) {
        if (ctx == null) return;
        HttpURLConnection conn = null;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String fbBase = sp.getString("fb_url", "").trim();
            String fbAuth = sp.getString("fb_auth", "").trim();
            String activeRole = sp.getString("active_role", "").trim().toLowerCase(Locale.US);
            String custPhone = normalizePhone10(sp.getString("cust_phone", ""));
            String myDevId = sp.getString("device_id", "").trim();

            if (fbBase.isEmpty() || activeRole.isEmpty()) return;
            while (fbBase.endsWith("/")) fbBase = fbBase.substring(0, fbBase.length() - 1);
            String urlStr = fbBase.endsWith("/sakura")
                ? (fbBase + "/notifications.json")
                : (fbBase + "/sakura/notifications.json");
            if (!fbAuth.isEmpty()) {
                urlStr += "?auth=" + URLEncoder.encode(fbAuth, "UTF-8");
            }

            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(7000);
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
                if (id.isEmpty() || isNotifIdSeen(ctx, id)) continue;

                long createdMs = parseIsoToMillis(n.optString("createdAt", ""));
                long ageMs = nowMs - createdMs;
                if ((!seeded && ageMs > 120000L) || ageMs > 60L * 60L * 1000L) {
                    markNotifIdSeen(ctx, id);
                    continue;
                }

                String senderDev = n.optString("senderDeviceId", "");
                if (!myDevId.isEmpty() && myDevId.equals(senderDev)) {
                    markNotifIdSeen(ctx, id);
                    continue;
                }

                String tRole = n.optString("targetRole", "").trim().toLowerCase(Locale.US);
                if (!tRole.equals(activeRole) && !"all".equals(tRole)) continue;

                String orderId = n.optString("orderId", "").trim();
                String title = n.optString("title", "Sakura Dry Cleaners");
                String body = n.optString("body", "");
                String evType = normalizeEventType(n.optString("eventType", ""), title, body);

                if ("rider".equals(activeRole)) {
                    if (!evType.isEmpty() && !"new_pickup".equals(evType) && !"emp_done".equals(evType)) {
                        markNotifIdSeen(ctx, id);
                        continue;
                    }
                }

                if ("customer".equals(activeRole)) {
                    String tPhone = normalizePhone10(n.optString("targetPhone", ""));
                    if (custPhone.isEmpty() || tPhone.isEmpty() || !custPhone.equals(tPhone)) continue;
                    if ("feedback_request".equals(evType)) {
                        markNotifIdSeen(ctx, id);
                        continue;
                    }
                    // Normalize crisp US English customer alerts
                    if ("rider_appointed".equals(evType)) {
                        title = "Rider Assigned";
                        body = "Your Sakura rider has been assigned and is on the way.";
                    } else if ("order_placed".equals(evType) && !title.toLowerCase(Locale.US).contains("upholstery")) {
                        title = "Order Confirmed";
                        body = "Your pickup order" + (orderId.isEmpty() ? "" : (" (" + orderId + ")")) + " has been scheduled.";
                    } else if ("delivered".equals(evType)) {
                        title = "Order Delivered";
                        body = "Your order" + (orderId.isEmpty() ? "" : (" (" + orderId + ")")) + " has been delivered. Tap to rate your experience.";
                    } else if ("order_cancelled".equals(evType)) {
                        title = "Order Canceled";
                        body = "Your order" + (orderId.isEmpty() ? "" : (" (" + orderId + ")")) + " has been canceled.";
                    }
                }

                markNotifIdSeen(ctx, id);
                if (isEventRecentlyFired(ctx, activeRole, orderId, evType)) {
                    continue;
                }
                markEventFired(ctx, activeRole, orderId, evType);

                postSingleBeepNotification(ctx, title, body, id, tRole, orderId);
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

    public static boolean isLoggedInForAlerts(Context ctx) {
        if (ctx == null) return false;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String fbBase = sp.getString("fb_url", "").trim();
            String activeRole = sp.getString("active_role", "").trim();
            return !fbBase.isEmpty() && !activeRole.isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    public static void scheduleWatchdogAlarm(Context ctx, long delayMs) {
        if (ctx == null) return;
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(ctx, SakuraNotifReceiver.class);
            intent.setAction(ACTION_POLL_NOTIFS);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) piFlags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 9092, intent, piFlags);
            long triggerAt = SystemClock.elapsedRealtime() + Math.max(3000L, delayMs);
            if (Build.VERSION.SDK_INT >= 23) {
                am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            }
        } catch (Exception ignored) {}
    }

    public static void cancelWatchdogAlarm(Context ctx) {
        if (ctx == null) return;
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(ctx, SakuraNotifReceiver.class);
            intent.setAction(ACTION_POLL_NOTIFS);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) piFlags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 9092, intent, piFlags);
            am.cancel(pi);
        } catch (Exception ignored) {}
    }

    public static void syncServiceState(Context ctx) {
        if (ctx == null) return;
        try {
            NotificationManagerCompat.from(ctx).cancel(BG_SERVICE_NOTIF_ID);
            Intent svc = new Intent(ctx, SakuraNotifService.class);
            try { ctx.stopService(svc); } catch (Exception ignored) {}
            if (isLoggedInForAlerts(ctx)) {
                scheduleWatchdogAlarm(ctx, 45000L);
            } else {
                cancelWatchdogAlarm(ctx);
            }
        } catch (Exception ignored) {}
    }
}
"""

service_java = r"""__PKG__

import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

public class SakuraNotifService extends Service {
    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (SakuraNotificationHelper.isLoggedInForAlerts(getApplicationContext())) {
            SakuraNotificationHelper.scheduleWatchdogAlarm(getApplicationContext(), 45000L);
        }
        stopSelf();
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (SakuraNotificationHelper.isLoggedInForAlerts(getApplicationContext())) {
            SakuraNotificationHelper.scheduleWatchdogAlarm(getApplicationContext(), 45000L);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
"""

receiver_java = r"""__PKG__

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class SakuraNotifReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(final Context context, Intent intent) {
        if (context == null) return;
        final Context appCtx = context.getApplicationContext();
        if (!SakuraNotificationHelper.isLoggedInForAlerts(appCtx)) {
            SakuraNotificationHelper.cancelWatchdogAlarm(appCtx);
            return;
        }
        SakuraNotificationHelper.scheduleWatchdogAlarm(appCtx, 60000L);

        final PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                SakuraNotificationHelper.pollFirebaseOnce(appCtx);
            } catch (Exception ignored) {
            } finally {
                try { pending.finish(); } catch (Exception ignored) {}
            }
        }).start();
    }
}
"""

main_activity_java = r"""__PKG__

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.IntentSender;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.location.Location;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.content.ComponentName;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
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
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    private static final int REQ_LOC_PERM = 4101;
    private static final int REQ_MEDIA_PERM = 4102;
    private static final int REQ_CHECK_GPS_SETTINGS = 4103;
    private static final int REQ_NOTIF_PERM = 4104;
    private static final int REQ_PICK_EXCEL = 4105;
    private static final int REQ_STORAGE_PERM = 4106;

    private volatile double cachedLat = Double.NaN;
    private volatile double cachedLng = Double.NaN;
    private volatile String pendingTapRole = "";
    private volatile String pendingTapOrderId = "";
    private volatile String pendingShortcutAction = "";
    private volatile boolean permRequestInFlight = false;
    private volatile boolean pendingNotifPermQueued = false;
    private volatile boolean pendingStoragePermQueued = false;
    private final List<String[]> pendingGalleryBillSaves = new ArrayList<>();
    private FusedLocationProviderClient fusedClient;
    private volatile boolean otaBootConfirmed = false;
    private volatile boolean runningFromOta = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        fusedClient = LocationServices.getFusedLocationProviderClient(this);
        SakuraNotificationHelper.createChannels(getApplicationContext());
        captureNotificationIntent(getIntent());
        try {
            WebView wv = getBridge().getWebView();
            if (wv != null) {
                wv.addJavascriptInterface(new SakuraNativeBridge(), "SakuraAndroid");
                wv.getSettings().setGeolocationEnabled(true);
            }
        } catch (Exception ignored) {}
        SakuraNotificationHelper.syncServiceState(getApplicationContext());

        // Native Android Back Button -> delegate cleanly to Sakura JS smart-back
        try {
            getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    try {
                        WebView wvBack = getBridge().getWebView();
                        if (wvBack != null) {
                            wvBack.evaluateJavascript(
                                "(function(){return (typeof window.__sakuraHandleNativeBack==='function')?window.__sakuraHandleNativeBack():'exit';})()",
                                (String res) -> {
                                    if (res != null && res.contains("exit")) {
                                        runOnUiThread(() -> finish());
                                    }
                                }
                            );
                            return;
                        }
                    } catch (Exception ignored) {}
                    finish();
                }
            });
        } catch (Exception ignored) {}

        // BGMI-Style Local OTA Loader + Crash-Safe Auto-Rollback Watchdog
        String activeOtaDir = SakuraOtaUpdater.getActiveOtaDirIfValid(getApplicationContext());
        if (activeOtaDir != null) {
            try {
                runningFromOta = true;
                getBridge().setServerBasePath(activeOtaDir);
                new Handler(Looper.getMainLooper()).postDelayed(() -> {
                    if (runningFromOta && !otaBootConfirmed && !isFinishing()) {
                        SakuraOtaUpdater.rollbackActiveOta(getApplicationContext());
                        recreate();
                    }
                }, 8000L);
            } catch (Exception e) {
                runningFromOta = false;
                SakuraOtaUpdater.rollbackActiveOta(getApplicationContext());
            }
        }

        // Silent background check for newer OTA web bundle (~170 KB) 4s after launch
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            SakuraOtaUpdater.checkAndDownloadAsync(getApplicationContext(), (int newVer) -> {
                runOnUiThread(() -> {
                    try {
                        WebView wv = getBridge().getWebView();
                        if (wv != null) {
                            wv.evaluateJavascript("if(window.__sakuraOnOtaReady){window.__sakuraOnOtaReady(" + newVer + ");}", null);
                        }
                    } catch (Exception ignored) {}
                });
            });
        }, 4000L);
    }

    @Override
    public void onResume() {
        super.onResume();
        permRequestInFlight = false;
        if (hasLegacyWriteStoragePermission()) {
            flushPendingGalleryBillSaves();
        }
        notifyJsNotifPermission(SakuraNotificationHelper.hasNotificationPermission(getApplicationContext()), false);
        SakuraNotificationHelper.syncServiceState(getApplicationContext());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureNotificationIntent(intent);
        dispatchPendingNotifTapToJs();
        dispatchPendingShortcutToJs();
    }

    @Override
    public void onDestroy() {
        SakuraNotificationHelper.syncServiceState(getApplicationContext());
        super.onDestroy();
    }

    private void captureNotificationIntent(Intent intent) {
        if (intent == null) return;
        try {
            String role = intent.getStringExtra(SakuraNotificationHelper.EXTRA_NOTIF_ROLE);
            String oid = intent.getStringExtra(SakuraNotificationHelper.EXTRA_NOTIF_ORDER_ID);
            if (role != null && !role.trim().isEmpty()) {
                pendingTapRole = role.trim();
                pendingTapOrderId = (oid != null) ? oid.trim() : "";
            }
            String sc = intent.getStringExtra("sakura_shortcut");
            if (sc != null && !sc.trim().isEmpty()) {
                pendingShortcutAction = sc.trim();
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

    private void notifyJsNotifPermission(final boolean granted, final boolean permanentlyDenied) {
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv == null) return;
                String js = "if(window.__sakuraOnNotifPermChanged){window.__sakuraOnNotifPermChanged("
                    + (granted ? "true" : "false") + "," + (permanentlyDenied ? "true" : "false") + ");}";
                wv.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    private void openAppDetailsSettingsInternal() {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {}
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
            openAppDetailsSettingsInternal();
        }
    }

    private boolean isLocationPermanentlyBlocked() {
        if (hasLocationPermission()) return false;
        SharedPreferences sp = getSharedPreferences(SakuraNotificationHelper.PREFS_NAME, MODE_PRIVATE);
        int askedCount = sp.getInt("loc_asked_count", 0);
        boolean showRat = ActivityCompat.shouldShowRequestPermissionRationale(MainActivity.this, Manifest.permission.ACCESS_FINE_LOCATION);
        return askedCount >= 1 && !showRat;
    }

    private void requestLocationOrOpenSettings() {
        if (hasLocationPermission()) {
            promptTurnOnDeviceGps();
            return;
        }
        if (isLocationPermanentlyBlocked()) {
            // User already blocked Location -> open App Settings directly!
            openAppDetailsSettingsInternal();
            notifyJsGps(false, null, null, "Location permission blocked. Please allow in App Settings.", null);
            return;
        }
        SharedPreferences sp = getSharedPreferences(SakuraNotificationHelper.PREFS_NAME, MODE_PRIVATE);
        int askedCount = sp.getInt("loc_asked_count", 0);
        sp.edit().putInt("loc_asked_count", askedCount + 1).apply();
        permRequestInFlight = true;
        ActivityCompat.requestPermissions(
            MainActivity.this,
            new String[]{
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            },
            REQ_LOC_PERM
        );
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

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void notifyJsGps(final boolean ok, final Double lat, final Double lng, final String errMsg, final Float acc) {
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv == null) return;
                String latArg = (lat != null && !Double.isNaN(lat)) ? String.valueOf(lat) : "null";
                String lngArg = (lng != null && !Double.isNaN(lng)) ? String.valueOf(lng) : "null";
                String accArg = (acc != null && !Float.isNaN(acc)) ? String.valueOf(Math.round(acc)) : "null";
                String safeErr = errMsg == null ? "" : errMsg.replace("'", "");
                String js = "if(window.__sakuraOnNativeGpsResult){window.__sakuraOnNativeGpsResult("
                    + (ok ? "true" : "false") + "," + latArg + "," + lngArg + ",'" + safeErr + "'," + accArg + ");}";
                wv.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    @SuppressWarnings("deprecation")
    private boolean isMockLocation(Location loc) {
        if (loc == null) return false;
        try {
            return loc.isFromMockProvider();
        } catch (Exception e) {
            return false;
        }
    }

    private void fetchNativeLocationAndNotify() {
        if (!hasLocationPermission()) {
            notifyJsGps(false, null, null, "Location permission not granted", null);
            return;
        }
        try {
            fusedClient.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null)
                .addOnSuccessListener(this, (Location loc) -> {
                    if (loc != null) {
                        if (isMockLocation(loc)) {
                            notifyJsGps(false, null, null, "Mock or fake GPS detected. Disable fake GPS apps to continue.", null);
                            return;
                        }
                        cachedLat = loc.getLatitude();
                        cachedLng = loc.getLongitude();
                        notifyJsGps(true, cachedLat, cachedLng, "", loc.getAccuracy());
                    } else {
                        tryLastKnownOrFallback();
                    }
                })
                .addOnFailureListener(this, e -> tryLastKnownOrFallback());
        } catch (SecurityException se) {
            notifyJsGps(false, null, null, "Location permission denied", null);
        } catch (Exception ex) {
            notifyJsGps(false, null, null, "Could not acquire live GPS fix", null);
        }
    }

    private void tryLastKnownOrFallback() {
        try {
            fusedClient.getLastLocation()
                .addOnSuccessListener(this, (Location loc) -> {
                    if (loc != null && !isMockLocation(loc)) {
                        long ageMs = System.currentTimeMillis() - loc.getTime();
                        if (ageMs < 120000L) {
                            cachedLat = loc.getLatitude();
                            cachedLng = loc.getLongitude();
                            notifyJsGps(true, cachedLat, cachedLng, "", loc.getAccuracy());
                            return;
                        }
                    }
                    notifyJsGps(false, null, null, "Could not lock fresh GPS signal. Move near open sky and retry.", null);
                })
                .addOnFailureListener(this, e -> notifyJsGps(false, null, null, "GPS unavailable. Please turn ON High-Accuracy Location.", null));
        } catch (Exception e) {
            notifyJsGps(false, null, null, "GPS unavailable. Please turn ON Location.", null);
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

            task.addOnSuccessListener(this, response -> {
                fetchNativeLocationAndNotify();
                maybeRequestQueuedNotificationPerm();
            });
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
        notifyJsGps(false, null, null, "Please enable Location in Settings", null);
    }

    private boolean hasLegacyWriteStoragePermission() {
        if (Build.VERSION.SDK_INT >= 29) {
            // Android 10+ MediaStore writes directly to Pictures/Sakura Dry Cleaners with ZERO runtime permission!
            return true;
        }
        return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestLegacyStoragePermissionInternal(boolean isManualUserTap) {
        if (hasLegacyWriteStoragePermission()) {
            flushPendingGalleryBillSaves();
            return;
        }
        if (permRequestInFlight) {
            pendingStoragePermQueued = true;
            return;
        }
        String[] req = new String[]{ Manifest.permission.WRITE_EXTERNAL_STORAGE };
        SharedPreferences sp = getSharedPreferences(SakuraNotificationHelper.PREFS_NAME, MODE_PRIVATE);
        int askedCount = sp.getInt("storage_asked_count", 0);
        boolean showRat = ActivityCompat.shouldShowRequestPermissionRationale(MainActivity.this, Manifest.permission.WRITE_EXTERNAL_STORAGE);
        if (askedCount >= 1 && !showRat) {
            if (isManualUserTap) {
                openAppDetailsSettingsInternal();
            }
            return;
        }
        sp.edit().putInt("storage_asked_count", askedCount + 1).apply();
        permRequestInFlight = true;
        ActivityCompat.requestPermissions(MainActivity.this, req, REQ_STORAGE_PERM);
    }

    private void maybeRequestQueuedStoragePerm() {
        if (!pendingStoragePermQueued || permRequestInFlight) return;
        pendingStoragePermQueued = false;
        requestLegacyStoragePermissionInternal(false);
    }

    private void notifyJsBillSaved(final String orderId, final String billSig, final boolean ok, final boolean alreadySaved) {
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv == null) return;
                String safeOid = (orderId == null ? "" : orderId).replace("\\", "\\\\").replace("'", "\\'");
                String safeSig = (billSig == null ? "" : billSig).replace("\\", "\\\\").replace("'", "\\'");
                String js = "if(window.__sakuraOnBillSavedToGallery){window.__sakuraOnBillSavedToGallery('"
                    + safeOid + "','" + safeSig + "'," + (ok ? "true" : "false") + "," + (alreadySaved ? "true" : "false") + ");}";
                wv.evaluateJavascript(js, null);
            } catch (Exception ignored) {}
        });
    }

    private void flushPendingGalleryBillSaves() {
        List<String[]> copy;
        synchronized (pendingGalleryBillSaves) {
            if (pendingGalleryBillSaves.isEmpty()) return;
            copy = new ArrayList<>(pendingGalleryBillSaves);
            pendingGalleryBillSaves.clear();
        }
        for (String[] item : copy) {
            if (item != null && item.length >= 4) {
                saveBillPhotoToGalleryInternal(item[0], item[1], item[2], "1".equals(item[3]));
            }
        }
    }

    private void saveBillPhotoToGalleryInternal(final String orderId, final String dataUrl, final String billSig, final boolean forceOverwrite) {
        if (dataUrl == null || dataUrl.trim().isEmpty()) {
            notifyJsBillSaved(orderId, billSig, false, false);
            return;
        }
        new Thread(() -> {
            try {
                SharedPreferences sp = getSharedPreferences(SakuraNotificationHelper.PREFS_NAME, MODE_PRIVATE);
                Set<String> prevSet = sp.getStringSet("saved_bill_sigs", new HashSet<>());
                if (!forceOverwrite && billSig != null && !billSig.isEmpty() && prevSet != null && prevSet.contains(billSig)) {
                    notifyJsBillSaved(orderId, billSig, true, true);
                    return;
                }

                String trimmed = dataUrl.trim();
                String mime = "image/jpeg";
                String ext = "jpg";
                int commaIdx = trimmed.indexOf(',');
                String b64Part = trimmed;
                if (commaIdx > 0) {
                    String header = trimmed.substring(0, commaIdx).toLowerCase();
                    b64Part = trimmed.substring(commaIdx + 1);
                    if (header.contains("image/png")) {
                        mime = "image/png";
                        ext = "png";
                    } else if (header.contains("image/webp")) {
                        mime = "image/webp";
                        ext = "webp";
                    }
                }
                byte[] imgBytes = Base64.decode(b64Part, Base64.DEFAULT);
                if (imgBytes == null || imgBytes.length < 100) {
                    notifyJsBillSaved(orderId, billSig, false, false);
                    return;
                }

                String safeId = (orderId == null ? "Order" : orderId).replaceAll("[^A-Za-z0-9_-]", "");
                if (safeId.isEmpty()) safeId = "Order";
                String suffix = String.valueOf(Math.abs((billSig != null ? billSig : String.valueOf(System.currentTimeMillis())).hashCode()) % 10000);
                String fileName = "Sakura_Bill_" + safeId + "_" + suffix + "." + ext;
                boolean savedOk = false;

                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver resolver = getApplicationContext().getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, mime);
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Sakura Dry Cleaners");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);
                    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        OutputStream os = null;
                        try {
                            os = resolver.openOutputStream(uri);
                            if (os != null) {
                                os.write(imgBytes);
                                os.flush();
                                savedOk = true;
                            }
                        } finally {
                            if (os != null) { try { os.close(); } catch (Exception ignored) {} }
                        }
                        ContentValues doneVals = new ContentValues();
                        doneVals.put(MediaStore.Images.Media.IS_PENDING, 0);
                        resolver.update(uri, doneVals, null, null);
                    }
                } else {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                        synchronized (pendingGalleryBillSaves) {
                            boolean exists = false;
                            for (String[] ex : pendingGalleryBillSaves) {
                                if (ex != null && ex.length >= 3 && billSig != null && billSig.equals(ex[2])) {
                                    exists = true;
                                    break;
                                }
                            }
                            if (!exists && pendingGalleryBillSaves.size() < 10) {
                                pendingGalleryBillSaves.add(new String[]{ orderId, dataUrl, billSig, forceOverwrite ? "1" : "0" });
                            }
                        }
                        runOnUiThread(() -> requestLegacyStoragePermissionInternal(forceOverwrite));
                        return;
                    }
                    File picsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
                    File sakuraDir = new File(picsDir, "Sakura Dry Cleaners");
                    if (!sakuraDir.exists()) sakuraDir.mkdirs();
                    File outFile = new File(sakuraDir, fileName);
                    FileOutputStream fos = null;
                    try {
                        fos = new FileOutputStream(outFile);
                        fos.write(imgBytes);
                        fos.flush();
                        savedOk = true;
                    } finally {
                        if (fos != null) { try { fos.close(); } catch (Exception ignored) {} }
                    }
                    if (savedOk) {
                        MediaScannerConnection.scanFile(
                            getApplicationContext(),
                            new String[]{ outFile.getAbsolutePath() },
                            new String[]{ mime },
                            null
                        );
                    }
                }

                if (savedOk && billSig != null && !billSig.isEmpty()) {
                    Set<String> nextSet = new HashSet<>();
                    if (prevSet != null) nextSet.addAll(prevSet);
                    nextSet.add(billSig);
                    sp.edit().putStringSet("saved_bill_sigs", nextSet).apply();
                }
                notifyJsBillSaved(orderId, billSig, savedOk, false);
            } catch (Exception e) {
                notifyJsBillSaved(orderId, billSig, false, false);
            }
        }).start();
    }

    private void maybeRequestQueuedNotificationPerm() {
        if (!pendingNotifPermQueued || permRequestInFlight) {
            maybeRequestQueuedStoragePerm();
            return;
        }
        pendingNotifPermQueued = false;
        if (SakuraNotificationHelper.hasNotificationPermission(getApplicationContext())) {
            maybeRequestQueuedStoragePerm();
            return;
        }
        if (Build.VERSION.SDK_INT >= 33) {
            SharedPreferences sp = getSharedPreferences(SakuraNotificationHelper.PREFS_NAME, MODE_PRIVATE);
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
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        permRequestInFlight = false;
        if (requestCode == REQ_LOC_PERM) {
            if (hasLocationPermission()) {
                promptTurnOnDeviceGps();
            } else {
                notifyJsGps(false, null, null, "Location permission denied", null);
                maybeRequestQueuedNotificationPerm();
            }
        } else if (requestCode == REQ_MEDIA_PERM) {
            maybeRequestQueuedNotificationPerm();
        } else if (requestCode == REQ_STORAGE_PERM) {
            if (hasLegacyWriteStoragePermission()) {
                flushPendingGalleryBillSaves();
            }
            maybeRequestQueuedNotificationPerm();
        } else if (requestCode == REQ_NOTIF_PERM) {
            boolean granted = SakuraNotificationHelper.hasNotificationPermission(getApplicationContext());
            boolean permDenied = !granted && Build.VERSION.SDK_INT >= 33
                && !ActivityCompat.shouldShowRequestPermissionRationale(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS);
            notifyJsNotifPermission(granted, permDenied);
            if (granted) {
                SakuraNotificationHelper.syncServiceState(getApplicationContext());
            }
            maybeRequestQueuedStoragePerm();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_CHECK_GPS_SETTINGS) {
            if (resultCode == Activity.RESULT_OK) {
                fetchNativeLocationAndNotify();
            } else {
                notifyJsGps(false, null, null, "GPS turn-on cancelled", null);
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
        public void confirmOtaBootOk() {
            otaBootConfirmed = true;
            SakuraOtaUpdater.markActiveOtaHealthy(getApplicationContext());
        }

        @JavascriptInterface
        public int getInstalledOtaVersion() {
            return SakuraOtaUpdater.getEffectiveVersion(getApplicationContext());
        }

        @JavascriptInterface
        public void pickExcelFile() {
            runOnUiThread(() -> launchExcelDocumentPicker());
        }

        @JavascriptInterface
        public boolean hasLocationPermissionBridge() {
            return hasLocationPermission();
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            return SakuraNotificationHelper.hasNotificationPermission(getApplicationContext());
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> openAppDetailsSettingsInternal());
        }

        @JavascriptInterface
        public void openLocationSettings() {
            runOnUiThread(() -> openAppDetailsSettingsInternal());
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(() -> openAppNotificationSettingsInternal());
        }

        @JavascriptInterface
        public void requestLocationPermissionNative() {
            runOnUiThread(() -> {
                if (hasLocationPermission()) return;
                if (permRequestInFlight) return;
                requestLocationOrOpenSettings();
            });
        }

        @JavascriptInterface
        public void requestNotificationPermissionPrompt() {
            runOnUiThread(() -> {
                SakuraNotificationHelper.createChannels(getApplicationContext());
                if (SakuraNotificationHelper.hasNotificationPermission(getApplicationContext())) {
                    notifyJsNotifPermission(true, false);
                    SakuraNotificationHelper.syncServiceState(getApplicationContext());
                    return;
                }
                if (Build.VERSION.SDK_INT >= 33) {
                    if (permRequestInFlight) {
                        pendingNotifPermQueued = true;
                        return;
                    }
                    SharedPreferences sp = getSharedPreferences(SakuraNotificationHelper.PREFS_NAME, MODE_PRIVATE);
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
            requestNotificationPermissionPrompt();
        }

        @JavascriptInterface
        public void configureNotificationSync(String fbUrl, String fbAuth, String activeRole, String custPhone, String deviceId) {
            try {
                SharedPreferences sp = getSharedPreferences(SakuraNotificationHelper.PREFS_NAME, MODE_PRIVATE);
                sp.edit()
                    .putString("fb_url", fbUrl == null ? "" : fbUrl)
                    .putString("fb_auth", fbAuth == null ? "" : fbAuth)
                    .putString("active_role", activeRole == null ? "" : activeRole)
                    .putString("cust_phone", custPhone == null ? "" : custPhone)
                    .putString("device_id", deviceId == null ? "" : deviceId)
                    .apply();
                SakuraNotificationHelper.syncServiceState(getApplicationContext());
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void showNativeNotification(String title, String body, String notifId, String targetRole, String orderId) {
            SakuraNotificationHelper.markNotifIdSeen(getApplicationContext(), notifId);
            SakuraNotificationHelper.postSingleBeepNotification(getApplicationContext(), title, body, notifId, targetRole, orderId);
        }

        @JavascriptInterface
        public void markNotificationSeen(String notifId) {
            SakuraNotificationHelper.markNotifIdSeen(getApplicationContext(), notifId);
        }

        @JavascriptInterface
        public boolean isNotificationSeen(String notifId) {
            return SakuraNotificationHelper.isNotifIdSeen(getApplicationContext(), notifId);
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
            runOnUiThread(() -> requestLocationOrOpenSettings());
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
        public void requestStartupStoragePermission() {
            runOnUiThread(() -> requestLegacyStoragePermissionInternal(false));
        }

        @JavascriptInterface
        public void saveBillPhotoToGallery(String orderId, String dataUrl, String billSig, boolean forceOverwrite) {
            saveBillPhotoToGalleryInternal(orderId, dataUrl, billSig, forceOverwrite);
        }

        @JavascriptInterface
        public String getLastKnownLocation() {
            if (!Double.isNaN(cachedLat) && !Double.isNaN(cachedLng)) {
                return "{\"lat\":" + cachedLat + ",\"lng\":" + cachedLng + ",\"accuracy\":15}";
            }
            return "";
        }

        @JavascriptInterface
        public String consumePendingShortcut() {
            String sc = pendingShortcutAction;
            pendingShortcutAction = "";
            return sc != null ? sc : "";
        }

        @JavascriptInterface
        public String getNativeAppVersion() {
            try {
                String vName = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                int otaV = SakuraOtaUpdater.getEffectiveVersion(getApplicationContext());
                return (vName != null ? vName : "2.3") + " (OTA #" + otaV + ")";
            } catch (Exception e) {
                return "2.3";
            }
        }

        @JavascriptInterface
        public void setAppIconMode(String mode) {
            final boolean wantDark = "dark".equalsIgnoreCase(mode != null ? mode.trim() : "");
            runOnUiThread(() -> {
                try {
                    PackageManager pm = getPackageManager();
                    String pkg = getPackageName();
                    ComponentName lightComp = new ComponentName(pkg, pkg + ".MainActivityLight");
                    ComponentName darkComp = new ComponentName(pkg, pkg + ".MainActivityDark");
                    int curDark = pm.getComponentEnabledSetting(darkComp);
                    boolean isDarkNow = (curDark == PackageManager.COMPONENT_ENABLED_STATE_ENABLED);
                    if (wantDark == isDarkNow) return;
                    pm.setComponentEnabledSetting(
                        wantDark ? darkComp : lightComp,
                        PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                        PackageManager.DONT_KILL_APP
                    );
                    pm.setComponentEnabledSetting(
                        wantDark ? lightComp : darkComp,
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    );
                } catch (Exception ignored) {}
            });
        }
    }

    private void dispatchPendingShortcutToJs() {
        final String sc = pendingShortcutAction;
        if (sc == null || sc.isEmpty()) return;
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv != null) {
                    String safeSc = sc.replace("'", "").replace("\\", "");
                    wv.evaluateJavascript("if(window.__sakuraHandleShortcut){window.__sakuraHandleShortcut('" + safeSc + "');}", null);
                    pendingShortcutAction = "";
                }
            } catch (Exception ignored) {}
        });
    }
}
"""

ota_updater_java = r"""__PKG__

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONObject;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public class SakuraOtaUpdater {
    public static final int BUNDLED_OTA_VERSION = __BUNDLED_OTA_VER__;
    private static final String OTA_PREFS = "sakura_ota_updater_prefs";
    private static final String OTA_MANIFEST_URL = "https://sakura09985.github.io/Sakura/ota-version.json";
    private static final String DEFAULT_BUNDLE_URL = "https://sakura09985.github.io/Sakura/ota-bundle.zip";
    private static volatile boolean checkInFlight = false;

    public interface OnOtaReadyListener {
        void onReady(int newVersion);
    }

    public static int getEffectiveVersion(Context ctx) {
        if (ctx == null) return BUNDLED_OTA_VERSION;
        SharedPreferences sp = ctx.getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
        int activeVer = sp.getInt("active_ota_ver", 0);
        return Math.max(BUNDLED_OTA_VERSION, activeVer);
    }

    public static String getActiveOtaDirIfValid(Context ctx) {
        if (ctx == null) return null;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
            int activeVer = sp.getInt("active_ota_ver", 0);
            int failedVer = sp.getInt("failed_ota_ver", 0);
            String dirPath = sp.getString("active_ota_dir", "");
            if (activeVer <= BUNDLED_OTA_VERSION || activeVer == failedVer || dirPath == null || dirPath.isEmpty()) {
                return null;
            }
            File dir = new File(dirPath);
            File idx = new File(dir, "index.html");
            File core = new File(dir, "js/core.js");
            if (dir.isDirectory() && idx.isFile() && idx.length() > 1000 && core.isFile() && core.length() > 1000) {
                return dir.getAbsolutePath();
            }
        } catch (Exception ignored) {}
        return null;
    }

    public static void markActiveOtaHealthy(Context ctx) {
        if (ctx == null) return;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
            int activeVer = sp.getInt("active_ota_ver", 0);
            if (activeVer > 0) {
                sp.edit().putInt("healthy_ota_ver", activeVer).apply();
            }
        } catch (Exception ignored) {}
    }

    public static void rollbackActiveOta(Context ctx) {
        if (ctx == null) return;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
            int badVer = sp.getInt("active_ota_ver", 0);
            sp.edit()
                .putInt("failed_ota_ver", badVer)
                .remove("active_ota_ver")
                .remove("active_ota_dir")
                .apply();
        } catch (Exception ignored) {}
    }

    public static void checkAndDownloadAsync(final Context ctx, final OnOtaReadyListener listener) {
        if (ctx == null || checkInFlight) return;
        checkInFlight = true;
        new Thread(() -> {
            try {
                checkAndDownloadBlocking(ctx.getApplicationContext(), listener);
            } catch (Exception ignored) {
            } finally {
                checkInFlight = false;
            }
        }).start();
    }

    private static void checkAndDownloadBlocking(Context ctx, OnOtaReadyListener listener) {
        HttpURLConnection conn = null;
        try {
            SharedPreferences sp = ctx.getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
            int currentVer = getEffectiveVersion(ctx);
            int failedVer = sp.getInt("failed_ota_ver", 0);

            String manifestUrl = OTA_MANIFEST_URL + "?t=" + System.currentTimeMillis();
            conn = (HttpURLConnection) new URL(manifestUrl).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setUseCaches(false);
            if (conn.getResponseCode() != 200) return;

            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();

            JSONObject meta = new JSONObject(sb.toString().trim());
            int remoteVer = meta.optInt("version", 0);
            String bundleUrl = meta.optString("bundleUrl", DEFAULT_BUNDLE_URL).trim();
            if (bundleUrl.isEmpty()) bundleUrl = DEFAULT_BUNDLE_URL;
            if (remoteVer <= currentVer || remoteVer == failedVer) return;

            File otaRoot = new File(ctx.getFilesDir(), "sakura_ota");
            if (!otaRoot.exists()) otaRoot.mkdirs();

            File zipFile = new File(otaRoot, "bundle_v" + remoteVer + ".zip");
            if (!downloadFile(bundleUrl + "?v=" + remoteVer, zipFile)) {
                safeDelete(zipFile);
                return;
            }

            File stagingDir = new File(otaRoot, "v" + remoteVer + "_staging");
            safeDelete(stagingDir);
            stagingDir.mkdirs();

            boolean okZip = unzipSafely(zipFile, stagingDir);
            safeDelete(zipFile);
            if (!okZip) {
                safeDelete(stagingDir);
                return;
            }

            File idx = new File(stagingDir, "index.html");
            File core = new File(stagingDir, "js/core.js");
            if (!idx.isFile() || idx.length() < 1000 || !core.isFile() || core.length() < 1000) {
                safeDelete(stagingDir);
                return;
            }

            File finalDir = new File(otaRoot, "v" + remoteVer);
            safeDelete(finalDir);
            if (!stagingDir.renameTo(finalDir)) {
                safeDelete(stagingDir);
                return;
            }

            sp.edit()
                .putInt("active_ota_ver", remoteVer)
                .putString("active_ota_dir", finalDir.getAbsolutePath())
                .apply();

            cleanupOldVersions(otaRoot, finalDir.getName());
            if (listener != null) listener.onReady(remoteVer);
        } catch (Exception ignored) {
        } finally {
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) {} }
        }
    }

    private static boolean downloadFile(String urlStr, File destFile) {
        HttpURLConnection conn = null;
        InputStream in = null;
        BufferedOutputStream out = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(20000);
            conn.setUseCaches(false);
            if (conn.getResponseCode() != 200) return false;

            in = new BufferedInputStream(conn.getInputStream());
            out = new BufferedOutputStream(new FileOutputStream(destFile));
            byte[] buf = new byte[8192];
            int total = 0;
            int n;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > 15 * 1024 * 1024) return false;
                out.write(buf, 0, n);
            }
            out.flush();
            return total > 2000;
        } catch (Exception e) {
            return false;
        } finally {
            if (out != null) { try { out.close(); } catch (Exception ignored) {} }
            if (in != null) { try { in.close(); } catch (Exception ignored) {} }
            if (conn != null) { try { conn.disconnect(); } catch (Exception ignored) {} }
        }
    }

    private static boolean unzipSafely(File zipFile, File targetDir) {
        ZipInputStream zis = null;
        try {
            String canonicalTarget = targetDir.getCanonicalPath() + File.separator;
            zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)));
            ZipEntry entry;
            byte[] buf = new byte[8192];
            while ((entry = zis.getNextEntry()) != null) {
                String name = entry.getName();
                if (name == null || name.isEmpty()) continue;
                File outFile = new File(targetDir, name);
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalTarget)) {
                    return false;
                }
                if (entry.isDirectory()) {
                    outFile.mkdirs();
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists()) parent.mkdirs();
                    BufferedOutputStream bos = new BufferedOutputStream(new FileOutputStream(outFile));
                    try {
                        int n;
                        while ((n = zis.read(buf)) != -1) bos.write(buf, 0, n);
                        bos.flush();
                    } finally {
                        bos.close();
                    }
                }
                zis.closeEntry();
            }
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            if (zis != null) { try { zis.close(); } catch (Exception ignored) {} }
        }
    }

    private static void cleanupOldVersions(File otaRoot, String keepName) {
        try {
            File[] children = otaRoot.listFiles();
            if (children == null) return;
            for (File f : children) {
                if (f != null && !f.getName().equals(keepName)) {
                    safeDelete(f);
                }
            }
        } catch (Exception ignored) {}
    }

    private static void safeDelete(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) {
                for (File k : kids) safeDelete(k);
            }
        }
        try { f.delete(); } catch (Exception ignored) {}
    }
}
"""

out_files = {
    "SakuraNotificationHelper.java": helper_java,
    "SakuraNotifService.java": service_java,
    "SakuraNotifReceiver.java": receiver_java,
    "SakuraOtaUpdater.java": ota_updater_java,
    "MainActivity.java": main_activity_java,
}

for fname, code_tpl in out_files.items():
    target_path = os.path.join(pkg_dir, fname)
    with open(target_path, "w", encoding="utf-8") as f:
        f.write(code_tpl.replace("__PKG__", pkg_line).replace("__BUNDLED_OTA_VER__", str(bundled_ota_ver)))
    print("OK: Wrote", target_path)
