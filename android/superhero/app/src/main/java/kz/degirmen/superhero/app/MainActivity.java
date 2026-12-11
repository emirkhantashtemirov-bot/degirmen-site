package kz.degirmen.superhero.app;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.location.LocationManager;
import android.os.PowerManager;
import android.provider.Settings;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

// Superhero: открывает degirmen-navoi.kz/fit/ в своём окне на весь экран.
// Чужие ссылки (Telegram, почта, другие сайты) уходят во внешние приложения.
public class MainActivity extends Activity {
    private static final String HOME = "https://degirmen-navoi.kz/fit/";
    private static final String HOST = "degirmen-navoi.kz";
    private static final int PICK = 7;
    private static final int VOICE = 8;
    private android.webkit.PermissionRequest camReq;   // запрос камеры от страницы (герой в комнате)
    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private Uri photoUri;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        web.setBackgroundColor(0xFF07080D);
        // WebView сам отступы не учитывает - кладём его в контейнер, отступы (полосы и клавиатура) ставим контейнеру
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(0xFF07080D);
        root.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        // Android 15-16 рисует приложение под строкой состояния и кнопками: отодвигаем страницу от системных полос и клавиатуры
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);  // одинаково на всех версиях: отступы ставим сами
            getWindow().getDecorView().setBackgroundColor(0xFF07080D);
            root.setOnApplyWindowInsetsListener((v, ins) -> {
                android.graphics.Insets i = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " SuperheroApp/1");
        web.addJavascriptInterface(new Bridge(), "SHApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
        });
        s.setGeolocationEnabled(true);
        web.setWebChromeClient(new WebChromeClient() {
            // точка «я здесь» на карте во вкладке «Шаги»: страница получает геолокацию, если приложению она разрешена
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, android.webkit.GeolocationPermissions.Callback cb) {
                boolean ok = origin != null && origin.contains(HOST) && (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED);
                cb.invoke(origin, ok, false);
            }
            // камера для «героя в комнате»: только для нашего сайта и только видео
            @Override
            public void onPermissionRequest(android.webkit.PermissionRequest r) {
                runOnUiThread(() -> {
                    boolean ours = r.getOrigin() != null && String.valueOf(r.getOrigin()).contains(HOST);
                    boolean video = java.util.Arrays.asList(r.getResources()).contains(android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE);
                    if (!ours || !video) { r.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) r.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    else { camReq = r; requestPermissions(new String[]{Manifest.permission.CAMERA}, 6); }
                });
            }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("image/*");
                Intent chooser = Intent.createChooser(pick, "Фото");
                try {
                    File dir = new File(getCacheDir(), "photos");
                    dir.mkdirs();
                    File f = new File(dir, "p" + System.currentTimeMillis() + ".jpg");
                    photoUri = FileProvider.getUriForFile(MainActivity.this, "kz.degirmen.superhero.app.files", f);
                    Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    cam.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
                    cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
                } catch (Exception e) { photoUri = null; }
                try { startActivityForResult(chooser, PICK); } catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });
        // при первом запуске сразу просим всё нужное: уведомления, камеру, геолокацию и шаги (шагомер включён по умолчанию)
        java.util.ArrayList<String> need = new java.util.ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) need.add(Manifest.permission.POST_NOTIFICATIONS);
        need.add(Manifest.permission.CAMERA);
        need.add(Manifest.permission.ACCESS_FINE_LOCATION);
        need.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        if (Build.VERSION.SDK_INT >= 29) need.add(Manifest.permission.ACTIVITY_RECOGNITION);
        java.util.ArrayList<String> ask = new java.util.ArrayList<>();
        for (String p : need) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) ask.add(p);
        SharedPreferences first = getSharedPreferences("app", MODE_PRIVATE);
        if (!ask.isEmpty() && !first.getBoolean("asked2", false)) { first.edit().putBoolean("asked2", true).apply(); requestPermissions(ask.toArray(new String[0]), 1); }
        else if (TrackService.wanted(this)) TrackService.start(this);
        String tab = getIntent() != null ? getIntent().getStringExtra("tab") : null;
        if (b != null) web.restoreState(b); else web.loadUrl(tab != null ? HOME + "#" + tab : HOME);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == VOICE) {
            // голос → текст: страница получает распознанную фразу через window.shVoice
            String t = "";
            if (res == RESULT_OK && data != null) {
                java.util.ArrayList<String> r = data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
                if (r != null && !r.isEmpty()) t = r.get(0);
            }
            final String q = JSONObject.quote(t);
            if (web != null) web.post(() -> web.evaluateJavascript("window.shVoice&&shVoice(" + q + ")", null));
            return;
        }
        if (req != PICK || fileCb == null) return;
        Uri[] out = null;
        if (res == RESULT_OK) {
            if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
            else if (photoUri != null) out = new Uri[]{photoUri};
        }
        fileCb.onReceiveValue(out);
        fileCb = null;
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == 6 && camReq != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) camReq.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else camReq.deny();
            camReq = null; return;
        }
        if (TrackService.wanted(this)) TrackService.poke(this);
        js("perm");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (TrackService.wanted(this)) TrackService.poke(this); // из открытого приложения служба получает доступ к геолокации и в фоне
        js("resume");
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String tab = i.getStringExtra("tab");
        if (tab != null && web != null) web.evaluateJavascript("window.shTrk&&shTrk('open','" + tab.replaceAll("[^a-z]", "") + "')", null);
    }

    private void js(String ev) {
        if (web != null) web.post(() -> web.evaluateJavascript("window.shTrk&&shTrk('" + ev + "')", null));
    }

    // открыть первый экран настроек, который есть на этой прошивке
    private boolean tryOpen(Intent... list) {
        for (Intent i : list) {
            try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); return true; } catch (Exception e) { }
        }
        return false;
    }
    private static Intent comp(String pkg, String cls) { return new Intent().setComponent(new ComponentName(pkg, cls)); }
    private Intent appDetails() { return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())); }
    static String maker() { return (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase(); }

    private boolean openAutostart() {
        String m = maker();
        if (m.contains("xiaomi") || m.contains("redmi") || m.contains("poco"))
            return tryOpen(comp("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"), appDetails());
        if (m.contains("honor"))
            return tryOpen(comp("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
                    comp("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"), appDetails());
        if (m.contains("huawei"))
            return tryOpen(comp("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
                    comp("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"),
                    comp("com.huawei.systemmanager", "com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity"), appDetails());
        if (m.contains("oppo") || m.contains("realme") || m.contains("oneplus"))
            return tryOpen(comp("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
                    comp("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
                    comp("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"),
                    comp("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"), appDetails());
        if (m.contains("vivo") || m.contains("iqoo"))
            return tryOpen(comp("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
                    comp("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"),
                    comp("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"), appDetails());
        if (m.contains("meizu"))
            return tryOpen(new Intent("com.meizu.safe.security.SHOW_APPSEC").putExtra("packageName", getPackageName()), appDetails());
        if (m.contains("asus"))
            return tryOpen(comp("com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity"), appDetails());
        return tryOpen(appDetails());
    }

    // экран «экономия батареи» для приложения: «без ограничений»
    private boolean openPower() {
        String m = maker();
        if (m.contains("xiaomi") || m.contains("redmi") || m.contains("poco"))
            return tryOpen(comp("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity").putExtra("package_name", getPackageName()).putExtra("package_label", "Superhero"), appDetails());
        if (m.contains("huawei") || m.contains("honor"))
            return tryOpen(comp("com.huawei.systemmanager", "com.huawei.systemmanager.power.ui.HwPowerManagerActivity"), appDetails());
        if (m.contains("samsung"))
            return tryOpen(comp("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity"), appDetails());
        return tryOpen(appDetails());
    }

    private boolean openBattery() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm.isIgnoringBatteryOptimizations(getPackageName())) return openPower();
        // в версии для Google Play нет разрешения на прямой запрос - открываем общий список настроек батареи
        if ("play".equals(BuildConfig.STORE)) return tryOpen(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), appDetails());
        return tryOpen(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())),
                new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), appDetails());
    }

    private static String readFile(File f) {
        if (!f.exists()) return "";
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()];
            int n = 0, r;
            while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r;
            return new String(b, 0, n, StandardCharsets.UTF_8);
        } catch (Exception e) { return ""; }
    }

    @Override
    protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    // Мост для страницы: уведомления и вибрация
    class Bridge {
        @JavascriptInterface
        public void notify(String title, String body) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel("main", "Superhero", NotificationManager.IMPORTANCE_HIGH));
            PendingIntent pi = PendingIntent.getActivity(MainActivity.this, 0, new Intent(MainActivity.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(MainActivity.this, "main") : new Notification.Builder(MainActivity.this);
            nb.setSmallIcon(R.drawable.ic_notify).setContentTitle(title).setContentText(body).setAutoCancel(true).setContentIntent(pi);
            try { nm.notify((int) (System.currentTimeMillis() % 100000), nb.build()); } catch (Exception e) { }
        }
        @JavascriptInterface
        public void vibrate(int ms) {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(Math.max(10, Math.min(ms, 1500)), VibrationEffect.DEFAULT_AMPLITUDE)); else v.vibrate(ms);
        }
        @JavascriptInterface
        public String version() { return "4"; }
        // поделиться картинкой (сторис, фото героя): base64 PNG/JPEG -> файл в кэше -> системное «Поделиться»
        @JavascriptInterface
        public void shareImage(String b64, String text) {
            try {
                byte[] bytes = android.util.Base64.decode(b64.substring(b64.indexOf(',') + 1), android.util.Base64.DEFAULT);
                java.io.File dir = new java.io.File(getCacheDir(), "photos"); dir.mkdirs();
                java.io.File f = new java.io.File(dir, "superhero-" + System.currentTimeMillis() + ".png");
                try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { o.write(bytes); }
                Uri u = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, "kz.degirmen.superhero.app.files", f);
                Intent i = new Intent(Intent.ACTION_SEND); i.setType("image/png"); i.putExtra(Intent.EXTRA_STREAM, u);
                if (text != null && !text.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, text);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(i, "Поделиться")));
            } catch (Exception e) { }
        }
        // голосовой ввод через системное распознавание речи (Google), язык - русский
        @JavascriptInterface
        public boolean listen(String prompt) {
            Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "ru-RU");
            i.putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, prompt == null || prompt.isEmpty() ? "Говори" : prompt);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            if (i.resolveActivity(getPackageManager()) == null) return false;
            runOnUiThread(() -> { try { startActivityForResult(i, VOICE); } catch (Exception e) { if (web != null) web.evaluateJavascript("window.shVoice&&shVoice('',1)", null); } });
            return true;
        }

        // ---------- шагомер и маршрут ----------
        @JavascriptInterface
        public String trkStatus() {
            try {
                Context c = MainActivity.this;
                SharedPreferences p = TrackService.prefs(c);
                String today = TrackService.day(System.currentTimeMillis());
                boolean isToday = today.equals(p.getString("day", ""));
                JSONObject o = new JSONObject();
                o.put("v", 2);
                o.put("run", TrackService.running);
                o.put("gps", TrackService.gpsOn);
                o.put("auto", p.getBoolean("auto", true));
                o.put("manual", p.getBoolean("manual", false));
                o.put("manualStart", p.getLong("manualStart", 0));
                o.put("manualSeg", p.getInt("manualSeg", 0));
                o.put("day", today);
                o.put("steps", isToday ? p.getLong("steps", 0) : 0);
                o.put("dist", isToday ? p.getFloat("dist", 0) : 0);
                o.put("hw", p.getBoolean("hw", false));
                o.put("maker", maker());
                o.put("sdk", Build.VERSION.SDK_INT);
                JSONObject pr = new JSONObject();
                pr.put("loc", TrackService.has(c, Manifest.permission.ACCESS_FINE_LOCATION));
                pr.put("coarse", TrackService.has(c, Manifest.permission.ACCESS_COARSE_LOCATION));
                pr.put("bg", Build.VERSION.SDK_INT < 29 || TrackService.has(c, Manifest.permission.ACCESS_BACKGROUND_LOCATION));
                o.put("store", BuildConfig.STORE);
                pr.put("act", Build.VERSION.SDK_INT < 29 || TrackService.has(c, Manifest.permission.ACTIVITY_RECOGNITION));
                pr.put("notif", Build.VERSION.SDK_INT < 33 || TrackService.has(c, Manifest.permission.POST_NOTIFICATIONS));
                o.put("perm", pr);
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                o.put("batt", pm.isIgnoringBatteryOptimizations(getPackageName()));
                LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
                boolean locOn = false;
                try { locOn = lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER); } catch (Exception e) { }
                o.put("locOn", locOn);
                o.put("autostartDone", getSharedPreferences("app", MODE_PRIVATE).getBoolean("autostart", false));
                o.put("powerDone", getSharedPreferences("app", MODE_PRIVATE).getBoolean("power", false));
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        // шаги по часам и точки маршрута за день (CSV: время,шир,долг,точность,скорость,высота,отрезок,режим)
        @JavascriptInterface
        public String trkDay(String d) {
            try {
                if (d == null || !d.matches("\\d{4}-\\d{2}-\\d{2}")) return "{}";
                SharedPreferences p = TrackService.prefs(MainActivity.this);
                JSONObject o = new JSONObject();
                o.put("day", d);
                boolean isDay = d.equals(p.getString("day", ""));
                o.put("steps", isDay ? p.getLong("steps", 0) : p.getLong("s_" + d, -1));
                o.put("dist", isDay ? p.getFloat("dist", 0) : p.getFloat("m_" + d, -1));
                o.put("hours", p.getString("h_" + d, ""));
                o.put("pts", readFile(new File(TrackService.dir(MainActivity.this), d + ".csv")));
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface
        public String trkDays() {
            JSONArray a = new JSONArray();
            File[] fs = TrackService.dir(MainActivity.this).listFiles();
            if (fs != null) for (File f : fs) if (f.getName().endsWith(".csv")) a.put(f.getName().replace(".csv", ""));
            return a.toString();
        }

        @JavascriptInterface
        public void trkAuto(boolean on) {
            TrackService.prefs(MainActivity.this).edit().putBoolean("auto", on).apply();
            if (on || TrackService.wanted(MainActivity.this)) TrackService.poke(MainActivity.this);
        }

        // прогулка по кнопке «Старт» (как в Strava): GPS включён всё время, даже если стоишь на светофоре
        @JavascriptInterface
        public String trkWalk(boolean on) {
            SharedPreferences p = TrackService.prefs(MainActivity.this);
            if (on) {
                p.edit().putBoolean("manual", true).putLong("manualStart", System.currentTimeMillis()).putInt("manualSeg", p.getInt("seg", 0) + 1).apply();
                TrackService.restartGps = true; // GPS перезапускается с новым номером отрезка
                TrackService.poke(MainActivity.this);
            } else {
                p.edit().putBoolean("manual", false).apply();
                TrackService.poke(MainActivity.this);
            }
            return trkStatus();
        }

        @JavascriptInterface
        public void trkSetup(String json) {
            try {
                JSONObject o = new JSONObject(json);
                TrackService.prefs(MainActivity.this).edit().putFloat("weight", (float) o.optDouble("weight", 75)).putFloat("height", (float) o.optDouble("height", 175)).apply();
            } catch (Exception e) { }
        }

        @JavascriptInterface
        public void trkPerm(String kind) {
            runOnUiThread(() -> {
                if ("loc".equals(kind)) requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 2);
                else if ("act".equals(kind) && Build.VERSION.SDK_INT >= 29) requestPermissions(new String[]{Manifest.permission.ACTIVITY_RECOGNITION}, 3);
                else if ("notif".equals(kind) && Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4);
                else if ("bg".equals(kind) && Build.VERSION.SDK_INT >= 29)
                    requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION}, 5); // на Android 11+ система сама откроет настройки: «Разрешить в любом режиме»
            });
        }

        @JavascriptInterface
        public boolean trkOpen(String kind) {
            final boolean[] ok = {false};
            SharedPreferences a = getSharedPreferences("app", MODE_PRIVATE);
            if ("autostart".equals(kind)) { ok[0] = openAutostart(); a.edit().putBoolean("autostart", true).apply(); }
            else if ("power".equals(kind)) { ok[0] = openPower(); a.edit().putBoolean("power", true).apply(); }
            else if ("battery".equals(kind)) ok[0] = openBattery();
            else if ("gps".equals(kind)) ok[0] = tryOpen(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
            else if ("app".equals(kind)) ok[0] = tryOpen(appDetails());
            return ok[0];
        }
    }
}
