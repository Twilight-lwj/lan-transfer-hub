package com.lwj.lantransfer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/** 常驻通知的前台服务：让内嵌 Node 的传输服务在退到后台后仍保持运行。 */
public class HubService extends Service {
  private static final String CHANNEL_ID = "lth-run";
  private static final int NOTIFY_ID = 1;

  @Override
  public void onCreate() {
    super.onCreate();
    createChannel();
    Notification.Builder b;
    if (Build.VERSION.SDK_INT >= 26) b = new Notification.Builder(this, CHANNEL_ID);
    else b = new Notification.Builder(this);
    Intent open = new Intent(this, MainActivity.class);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
    PendingIntent pi = PendingIntent.getActivity(this, 0, open, flags);
    b.setSmallIcon(R.drawable.ic_stat_lth)
        .setContentTitle(getString(R.string.notify_title))
        .setContentText(getString(R.string.notify_running))
        .setContentIntent(pi)
        .setOngoing(true)
        .setShowWhen(false);
    startForeground(NOTIFY_ID, b.build());
  }

  private void createChannel() {
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
      if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, getString(R.string.notify_channel), NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
      }
    }
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    return START_NOT_STICKY;
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}
