package kz.degirmen.superhero.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.io.File;
import java.io.FileWriter;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

// Шагомер и запись маршрута в фоне.
// Работает как постоянное уведомление (foreground service): такую службу система, в том числе MIUI, EMUI, ColorOS и Funtouch, не выгружает.
// Шаги - аппаратный датчик шагов (почти не тратит батарею), если его нет - свой подсчёт по акселерометру.
// GPS включается, только когда человек идёт (есть шаги за последние 90 секунд), и выключается, когда стоит или едет в транспорте.
// Координаты берутся прямо со спутников (LocationManager, GPS), без сервисов Google - поэтому работает и на Huawei/Honor без Google.
// Точки пишутся в файл дня files/trk/ГГГГ-ММ-ДД.csv, приложение забирает их и отправляет на сервер.
public class TrackService extends Service implements SensorEventListener, LocationListener {
    static final String CH = "track";
    static final int NID = 4021;
    static final String ACT_UPDATE = "upd";
    static final long MOVE_WINDOW = 90_000;   // нет шагов 90 с - считаем, что стоим
    static final long TICK = 15_000;

    static volatile boolean running = false;
    static volatile boolean gpsOn = false;
    static volatile boolean restartGps = false;

    private SharedPreferences sp;
    private SensorManager sm;
    private LocationManager lm;
    private PowerManager.WakeLock wl;
    private final Handler h = new Handler(Looper.getMainLooper());
    private boolean hwSteps = false;
    private long lastStepAt = 0;
    private Location last = null;
    private long lastFixAt = 0;
    private String lastNote = "";

    // свой шагомер по акселерометру (если нет датчика шагов)
    private float accAvg = 9.8f;
    private boolean accUp = false;
    private long accLastStep = 0;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("trk", MODE_PRIVATE); }
    static String day(long t) { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(t)); }
    static File dir(Context c) { File d = new File(c.getFilesDir(), "trk"); d.mkdirs(); return d; }

    static void start(Context c) {
        Intent i = new Intent(c, TrackService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) { }
    }
    static void poke(Context c) {
        if (!running) { start(c); return; }
        try { c.startService(new Intent(c, TrackService.class).setAction(ACT_UPDATE)); } catch (Exception e) { }
    }
    static boolean wanted(Context c) { SharedPreferences p = prefs(c); return p.getBoolean("auto", true) || p.getBoolean("manual", false); }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        sp = prefs(this);
        sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "superhero:gps");
        wl.setReferenceCounted(false);
        goForeground();
        running = true;
        startSteps();
        cleanup();
        h.postDelayed(tick, 2000);
    }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (!wanted(this)) { stopSelf(); return START_NOT_STICKY; }
        goForeground();
        if (restartGps) { restartGps = false; if (gpsOn) gpsStop(); }
        decide();
        updateNote();
        return START_STICKY;
    }

    // тип службы: место (если разрешено) и здоровье (шаги). Без нужного разрешения Android 14 не даст запустить - пробуем по очереди.
    private void goForeground() {
        Notification n = note();
        if (Build.VERSION.SDK_INT >= 34) {
            int health = ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH, loc = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
            boolean canLoc = has(this, Manifest.permission.ACCESS_FINE_LOCATION) || has(this, Manifest.permission.ACCESS_COARSE_LOCATION);
            try { startForeground(NID, n, canLoc ? (health | loc) : health); return; } catch (Exception e) { }
            try { startForeground(NID, n, health); return; } catch (Exception e) { }
            stopSelf();
        } else if (Build.VERSION.SDK_INT >= 29) {
            boolean canLoc = has(this, Manifest.permission.ACCESS_FINE_LOCATION) || has(this, Manifest.permission.ACCESS_COARSE_LOCATION);
            try { startForeground(NID, n, canLoc ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0); } catch (Exception e) { try { startForeground(NID, n); } catch (Exception e2) { } }
        } else {
            startForeground(NID, n);
        }
    }

    static boolean has(Context c, String p) { return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    // ---------- шаги ----------
    private void startSteps() {
        boolean act = Build.VERSION.SDK_INT < 29 || has(this, Manifest.permission.ACTIVITY_RECOGNITION);
        Sensor s = null;
        if (act) {
            s = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER, true); // «будящий» вариант: шаги приходят и при выключенном экране
            if (s == null) s = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        }
        if (s != null) {
            hwSteps = sm.registerListener(this, s, SensorManager.SENSOR_DELAY_NORMAL, 10_000_000);
        }
        if (!hwSteps) {
            Sensor a = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            if (a != null) sm.registerListener(this, a, 40_000); // 25 раз в секунду
        }
        sp.edit().putBoolean("hw", hwSteps).putBoolean("sensor", s != null || sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null).apply();
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        if (e.sensor.getType() == Sensor.TYPE_STEP_COUNTER) {
            long raw = (long) e.values[0];
            onCounter(raw);
        } else if (e.sensor.getType() == Sensor.TYPE_ACCELEROMETER) {
            float x = e.values[0], y = e.values[1], z = e.values[2];
            float m = (float) Math.sqrt(x * x + y * y + z * z);
            accAvg = accAvg * 0.95f + m * 0.05f;
            long now = System.currentTimeMillis();
            if (!accUp && m > accAvg + 1.6f) { accUp = true; }
            else if (accUp && m < accAvg) {
                accUp = false;
                long dt = now - accLastStep;
                if (dt > 260 && dt < 2000) addSteps(1);
                accLastStep = now;
            }
        }
    }
    @Override public void onAccuracyChanged(Sensor s, int a) { }

    // датчик считает шаги с момента включения телефона; переводим в шаги за день
    private void onCounter(long raw) {
        String today = day(System.currentTimeMillis());
        String d = sp.getString("day", "");
        long base = sp.getLong("base", -1), lastRaw = sp.getLong("raw", -1);
        long steps = sp.getLong("steps", 0);
        SharedPreferences.Editor ed = sp.edit();
        if (!today.equals(d)) {
            if (!d.isEmpty()) ed.putLong("s_" + d, steps).putFloat("m_" + d, sp.getFloat("dist", 0)); // итог прошлого дня
            if (lastRaw >= 0 && raw >= lastRaw && !d.isEmpty()) {
                // шаги с последнего замера до полуночи остаются в старом дне, новые - в новом
                long delta = raw - lastRaw;
                if (delta > 0 && delta < 5000) addHour(today, delta);
                ed.putLong("steps", delta < 5000 ? delta : 0);
            } else ed.putLong("steps", 0);
            ed.putString("day", today).putLong("raw", raw).putFloat("dist", 0).apply();
            if (raw > lastRaw && lastRaw >= 0) lastStepAt = System.currentTimeMillis();
            return;
        }
        if (lastRaw < 0 || raw < lastRaw) { // первый запуск или перезагрузка телефона
            ed.putLong("raw", raw).apply();
            return;
        }
        long delta = raw - lastRaw;
        if (delta <= 0) return;
        ed.putLong("raw", raw).putLong("steps", steps + delta).apply();
        addHour(today, delta);
        lastStepAt = System.currentTimeMillis();
        if (!gpsOn) decide();
    }

    private void addSteps(long n) {
        String today = day(System.currentTimeMillis());
        String old = sp.getString("day", "");
        if (!old.isEmpty() && !today.equals(old)) sp.edit().putLong("s_" + old, sp.getLong("steps", 0)).putFloat("m_" + old, sp.getFloat("dist", 0)).apply();
        if (!today.equals(old)) sp.edit().putString("day", today).putLong("steps", 0).putFloat("dist", 0).apply();
        sp.edit().putLong("steps", sp.getLong("steps", 0) + n).apply();
        addHour(today, n);
        lastStepAt = System.currentTimeMillis();
        if (!gpsOn) decide();
    }

    // шаги по часам: строка из 24 чисел через запятую
    private void addHour(String d, long n) {
        String k = "h_" + d;
        String[] a = sp.getString(k, "0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0").split(",");
        int hr = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (a.length != 24) a = "0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0".split(",");
        try { a[hr] = String.valueOf(Long.parseLong(a[hr]) + n); } catch (Exception e) { a[hr] = String.valueOf(n); }
        sp.edit().putString(k, android.text.TextUtils.join(",", a)).apply();
    }

    // ---------- GPS ----------
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            decide();
            updateNote();
            h.postDelayed(this, TICK);
        }
    };

    private void decide() {
        boolean manual = sp.getBoolean("manual", false);
        boolean auto = sp.getBoolean("auto", true);
        boolean moving = System.currentTimeMillis() - lastStepAt < MOVE_WINDOW;
        boolean want = manual || (auto && moving);
        if (!manual && !auto) { stopSelf(); return; }
        if (want && !gpsOn) gpsStart();
        else if (!want && gpsOn) gpsStop();
        if (gpsOn) wl.acquire(TICK * 3); // держим процессор, пока пишем маршрут (Huawei и Xiaomi иначе «усыпляют» GPS при выключенном экране)
    }

    private void gpsStart() {
        if (!has(this, Manifest.permission.ACCESS_FINE_LOCATION) && !has(this, Manifest.permission.ACCESS_COARSE_LOCATION)) return;
        try {
            String prov = lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER
                    : lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null;
            if (prov == null) { sp.edit().putBoolean("gpsOff", true).apply(); return; }
            sp.edit().putBoolean("gpsOff", false).putInt("seg", sp.getInt("seg", 0) + 1).apply();
            lm.requestLocationUpdates(prov, 2000, 3f, this, Looper.getMainLooper());
            gpsOn = true; last = null;
            wl.acquire(TICK * 3);
            updateNote();
        } catch (SecurityException e) {
        } catch (Exception e) { }
    }

    private void gpsStop() {
        try { lm.removeUpdates(this); } catch (Exception e) { }
        gpsOn = false; last = null;
        if (wl.isHeld()) wl.release();
        updateNote();
    }

    @Override
    public void onLocationChanged(Location l) {
        boolean manual = sp.getBoolean("manual", false);
        float acc = l.hasAccuracy() ? l.getAccuracy() : 99;
        if (acc > (manual ? 50 : 35)) return; // слишком неточно (во дворах и между домами)
        long t = l.getTime() > 0 ? l.getTime() : System.currentTimeMillis();
        if (Math.abs(t - System.currentTimeMillis()) > 120_000) t = System.currentTimeMillis();
        String d = day(t);
        if (last != null) {
            float dm = last.distanceTo(l);
            float dt = Math.max(1, (t - lastFixAt) / 1000f);
            float v = dm / dt;
            if (dm < Math.max(3, acc * 0.4f)) return; // стоим на месте: не плодим точки
            if (v < 7f) { // быстрее 25 км/ч - это машина или автобус, расстояние не считаем
                String today = sp.getString("day", "");
                if (d.equals(today)) sp.edit().putFloat("dist", sp.getFloat("dist", 0) + dm).apply();
            }
        }
        last = l; lastFixAt = t;
        String line = t + "," + round(l.getLatitude()) + "," + round(l.getLongitude()) + "," + Math.round(acc) + ","
                + (l.hasSpeed() ? Math.round(l.getSpeed() * 10) / 10f : -1) + "," + (l.hasAltitude() ? Math.round(l.getAltitude()) : 0) + ","
                + sp.getInt("seg", 0) + "," + (manual ? "m" : "a") + "\n";
        try (FileWriter w = new FileWriter(new File(dir(this), d + ".csv"), true)) { w.write(line); } catch (Exception e) { }
    }
    private static String round(double x) { return String.format(Locale.US, "%.6f", x); }
    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }

    // ---------- уведомление ----------
    private Notification note() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel c = new NotificationChannel(CH, "Шаги и маршрут", NotificationManager.IMPORTANCE_LOW);
            c.setShowBadge(false); c.setSound(null, null); c.enableVibration(false);
            nm.createNotificationChannel(c);
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("tab", "walk");
        PendingIntent pi = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        long steps = sp == null ? 0 : (day(System.currentTimeMillis()).equals(sp.getString("day", "")) ? sp.getLong("steps", 0) : 0);
        float km = sp == null ? 0 : (day(System.currentTimeMillis()).equals(sp.getString("day", "")) ? sp.getFloat("dist", 0) / 1000f : 0);
        boolean manual = sp != null && sp.getBoolean("manual", false);
        String title = (manual ? "Прогулка идёт · " : "Шаги: ") + String.format(Locale.forLanguageTag("ru"), "%,d", steps).replace(' ', ' ') + (manual ? " шагов" : "");
        String text = String.format(Locale.forLanguageTag("ru"), "%.1f км", km) + " · " + (gpsOn ? "маршрут пишется" : sp != null && sp.getBoolean("gpsOff", false) ? "включи геолокацию" : "GPS ждёт движения");
        lastNote = title + text;
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_notify).setContentTitle(title).setContentText(text).setOngoing(true).setOnlyAlertOnce(true)
                .setShowWhen(false).setContentIntent(pi);
        if (Build.VERSION.SDK_INT >= 31) b.setCategory(Notification.CATEGORY_WORKOUT); else b.setCategory(Notification.CATEGORY_SERVICE);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    private void updateNote() {
        Notification n = note();
        try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NID, n); } catch (Exception e) { }
    }

    // файлы маршрутов старше 45 дней удаляем
    private void cleanup() {
        String lim = day(System.currentTimeMillis() - 45L * 86_400_000L);
        File[] fs = dir(this).listFiles();
        if (fs != null) for (File f : fs) if (f.getName().compareTo(lim) < 0) f.delete();
        for (String k : sp.getAll().keySet()) if ((k.startsWith("h_") || k.startsWith("s_") || k.startsWith("m_")) && k.substring(2).compareTo(lim) < 0) sp.edit().remove(k).apply();
    }

    // смахнули приложение из недавних: на некоторых прошивках служба умирает вместе с ним - перезапускаемся через 5 секунд
    @Override
    public void onTaskRemoved(Intent root) {
        if (wanted(this) && Build.VERSION.SDK_INT >= 26) {
            try {
                PendingIntent pi = PendingIntent.getForegroundService(this, 7, new Intent(this, TrackService.class), PendingIntent.FLAG_IMMUTABLE);
                ((AlarmManager) getSystemService(ALARM_SERVICE)).set(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 5000, pi);
            } catch (Exception e) { }
        }
        super.onTaskRemoved(root);
    }

    @Override
    public void onDestroy() {
        running = false;
        h.removeCallbacksAndMessages(null);
        try { sm.unregisterListener(this); } catch (Exception e) { }
        gpsStop();
        super.onDestroy();
    }
}
