import fs from 'node:fs';
import path from 'node:path';

const androidRoot = process.argv[2] || 'android';
const rawDir = path.join(androidRoot, 'app/src/main/res/raw');
const pkgDir = path.join(androidRoot, 'app/src/main/java/id/jurnale/app');
const manifestPath = path.join(androidRoot, 'app/src/main/AndroidManifest.xml');

fs.mkdirSync(rawDir, { recursive: true });
fs.mkdirSync(pkgDir, { recursive: true });

// 1. Generate 5 WAV alarm sounds matching src/utils/alarmAudio.ts presets
const sampleRate = 22050;
function writeWav(filePath, durationSec, renderSample) {
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const s = Math.max(-1, Math.min(1, renderSample(t)));
    buf.writeInt16LE(Math.round(s * 28000), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

const tri = (phase) => 2 * Math.abs(2 * (phase - Math.floor(phase + 0.5))) - 1;
const env = (t, start, dur) => {
  if (t < start || t > start + dur) return 0;
  const u = (t - start) / dur;
  return u < 0.08 ? u / 0.08 : Math.exp(-3.5 * (u - 0.08));
};

writeWav(path.join(rawDir, 'alarm_bell.wav'), 1.8, (t) => {
  let v = 0;
  for (const st of [0, 0.34, 0.78, 1.12]) {
    const e = env(t, st, 0.28);
    if (e > 0) v += e * (0.65 * tri(880 * t) + 0.35 * Math.sin(2 * Math.PI * 1318.5 * t));
  }
  return v * 0.8;
});

writeWav(path.join(rawDir, 'alarm_chime.wav'), 1.8, (t) => {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  let v = 0;
  notes.forEach((f, idx) => {
    const e = env(t, idx * 0.2, 0.65);
    if (e > 0) v += e * (0.8 * Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(2 * Math.PI * f * 2 * t));
  });
  return v * 0.75;
});

writeWav(path.join(rawDir, 'alarm_marimba.wav'), 1.6, (t) => {
  const notes = [392, 493.88, 587.33, 783.99, 587.33, 783.99];
  let v = 0;
  notes.forEach((f, idx) => {
    const e = env(t, idx * 0.16, 0.22);
    if (e > 0) v += e * tri(f * t);
  });
  return v * 0.8;
});

writeWav(path.join(rawDir, 'alarm_digital.wav'), 1.8, (t) => {
  const beats = [0, 0.18, 0.36, 0.54, 0.92, 1.1, 1.28, 1.46];
  let v = 0;
  beats.forEach((st, idx) => {
    const e = env(t, st, 0.13);
    if (e > 0) {
      const f = idx % 2 === 0 ? 1046.5 : 1318.5;
      v += e * (Math.sin(2 * Math.PI * f * t) >= 0 ? 0.5 : -0.5);
    }
  });
  return v * 0.75;
});

writeWav(path.join(rawDir, 'alarm_gentle.wav'), 2.0, (t) => {
  const notes = [349.23, 440, 523.25, 659.25];
  let v = 0;
  notes.forEach((f, idx) => {
    const e = env(t, idx * 0.26, 0.95);
    if (e > 0) v += e * Math.sin(2 * Math.PI * f * t);
  });
  return v * 0.65;
});

// 2. Write JurnaleAlarmReceiver.java
fs.writeFileSync(
  path.join(pkgDir, 'JurnaleAlarmReceiver.java'),
  `package id.jurnale.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;

public class JurnaleAlarmReceiver extends BroadcastReceiver {
  public static final String ACTION_FIRE_ALARM = "id.jurnale.app.ACTION_FIRE_ALARM";
  public static final String ACTION_STOP_ALARM = "id.jurnale.app.ACTION_STOP_ALARM";
  private static final String CHANNEL_ID = "jurnale_fullscreen_alarm_v1";
  private static final int NOTIFICATION_ID = 7001;

  private static MediaPlayer activePlayer;
  private static Vibrator activeVibrator;
  private static Handler autoStopHandler;

  @Override
  public void onReceive(Context context, Intent intent) {
    if (intent == null) return;
    String action = intent.getAction();
    if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
      rescheduleAllFromPrefs(context);
      return;
    }
    if (ACTION_STOP_ALARM.equals(action)) {
      stopRinging(context);
      return;
    }

    PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
    PowerManager.WakeLock wakeLock = null;
    if (pm != null) {
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jurnale:alarmWake");
      wakeLock.acquire(20000L);
    }

    try {
      String soundId = intent.getStringExtra("alarm_sound");
      if (soundId == null || soundId.isEmpty()) soundId = "bell";
      boolean vibrate = intent.getBooleanExtra("alarm_vibrate", true);
      boolean fullScreen = intent.getBooleanExtra("alarm_fullscreen", true);

      startRinging(context, soundId, vibrate);

      String title = intent.getStringExtra("alarm_title");
      if (title == null || title.isEmpty()) title = "Pengingat JurnalE";
      String subtitle = intent.getStringExtra("alarm_subtitle");
      if (subtitle == null || subtitle.isEmpty()) subtitle = "Alarm Mengajar";
      String detail = intent.getStringExtra("alarm_detail");
      if (detail == null) detail = "";

      Intent launchIntent = new Intent(context, MainActivity.class);
      launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      launchIntent.putExtras(intent);
      launchIntent.putExtra("jurnale_alarm_launch", true);

      int reqCode = intent.getIntExtra("alarm_req_code", 7001);
      PendingIntent fullScreenPi = PendingIntent.getActivity(
        context,
        reqCode + 1000,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
      );

      Intent stopIntent = new Intent(context, JurnaleAlarmReceiver.class);
      stopIntent.setAction(ACTION_STOP_ALARM);
      PendingIntent stopPi = PendingIntent.getBroadcast(
        context,
        7999,
        stopIntent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
      );

      NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm != null && Build.VERSION.SDK_INT >= 26) {
        NotificationChannel ch = new NotificationChannel(
          CHANNEL_ID,
          "Alarm Layar Penuh JurnalE",
          NotificationManager.IMPORTANCE_HIGH
        );
        ch.setDescription("Alarm jadwal mengajar dan pengingat tampil di layar terkunci");
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ch.enableVibration(vibrate);
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
      }

      NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(context.getApplicationInfo().icon)
        .setContentTitle(title)
        .setContentText(detail.isEmpty() ? subtitle : detail)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setAutoCancel(true)
        .setContentIntent(fullScreenPi)
        .setDeleteIntent(stopPi)
        .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Matikan", stopPi);

      if (fullScreen) {
        builder.setFullScreenIntent(fullScreenPi, true);
      }

      if (nm != null) {
        nm.notify(NOTIFICATION_ID, builder.build());
      }

      int repeatDays = intent.getIntExtra("alarm_repeat_days", 0);
      if (repeatDays > 0) {
        long prevTrigger = intent.getLongExtra("alarm_trigger_at", System.currentTimeMillis());
        long step = repeatDays * 86400000L;
        long nextTrigger = prevTrigger + step;
        while (nextTrigger <= System.currentTimeMillis()) {
          nextTrigger += step;
        }
        scheduleSingleAlarm(context, intent, nextTrigger);
      }
    } finally {
      if (wakeLock != null && wakeLock.isHeld()) {
        try {
          wakeLock.release();
        } catch (Exception ignored) {}
      }
    }
  }

  public static synchronized void startRinging(Context context, String soundId, boolean vibrate) {
    stopAudioAndVibrate();
    try {
      int rawId = context.getResources().getIdentifier("alarm_" + soundId, "raw", context.getPackageName());
      Uri soundUri = rawId != 0
        ? Uri.parse("android.resource://" + context.getPackageName() + "/" + rawId)
        : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);

      MediaPlayer mp = new MediaPlayer();
      mp.setAudioAttributes(
        new AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      );
      mp.setDataSource(context.getApplicationContext(), soundUri);
      mp.setLooping(true);
      mp.prepare();
      mp.start();
      activePlayer = mp;
    } catch (Exception ignored) {}

    if (vibrate) {
      try {
        Vibrator vib = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        if (vib != null && vib.hasVibrator()) {
          long[] pattern = new long[]{0, 450, 220, 450, 220, 650};
          if (Build.VERSION.SDK_INT >= 26) {
            vib.vibrate(VibrationEffect.createWaveform(pattern, 0));
          } else {
            vib.vibrate(pattern, 0);
          }
          activeVibrator = vib;
        }
      } catch (Exception ignored) {}
    }

    autoStopHandler = new Handler(Looper.getMainLooper());
    final Context appCtx = context.getApplicationContext();
    autoStopHandler.postDelayed(() -> stopRinging(appCtx), 60000L);
  }

  private static synchronized void stopAudioAndVibrate() {
    if (autoStopHandler != null) {
      autoStopHandler.removeCallbacksAndMessages(null);
      autoStopHandler = null;
    }
    if (activePlayer != null) {
      try {
        if (activePlayer.isPlaying()) activePlayer.stop();
        activePlayer.release();
      } catch (Exception ignored) {}
      activePlayer = null;
    }
    if (activeVibrator != null) {
      try {
        activeVibrator.cancel();
      } catch (Exception ignored) {}
      activeVibrator = null;
    }
  }

  public static synchronized void stopRinging(Context context) {
    stopAudioAndVibrate();
    NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm != null) {
      nm.cancel(NOTIFICATION_ID);
    }
  }

  public static void scheduleSingleAlarm(Context context, Intent baseIntent, long triggerAt) {
    AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;

    int reqCode = baseIntent.getIntExtra("alarm_req_code", 6001);
    Intent fireIntent = new Intent(context, JurnaleAlarmReceiver.class);
    fireIntent.setAction(ACTION_FIRE_ALARM);
    fireIntent.putExtras(baseIntent);
    fireIntent.putExtra("alarm_trigger_at", triggerAt);

    PendingIntent pi = PendingIntent.getBroadcast(
      context,
      reqCode,
      fireIntent,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
    );

    Intent showIntent = new Intent(context, MainActivity.class);
    PendingIntent showPi = PendingIntent.getActivity(
      context,
      6000,
      showIntent,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
    );

    am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAt, showPi), pi);
  }

  public static void rescheduleAllFromPrefs(Context context) {
    try {
      SharedPreferences prefs = context.getSharedPreferences("jurnale_alarms", Context.MODE_PRIVATE);
      String raw = prefs.getString("alarms_json", "[]");
      String soundId = prefs.getString("sound_id", "bell");
      boolean fullScreen = prefs.getBoolean("fullscreen", true);
      boolean vibrate = prefs.getBoolean("vibrate", true);
      JSONArray arr = new JSONArray(raw);
      long now = System.currentTimeMillis();
      for (int i = 0; i < arr.length(); i++) {
        JSONObject obj = arr.optJSONObject(i);
        if (obj == null) continue;
        long triggerAt = obj.optLong("triggerAt", 0);
        int repeatDays = obj.optInt("repeatDays", 0);
        if (repeatDays > 0 && triggerAt <= now) {
          long step = repeatDays * 86400000L;
          while (triggerAt <= now) triggerAt += step;
        }
        if (triggerAt <= now) continue;

        Intent it = new Intent(context, JurnaleAlarmReceiver.class);
        it.putExtra("alarm_id", obj.optString("id"));
        it.putExtra("alarm_req_code", obj.optInt("reqCode", 6001 + i));
        it.putExtra("alarm_kind", obj.optString("kind", "pengingat"));
        it.putExtra("alarm_title", obj.optString("title"));
        it.putExtra("alarm_subtitle", obj.optString("subtitle"));
        it.putExtra("alarm_time", obj.optString("timeLabel"));
        it.putExtra("alarm_detail", obj.optString("detail"));
        it.putExtra("alarm_kelas_id", obj.optString("kelasId"));
        it.putExtra("alarm_mapel", obj.optString("mapel"));
        it.putExtra("alarm_target_id", obj.optString("targetId"));
        it.putExtra("alarm_repeat_days", repeatDays);
        it.putExtra("alarm_sound", soundId);
        it.putExtra("alarm_fullscreen", fullScreen);
        it.putExtra("alarm_vibrate", vibrate);
        scheduleSingleAlarm(context, it, triggerAt);
      }
    } catch (Exception ignored) {}
  }
}
`
);

// 3. Write JurnaleAlarmPlugin.java
fs.writeFileSync(
  path.join(pkgDir, 'JurnaleAlarmPlugin.java'),
  `package id.jurnale.app;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "JurnaleAlarm")
public class JurnaleAlarmPlugin extends Plugin {
  private static JurnaleAlarmPlugin activeInstance;
  private static JSONObject pendingLaunchAlarm;

  @Override
  public void load() {
    activeInstance = this;
  }

  public static void setPendingLaunchAlarm(JSONObject payload) {
    pendingLaunchAlarm = payload;
    if (activeInstance != null && activeInstance.getBridge() != null && payload != null) {
      activeInstance.getBridge().triggerWindowJSEvent("jurnale-native-alarm", payload.toString());
    }
  }

  @PluginMethod
  public void scheduleAlarms(PluginCall call) {
    Context ctx = getContext();
    JSArray alarms = call.getArray("alarms");
    String soundId = call.getString("soundId", "bell");
    boolean fullScreen = Boolean.TRUE.equals(call.getBoolean("fullScreenEnabled", true));
    boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrateEnabled", true));

    cancelRange(ctx, 6001, 6100);

    SharedPreferences prefs = ctx.getSharedPreferences("jurnale_alarms", Context.MODE_PRIVATE);
    prefs.edit()
      .putString("alarms_json", alarms != null ? alarms.toString() : "[]")
      .putString("sound_id", soundId)
      .putBoolean("fullscreen", fullScreen)
      .putBoolean("vibrate", vibrate)
      .apply();

    JurnaleAlarmReceiver.rescheduleAllFromPrefs(ctx);
    call.resolve();
  }

  @PluginMethod
  public void scheduleSnooze(PluginCall call) {
    Context ctx = getContext();
    JSObject alarm = call.getObject("alarm");
    if (alarm == null) {
      call.resolve();
      return;
    }
    int minutes = call.getInt("minutes", 5);
    String soundId = call.getString("soundId", "bell");
    boolean fullScreen = Boolean.TRUE.equals(call.getBoolean("fullScreenEnabled", true));
    boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrateEnabled", true));
    long triggerAt = System.currentTimeMillis() + (minutes * 60000L);

    Intent it = new Intent(ctx, JurnaleAlarmReceiver.class);
    it.putExtra("alarm_id", alarm.optString("id"));
    it.putExtra("alarm_req_code", 6990);
    it.putExtra("alarm_kind", alarm.optString("kind", "pengingat"));
    it.putExtra("alarm_title", alarm.optString("title"));
    it.putExtra("alarm_subtitle", alarm.optString("subtitle"));
    it.putExtra("alarm_time", alarm.optString("timeLabel"));
    it.putExtra("alarm_detail", alarm.optString("detail"));
    it.putExtra("alarm_kelas_id", alarm.optString("kelasId"));
    it.putExtra("alarm_mapel", alarm.optString("mapel"));
    it.putExtra("alarm_target_id", alarm.optString("targetId"));
    it.putExtra("alarm_repeat_days", 0);
    it.putExtra("alarm_sound", soundId);
    it.putExtra("alarm_fullscreen", fullScreen);
    it.putExtra("alarm_vibrate", vibrate);
    JurnaleAlarmReceiver.scheduleSingleAlarm(ctx, it, triggerAt);
    call.resolve();
  }

  @PluginMethod
  public void stopActiveAlarm(PluginCall call) {
    JurnaleAlarmReceiver.stopRinging(getContext());
    call.resolve();
  }

  @PluginMethod
  public void consumeLaunchAlarm(PluginCall call) {
    JSObject ret = new JSObject();
    if (pendingLaunchAlarm != null) {
      try {
        ret.put("alarm", JSObject.fromJSONObject(pendingLaunchAlarm));
      } catch (Exception ignored) {}
      pendingLaunchAlarm = null;
    }
    call.resolve(ret);
  }

  @PluginMethod
  public void dismissKeyguard(PluginCall call) {
    if (Build.VERSION.SDK_INT >= 27 && getActivity() != null) {
      getActivity().runOnUiThread(() -> {
        KeyguardManager km = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null) {
          km.requestDismissKeyguard(getActivity(), null);
        }
      });
    }
    call.resolve();
  }

  @PluginMethod
  public void getAlarmPermissionStatus(PluginCall call) {
    call.resolve(buildPermissionStatus());
  }

  @PluginMethod
  public void requestAlarmPermissions(PluginCall call) {
    Context ctx = getContext();
    if (Build.VERSION.SDK_INT >= 33 && getActivity() != null) {
      if (ContextCompat.checkSelfPermission(ctx, "android.permission.POST_NOTIFICATIONS")
          != PackageManager.PERMISSION_GRANTED) {
        ActivityCompat.requestPermissions(
          getActivity(),
          new String[]{"android.permission.POST_NOTIFICATIONS"},
          9001
        );
      }
    }
    if (Build.VERSION.SDK_INT >= 34 && getActivity() != null) {
      NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm != null && !nm.canUseFullScreenIntent()) {
        try {
          Intent intent = new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT");
          intent.setData(Uri.parse("package:" + ctx.getPackageName()));
          getActivity().startActivity(intent);
        } catch (Exception ignored) {}
      }
    }
    call.resolve(buildPermissionStatus());
  }

  private JSObject buildPermissionStatus() {
    Context ctx = getContext();
    boolean postNotif = true;
    if (Build.VERSION.SDK_INT >= 33) {
      postNotif = ContextCompat.checkSelfPermission(ctx, "android.permission.POST_NOTIFICATIONS")
        == PackageManager.PERMISSION_GRANTED;
    }
    boolean fullScreen = true;
    if (Build.VERSION.SDK_INT >= 34) {
      NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
      fullScreen = nm != null && nm.canUseFullScreenIntent();
    }
    JSObject obj = new JSObject();
    obj.put("postNotifications", postNotif);
    obj.put("fullScreenIntent", fullScreen);
    return obj;
  }

  private void cancelRange(Context ctx, int startCode, int endCode) {
    AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    for (int code = startCode; code <= endCode; code++) {
      Intent intent = new Intent(ctx, JurnaleAlarmReceiver.class);
      intent.setAction(JurnaleAlarmReceiver.ACTION_FIRE_ALARM);
      PendingIntent pi = PendingIntent.getBroadcast(
        ctx,
        code,
        intent,
        PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
      );
      if (pi != null) {
        am.cancel(pi);
        pi.cancel();
      }
    }
  }
}
`
);

// 4. Write MainActivity.java
fs.writeFileSync(
  path.join(pkgDir, 'MainActivity.java'),
  `package id.jurnale.app;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(JurnaleAlarmPlugin.class);
    super.onCreate(savedInstanceState);
    applyLockScreenFlags();
    handleAlarmIntent(getIntent());
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    applyLockScreenFlags();
    handleAlarmIntent(intent);
  }

  private void applyLockScreenFlags() {
    if (Build.VERSION.SDK_INT >= 27) {
      setShowWhenLocked(true);
      setTurnScreenOn(true);
    }
    getWindow().addFlags(
      WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
      | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
    );
  }

  private void handleAlarmIntent(Intent intent) {
    if (intent == null || !intent.getBooleanExtra("jurnale_alarm_launch", false)) {
      return;
    }
    try {
      JSONObject payload = new JSONObject();
      payload.put("id", intent.getStringExtra("alarm_id"));
      payload.put("kind", intent.getStringExtra("alarm_kind"));
      payload.put("title", intent.getStringExtra("alarm_title"));
      payload.put("subtitle", intent.getStringExtra("alarm_subtitle"));
      payload.put("timeLabel", intent.getStringExtra("alarm_time"));
      payload.put("detail", intent.getStringExtra("alarm_detail"));
      payload.put("kelasId", intent.getStringExtra("alarm_kelas_id"));
      payload.put("mapel", intent.getStringExtra("alarm_mapel"));
      payload.put("targetId", intent.getStringExtra("alarm_target_id"));
      payload.put("soundId", intent.getStringExtra("alarm_sound"));
      payload.put("triggeredAt", System.currentTimeMillis());
      JurnaleAlarmPlugin.setPendingLaunchAlarm(payload);
    } catch (Exception ignored) {}
  }
}
`
);

// 5. Patch AndroidManifest.xml
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  const perms = [
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.USE_EXACT_ALARM',
    'android.permission.USE_FULL_SCREEN_INTENT',
    'android.permission.WAKE_LOCK',
    'android.permission.VIBRATE',
    'android.permission.RECEIVE_BOOT_COMPLETED',
  ];
  for (const p of perms) {
    if (!xml.includes(p)) {
      xml = xml.replace('<application', `<uses-permission android:name="${p}" />\n    <application`);
    }
  }
  if (!xml.includes('android:showWhenLocked')) {
    xml = xml.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity"\n            android:showWhenLocked="true"\n            android:turnScreenOn="true"'
    );
  }
  if (!xml.includes('JurnaleAlarmReceiver')) {
    xml = xml.replace(
      '</application>',
      `        <receiver android:name=".JurnaleAlarmReceiver" android:enabled="true" android:exported="true">\n            <intent-filter>\n                <action android:name="android.intent.action.BOOT_COMPLETED" />\n            </intent-filter>\n        </receiver>\n    </application>`
    );
  }
  fs.writeFileSync(manifestPath, xml);
}

console.log('Android alarm WAV assets, native plugin/receiver, and manifest flags configured.');
