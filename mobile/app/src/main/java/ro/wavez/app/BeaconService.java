// Owner: Ayan. „Găsește-ți oamenii” fără internet (docs/WAVEZ2.md). Rulează cu o notificare permanentă.
//
// 1. EMITE prin Bluetooth codul anonim al contului (8 octeți, altul în fiecare zi), ca alte telefoane să-l audă.
// 2. ASCULTĂ codurile altor telefoane cu WAVEZ. Dacă are internet, spune serverului „am auzit codul X aici”
//    (POST /api/location/sightings). Nu află al cui e codul.
// 3. Trimite LOCUL acestui telefon și cu aplicația în buzunar (POST /api/me/location). Fără internet ține minte
//    ultimul loc și îl trimite când revine rețeaua.
// 4. Spune paginii deschise ce coduri sunt aproape (evenimentul `wavez:nearby`), ca prietenii să se vadă
//    și când nimeni nu are internet.
package ro.wavez.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class BeaconService extends Service {
    static final String EXTRA_CODE = "code", EXTRA_BASE = "base", EXTRA_COOKIE = "cookie";
    static final String ACTION_STOP = "ro.wavez.app.STOP";
    static volatile boolean running;

    private static final String CHANNEL = "wavez-location";
    private static final int NOTIFICATION_ID = 7;
    private static final int MANUFACTURER = 0xFFFF;            // identificatorul rezervat pentru teste
    private static final byte[] MAGIC = {'W', 'Z'};            // ca să ascultăm doar telefoanele cu WAVEZ
    private static final long TICK_MS = 15_000;
    private static final long PAGE_TICK_MS = 2_000;             // cât de des află pagina cine e aproape (fără rețea, doar pe telefon)
    private static final long HEARD_FOR_MS = 45_000;           // un cod auzit acum mai mult de atât nu mai e „aproape”

    private final Map<String, long[]> heard = new ConcurrentHashMap<>();
    /** cod → {când l-am trimis serverului, cu ce putere}: nu-l retrimitem la fiecare 15 s dacă nu s-a schimbat nimic */
    private final Map<String, long[]> reported = new ConcurrentHashMap<>();
    private static final long REPORT_AGAIN_MS = 30_000;
    private static final long REPORT_RSSI_DELTA = 6;            // dBm: s-a apropiat sau depărtat vizibil  // cod → {când, rssi}
    private HandlerThread thread;
    private Handler handler;
    private String code, base, cookie;
    private BluetoothLeAdvertiser advertiser;
    private AdvertiseCallback advertiseCallback;
    private BluetoothLeScanner scanner;
    private ScanCallback scanCallback;
    private LocationManager locations;
    private LocationListener locationListener;
    private volatile Location lastFix;
    private long lastSentFixTime;
    private boolean signedOut;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("wavez-beacon");
        thread.start();
        handler = new Handler(thread.getLooper());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        String newCode = intent.getStringExtra(EXTRA_CODE);
        base = intent.getStringExtra(EXTRA_BASE);
        cookie = intent.getStringExtra(EXTRA_COOKIE);
        signedOut = false;
        if (newCode == null || !newCode.matches("[0-9a-f]{16}") || base == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!goForeground()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        boolean first = !running;
        running = true;
        if (!newCode.equals(code)) {       // prima pornire sau codul de a doua zi
            code = newCode;
            startAdvertising();
        }
        if (first) {
            startScanning();
            startLocation();
            handler.postDelayed(this::tick, 3_000);
            handler.postDelayed(this::pageTick, PAGE_TICK_MS);
        }
        return START_NOT_STICKY;   // repornit din fundal, Android nu l-ar lăsa să ceară locația; îl repornește pagina
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacksAndMessages(null);
        stopAdvertising();
        stopScanning();
        if (locations != null && locationListener != null) locations.removeUpdates(locationListener);
        thread.quitSafely();
        super.onDestroy();
    }

    private boolean has(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean canUseBle() {
        return Build.VERSION.SDK_INT < 31
                ? has(Manifest.permission.ACCESS_FINE_LOCATION)
                : has(Manifest.permission.BLUETOOTH_SCAN) && has(Manifest.permission.BLUETOOTH_ADVERTISE);
    }

    private boolean canUseLocation() {
        return has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION);
    }

    // ------------------------------------------------ notificarea permanentă

    private boolean goForeground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.channel_name),
                NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
                PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1,
                new Intent(this, BeaconService.class).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setContentTitle(getString(R.string.notif_title))
                .setContentText(getString(R.string.notif_text))
                .setStyle(new Notification.BigTextStyle().bigText(getString(R.string.notif_text)))
                .setContentIntent(open)
                .setOngoing(true)
                .addAction(new Notification.Action.Builder(null, getString(R.string.notif_stop), stop).build())
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                int type = 0;   // doar tipurile pentru care avem permisiunile, altfel Android refuză pornirea
                if (canUseLocation()) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
                if (Build.VERSION.SDK_INT < 34 || canUseBle()) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE;
                if (type == 0) return false;
                startForeground(NOTIFICATION_ID, n, type);
            } else {
                startForeground(NOTIFICATION_ID, n);
            }
            return true;
        } catch (RuntimeException e) {   // de exemplu pornit din fundal pe Android 12+
            return false;
        }
    }

    // ------------------------------------------------ Bluetooth: emite și ascultă

    private static byte[] payload(String hex) {
        byte[] out = new byte[MAGIC.length + hex.length() / 2];
        System.arraycopy(MAGIC, 0, out, 0, MAGIC.length);
        for (int i = 0; i < hex.length() / 2; i++)
            out[MAGIC.length + i] = (byte) Integer.parseInt(hex.substring(2 * i, 2 * i + 2), 16);
        return out;
    }

    private BluetoothAdapter adapter() {
        BluetoothManager bm = getSystemService(BluetoothManager.class);
        BluetoothAdapter a = bm == null ? null : bm.getAdapter();
        return a != null && a.isEnabled() ? a : null;
    }

    @SuppressLint("MissingPermission")
    private void startAdvertising() {
        stopAdvertising();
        BluetoothAdapter a = canUseBle() ? adapter() : null;
        if (a == null) return;
        try {
            advertiser = a.getBluetoothLeAdvertiser();
            if (advertiser == null) return;   // telefonul nu poate emite
            AdvertiseSettings settings = new AdvertiseSettings.Builder()
                    .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
                    .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
                    .setConnectable(false)
                    .setTimeout(0)
                    .build();
            AdvertiseData data = new AdvertiseData.Builder()
                    .setIncludeDeviceName(false)
                    .setIncludeTxPowerLevel(false)
                    .addManufacturerData(MANUFACTURER, payload(code))
                    .build();
            advertiseCallback = new AdvertiseCallback() { };
            advertiser.startAdvertising(settings, data, advertiseCallback);
        } catch (RuntimeException ignored) {
            advertiser = null;
        }
    }

    @SuppressLint("MissingPermission")
    private void stopAdvertising() {
        try {
            if (advertiser != null && advertiseCallback != null) advertiser.stopAdvertising(advertiseCallback);
        } catch (RuntimeException ignored) {
        }
        advertiser = null;
        advertiseCallback = null;
    }

    @SuppressLint("MissingPermission")
    private void startScanning() {
        BluetoothAdapter a = canUseBle() ? adapter() : null;
        if (a == null) return;
        try {
            scanner = a.getBluetoothLeScanner();
            if (scanner == null) return;
            ScanFilter filter = new ScanFilter.Builder()
                    .setManufacturerData(MANUFACTURER, MAGIC, new byte[]{(byte) 0xFF, (byte) 0xFF})
                    .build();
            ScanSettings settings = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build();
            scanCallback = new ScanCallback() {
                @Override
                public void onScanResult(int callbackType, ScanResult result) {
                    if (result.getScanRecord() == null) return;
                    byte[] d = result.getScanRecord().getManufacturerSpecificData(MANUFACTURER);
                    if (d == null || d.length != MAGIC.length + 8 || d[0] != MAGIC[0] || d[1] != MAGIC[1]) return;
                    StringBuilder hex = new StringBuilder();
                    for (int i = MAGIC.length; i < d.length; i++) hex.append(String.format("%02x", d[i]));
                    if (!hex.toString().equals(code))
                        heard.put(hex.toString(), new long[]{System.currentTimeMillis(), result.getRssi()});
                }
            };
            scanner.startScan(Collections.singletonList(filter), settings, scanCallback);
        } catch (RuntimeException ignored) {
            scanner = null;
        }
    }

    @SuppressLint("MissingPermission")
    private void stopScanning() {
        try {
            if (scanner != null && scanCallback != null) scanner.stopScan(scanCallback);
        } catch (RuntimeException ignored) {
        }
        scanner = null;
        scanCallback = null;
    }

    // ------------------------------------------------ locația acestui telefon

    @SuppressLint("MissingPermission")
    private void startLocation() {
        if (!canUseLocation()) return;
        locations = getSystemService(LocationManager.class);
        locationListener = new LocationListener() {   // toate metodele: pe Android 8–10 nu au variantă implicită
            @Override public void onLocationChanged(Location fix) { lastFix = fix; }
            @Override public void onStatusChanged(String provider, int status, android.os.Bundle extras) { }
            @Override public void onProviderEnabled(String provider) { }
            @Override public void onProviderDisabled(String provider) { }
        };
        try {
            for (String provider : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                if (!locations.isProviderEnabled(provider)) continue;
                Location known = locations.getLastKnownLocation(provider);
                if (known != null && (lastFix == null || known.getTime() > lastFix.getTime())) lastFix = known;
                locations.requestLocationUpdates(provider, 10_000, 10, locationListener, thread.getLooper());
            }
        } catch (RuntimeException ignored) {
        }
    }

    // ------------------------------------------------ la fiecare 15 secunde

    private void tick() {
        if (!running) return;
        try {
            long now = System.currentTimeMillis();
            heard.values().removeIf(v -> now - v[0] > HEARD_FOR_MS);
            tellPage(now);
            Location fix = lastFix;
            if (!signedOut && fix != null && fix.getTime() > lastSentFixTime) {   // rămas netrimis fără internet: pleacă acum, cu ora lui
                JSONObject body = point(fix).put("at", Instant.ofEpochMilli(fix.getTime()).toString());
                if (post("/api/me/location", body)) lastSentFixTime = fix.getTime();
            }
            if (!signedOut && !heard.isEmpty()) {
                // doar codurile noi, cele netrimise de 30 s sau cele auzite acum mult mai tare/încet: mai puține cereri la server
                JSONArray codes = new JSONArray(), power = new JSONArray();
                reported.values().removeIf(v -> now - v[0] > HEARD_FOR_MS);
                for (Map.Entry<String, long[]> e : heard.entrySet()) {
                    if (codes.length() >= 30) break;                       // serverul primește cel mult 30 de coduri pe cerere
                    long[] r = reported.get(e.getKey());
                    long rssi = e.getValue()[1];
                    if (r != null && now - r[0] < REPORT_AGAIN_MS && Math.abs(rssi - r[1]) < REPORT_RSSI_DELTA) continue;
                    codes.put(e.getKey());
                    power.put(rssi);
                }
                if (codes.length() > 0) {
                    JSONObject body = fix != null && now - fix.getTime() < 120_000 ? point(fix) : new JSONObject();
                    if (post("/api/location/sightings", body.put("codes", codes).put("rssi", power)))
                        for (int i = 0; i < codes.length(); i++)
                            reported.put(codes.getString(i), new long[]{now, power.getLong(i)});
                }
            }
        } catch (Exception ignored) {   // o cerere eșuată nu oprește serviciul
        }
        handler.postDelayed(this::tick, TICK_MS);
    }

    /** Doar pentru pagina deschisă: cine e aproape și cât de tare se aude, des, ca distanța să se vadă schimbându-se. */
    private void pageTick() {
        if (!running) return;
        try {
            long now = System.currentTimeMillis();
            heard.values().removeIf(v -> now - v[0] > HEARD_FOR_MS);
            tellPage(now);
        } catch (Exception ignored) {
        }
        handler.postDelayed(this::pageTick, PAGE_TICK_MS);
    }

    private static JSONObject point(Location fix) throws Exception {
        return new JSONObject().put("lat", fix.getLatitude()).put("lng", fix.getLongitude())
                .put("accuracy", Math.round(fix.getAccuracy()));
    }

    private void tellPage(long now) throws Exception {
        MainActivity page = MainActivity.current;
        if (page == null) return;
        JSONArray list = new JSONArray();
        for (Map.Entry<String, long[]> e : heard.entrySet())
            list.put(new JSONObject().put("code", e.getKey()).put("rssi", e.getValue()[1])
                    .put("at", Instant.ofEpochMilli(e.getValue()[0]).toString()));
        page.emit("wavez:nearby", new JSONObject().put("codes", list).put("at", Instant.ofEpochMilli(now).toString()));
    }

    /** true dacă serverul a primit cererea. Fără internet întoarce false, iar locul rămâne de trimis. */
    private boolean post(String path, JSONObject body) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + path).openConnection();
            c.setConnectTimeout(8_000);
            c.setReadTimeout(8_000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            if (cookie != null) c.setRequestProperty("Cookie", cookie);
            try (OutputStream out = c.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            int status = c.getResponseCode();
            if (status == 401) signedOut = true;   // sesiunea a expirat: nu mai trimitem până repornește pagina serviciul
            return status < 500 && status != 429;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }
}
