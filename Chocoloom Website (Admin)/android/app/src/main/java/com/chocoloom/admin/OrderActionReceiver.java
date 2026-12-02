package com.chocoloom.admin;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.Executors;

public class OrderActionReceiver extends BroadcastReceiver {
    public static final String ACTION_ACCEPT_ORDER = "com.chocoloom.admin.ACCEPT_ORDER";
    public static final String ACTION_REJECT_ORDER = "com.chocoloom.admin.REJECT_ORDER";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String orderNumber = intent.getStringExtra("order_number");
        int notifId = intent.getIntExtra("notif_id", -1);

        // Immediately silence the siren
        OrderMonitorService.stopSiren(context);

        if (notifId != -1) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(notifId);
        }

        if (orderNumber == null || orderNumber.isEmpty()) return;

        final String newStatus;
        final String toastMsg;
        if (ACTION_ACCEPT_ORDER.equals(action)) {
            newStatus = "Preparing";
            toastMsg = "Order #" + orderNumber + " Accepted & Sent to Kitchen!";
        } else if (ACTION_REJECT_ORDER.equals(action)) {
            newStatus = "Cancelled";
            toastMsg = "Order #" + orderNumber + " Rejected";
        } else {
            return;
        }

        Toast.makeText(context, toastMsg, Toast.LENGTH_LONG).show();

        final PendingResult pendingResult = goAsync();
        Executors.newSingleThreadExecutor().execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(OrderMonitorService.SUPABASE_URL + "/rest/v1/orders?order_number=eq." + orderNumber);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("PATCH");
                conn.setDoOutput(true);
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("apikey", OrderMonitorService.SUPABASE_ANON_KEY);
                conn.setRequestProperty("Authorization", "Bearer " + OrderMonitorService.SUPABASE_ANON_KEY);
                conn.setRequestProperty("Content-Type", "application/json");

                SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));

                JSONObject body = new JSONObject();
                body.put("status", newStatus);
                body.put("updated_at", sdf.format(new Date()));

                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body.toString().getBytes("UTF-8"));
                }
                conn.getResponseCode();

                // Tell MainActivity to refresh orders if open
                Intent uiRefresh = new Intent(OrderMonitorService.ACTION_NEW_ORDER_UI);
                uiRefresh.setPackage(context.getPackageName());
                uiRefresh.putExtra("order_number", orderNumber);
                uiRefresh.putExtra("status_updated", newStatus);
                context.sendBroadcast(uiRefresh);
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
                pendingResult.finish();
            }
        });
    }
}

