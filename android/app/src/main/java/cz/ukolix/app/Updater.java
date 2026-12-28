package cz.ukolix.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Stáhne novou verzi z GitHubu a předá ji systému. Android sám ověří, že má stejný podpis jako nainstalovaná. */
public class Updater extends BroadcastReceiver {

    interface Progress {
        void at(int percent);
    }

    static void install(Context context, String tag, boolean ask, Progress progress) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL("https://github.com/LordParek/Ukolix/releases/download/" + tag + "/Ukolix-Android.apk").openConnection();
        http.setConnectTimeout(15000);
        http.setReadTimeout(30000);
        if (http.getResponseCode() != 200) throw new IOException("HTTP " + http.getResponseCode());
        long size = http.getContentLengthLong();
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(ask ? PackageInstaller.SessionParams.USER_ACTION_REQUIRED : PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = http.getInputStream(); OutputStream out = session.openWrite("ukolix", 0, size > 0 ? size : -1)) {
                byte[] buffer = new byte[65536];
                long done = 0;
                int last = -1, n;
                while ((n = in.read(buffer)) > 0) {
                    out.write(buffer, 0, n);
                    done += n;
                    int percent = size > 0 ? (int) (done * 100 / size) : 0;
                    if (percent != last) progress.at(last = percent);
                }
                if (size > 0 && done != size) throw new IOException("Neúplné stažení");
                session.fsync(out);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(context, id, new Intent(context, Updater.class), flags).getIntentSender());
        } catch (IOException | RuntimeException e) {
            try {
                installer.abandonSession(id);
            } catch (RuntimeException ignored) {
                // relace už neexistuje
            }
            throw e;
        } finally {
            http.disconnect();
        }
    }

    /** Aplikace na popředí: přes ni se otevře potvrzení a do ní jde výsledek. */
    interface Host {
        void confirm(Intent dialog);
        void failed(String why);
    }

    static volatile Host host;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            updated(context);
            return;
        }
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Host h = host;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent dialog = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (dialog == null) return;
            if (h != null) h.confirm(dialog);
            else context.startActivity(dialog.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            String why = status == PackageInstaller.STATUS_FAILURE_ABORTED ? "Instalace nebyla potvrzená." : status == PackageInstaller.STATUS_FAILURE_BLOCKED ? "Telefon instalaci zablokoval." : status == PackageInstaller.STATUS_FAILURE_STORAGE ? "V telefonu není dost místa." : "Instalace se nepovedla (" + status + ").";
            if (h != null) h.failed(why);
            else Toast.makeText(context, "Aktualizace Úkolixu: " + why, Toast.LENGTH_LONG).show();
        }
    }

    /** Android při aktualizaci aplikaci zavře. Upozorněním se do ní člověk vrátí. */
    private static void updated(Context c) {
        WidgetData.refresh(c);
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (m == null) return;
        m.createNotificationChannel(new NotificationChannel("aktualizace", "Aktualizace", NotificationManager.IMPORTANCE_DEFAULT));
        m.notify(1, new Notification.Builder(c, "aktualizace").setSmallIcon(R.drawable.ic_stat_ukolix).setContentTitle("Úkolix je aktualizovaný").setContentText("Ťuknutím ho otevřete.").setContentIntent(SmallWidget.open(c, "")).setAutoCancel(true).build());
    }
}
