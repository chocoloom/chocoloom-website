package com.chocoloom.admin;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class OrderMonitorService extends Service {
    public static final String CHANNEL_MONITOR = "chocoloom_bg_monitor";
    public static final String CHANNEL_ALERT = "chocoloom_new_order_siren_v2";
    public static final int MONITOR_NOTIF_ID = 1001;
    public static final int ALERT_NOTIF_ID_BASE = 2000;

    public static final String SUPABASE_URL = "https://icedyeuagmkgitkoznxr.supabase.co";
    public static final String SUPABASE_ANON_KEY = "sb_publishable_NI0EpHVxbjk7gW5W8_1lXw_rhcmDwlY";
    public static final String ACTION_NEW_ORDER_UI = "com.chocoloom.admin.NEW_ORDER_UI";
    public static final String ACTION_STOP_SIREN = "com.chocoloom.admin.STOP_SIREN";

    private static MediaPlayer sirenPlayer;
    private static Vibrator activeVibrator;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private boolean isRunning = false;
    private boolean initialSeedDone = false;
    private final Set<String> seenOrders = new HashSet<>();

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isRunning) return;
            executor.execute(() -> checkSupabaseOrders());
            handler.postDelayed(this, 5000);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannels();
        loadSeenOrders();
        startForeground(MONITOR_NOTIF_ID, buildMonitorNotification());
        isRunning = true;
        handler.post(pollRunnable);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP_SIREN.equals(intent.getAction())) {
            stopSiren(this);
        }
        if (!isRunning) {
            isRunning = true;
            handler.post(pollRunnable);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        handler.removeCallbacks(pollRunnable);
        stopSiren(this);
        executor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        Intent restartIntent = new Intent(getApplicationContext(), OrderMonitorService.class);
        restartIntent.setPackage(getPackageName());
        PendingIntent restartPi = PendingIntent.getService(
            getApplicationContext(),
            1002,
            restartIntent,
            PendingIntent.FLAG_ONE_SHOT | PendingIntent.FLAG_IMMUTABLE
        );
        AlarmManager alarmManager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            alarmManager.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 1000, restartPi);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm == null) return;

            NotificationChannel monitorCh = new NotificationChannel(
                CHANNEL_MONITOR,
                "Background Order Listener",
                NotificationManager.IMPORTANCE_LOW
            );
            monitorCh.setDescription("Keeps Chocoloom Admin connected in background to receive orders");
            monitorCh.setShowBadge(false);
            nm.createNotificationChannel(monitorCh);

            NotificationChannel alertCh = new NotificationChannel(
                CHANNEL_ALERT,
                "New Order Siren Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            alertCh.setDescription("Urgent siren & popup alert when a new customer order arrives");
            alertCh.enableVibration(true);
            alertCh.setVibrationPattern(new long[]{0, 500, 200, 500, 200, 700});
            alertCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmUri == null) {
                alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            }
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            alertCh.setSound(alarmUri, audioAttrs);
            nm.createNotificationChannel(alertCh);
        }
    }

    private Notification buildMonitorNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            this, 0, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_MONITOR)
            .setContentTitle("Chocoloom Admin • Live Orders Active")
            .setContentText("Listening in background for new bakery orders...")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pi)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();
    }

    private void loadSeenOrders() {
        SharedPreferences prefs = getSharedPreferences("chocoloom_bg_prefs", MODE_PRIVATE);
        Set<String> saved = prefs.getStringSet("seen_orders", null);
        if (saved != null && !saved.isEmpty()) {
            seenOrders.addAll(saved);
            initialSeedDone = true;
        }
    }

    private void saveSeenOrders() {
        SharedPreferences prefs = getSharedPreferences("chocoloom_bg_prefs", MODE_PRIVATE);
        prefs.edit().putStringSet("seen_orders", new HashSet<>(seenOrders)).apply();
    }

    private void checkSupabaseOrders() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wakeLock = null;
        HttpURLConnection conn = null;
        try {
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "chocoloom:OrderPollLock");
                wakeLock.acquire(8000);
            }
            URL url = new URL(SUPABASE_URL + "/rest/v1/orders?select=order_number,customer_name,final_total,status,created_at&order=created_at.desc&limit=10");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setRequestProperty("apikey", SUPABASE_ANON_KEY);
            conn.setRequestProperty("Authorization", "Bearer " + SUPABASE_ANON_KEY);

            int code = conn.getResponseCode();
            if (code == 200) {
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
                reader.close();

                JSONArray arr = new JSONArray(sb.toString());
                if (!initialSeedDone) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject obj = arr.getJSONObject(i);
                        String orderNum = obj.optString("order_number", "");
                        if (!orderNum.isEmpty()) seenOrders.add(orderNum);
                    }
                    initialSeedDone = true;
                    saveSeenOrders();
                    return;
                }

                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.getJSONObject(i);
                    String orderNum = obj.optString("order_number", "");
                    String status = obj.optString("status", "Confirmed");
                    if (!orderNum.isEmpty() && !seenOrders.contains(orderNum)) {
                        seenOrders.add(orderNum);
                        saveSeenOrders();
                        if ("Confirmed".equalsIgnoreCase(status)) {
                            String customer = obj.optString("customer_name", "Customer");
                            double total = obj.optDouble("final_total", 0);
                            handler.post(() -> triggerNewOrderAlert(orderNum, customer, total));
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
            try {
                if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
            } catch (Exception ignored) { }
        }
    }

    private void triggerNewOrderAlert(String orderNum, String customer, double total) {
        startSiren(this);

        int notifId = ALERT_NOTIF_ID_BASE + Math.abs(orderNum.hashCode() % 900);

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra("openOrder", orderNum);
        PendingIntent openPi = PendingIntent.getActivity(
            this, notifId, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent acceptIntent = new Intent(this, OrderActionReceiver.class);
        acceptIntent.setAction(OrderActionReceiver.ACTION_ACCEPT_ORDER);
        acceptIntent.putExtra("order_number", orderNum);
        acceptIntent.putExtra("notif_id", notifId);
        PendingIntent acceptPi = PendingIntent.getBroadcast(
            this, notifId + 1, acceptIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent rejectIntent = new Intent(this, OrderActionReceiver.class);
        rejectIntent.setAction(OrderActionReceiver.ACTION_REJECT_ORDER);
        rejectIntent.putExtra("order_number", orderNum);
        rejectIntent.putExtra("notif_id", notifId);
        PendingIntent rejectPi = PendingIntent.getBroadcast(
            this, notifId + 2, rejectIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String totalStr = "₹" + Math.round(total);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ALERT)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("🔔 NEW ORDER #" + orderNum + " • " + totalStr)
            .setContentText("From " + customer + " — Tap to view or Accept / Reject")
            .setStyle(new NotificationCompat.BigTextStyle()
                .bigText("Customer: " + customer + "\nOrder Total: " + totalStr + "\nTap Accept to send to Kitchen or Reject to cancel."))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setOngoing(true)
            .setFullScreenIntent(openPi, true)
            .setContentIntent(openPi)
            .addAction(android.R.drawable.ic_menu_send, "✅ Accept", acceptPi)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "❌ Reject", rejectPi);

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(notifId, builder.build());
        }

        // Notify MainActivity if foregrounded
        Intent uiBroadcast = new Intent(ACTION_NEW_ORDER_UI);
        uiBroadcast.setPackage(getPackageName());
        uiBroadcast.putExtra("order_number", orderNum);
        sendBroadcast(uiBroadcast);
    }

    public static synchronized void startSiren(Context context) {
        try {
            stopSiren(context);
            Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmUri == null) {
                alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            }
            if (alarmUri != null) {
                sirenPlayer = new MediaPlayer();
                sirenPlayer.setDataSource(context.getApplicationContext(), alarmUri);
                sirenPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                sirenPlayer.setLooping(true);
                sirenPlayer.prepare();
                sirenPlayer.start();
            }

            Vibrator v = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                activeVibrator = v;
                long[] pattern = {0, 500, 250, 500, 250, 700};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    v.vibrate(pattern, 0);
                }
            }
        } catch (Exception ignored) { }
    }

    public static synchronized void stopSiren(Context context) {
        try {
            if (sirenPlayer != null) {
                if (sirenPlayer.isPlaying()) sirenPlayer.stop();
                sirenPlayer.release();
                sirenPlayer = null;
            }
        } catch (Exception ignored) {
            sirenPlayer = null;
        }
        try {
            if (activeVibrator != null) {
                activeVibrator.cancel();
                activeVibrator = null;
            }
        } catch (Exception ignored) { }
    }
}

