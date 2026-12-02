package com.chocoloom.admin;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int REQ_NOTIF_PERMISSION = 4001;

    private final BroadcastReceiver orderUiReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            String orderNum = intent.getStringExtra("order_number");
            String statusUpdated = intent.getStringExtra("status_updated");
            notifyWebViewOrder(orderNum, statusUpdated == null);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestNotificationPermissionIfNeeded();
        startOrderMonitorService();
        handleLaunchIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        OrderMonitorService.stopSiren(this);
        handleLaunchIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        OrderMonitorService.stopSiren(this);
        IntentFilter filter = new IntentFilter(OrderMonitorService.ACTION_NEW_ORDER_UI);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(orderUiReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(orderUiReceiver, filter);
        }
        notifyWebViewOrder(null, false);
    }

    @Override
    public void onPause() {
        try {
            unregisterReceiver(orderUiReceiver);
        } catch (Exception ignored) { }
        super.onPause();
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_NOTIF_PERMISSION
                );
            }
        }
    }

    private void startOrderMonitorService() {
        Intent serviceIntent = new Intent(this, OrderMonitorService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ContextCompat.startForegroundService(this, serviceIntent);
        } else {
            startService(serviceIntent);
        }
    }

    private void handleLaunchIntent(Intent intent) {
        if (intent == null) return;
        String orderNum = intent.getStringExtra("openOrder");
        if (orderNum != null && !orderNum.isEmpty()) {
            notifyWebViewOrder(orderNum, true);
        }
    }

    private void notifyWebViewOrder(String orderNum, boolean triggerPopup) {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        String safeOrder = (orderNum != null) ? orderNum.replace("'", "") : "";
        String js = "if (typeof window.onAndroidOrderEvent === 'function') { window.onAndroidOrderEvent('" + safeOrder + "', " + triggerPopup + "); }";
        getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
    }
}
