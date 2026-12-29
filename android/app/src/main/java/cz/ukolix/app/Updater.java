package cz.ukolix.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Stáhne novou verzi z GitHubu do aplikace a otevře ji v instalaci telefonu. Android sám ověří, že má stejný podpis. */
public class Updater extends BroadcastReceiver {

    interface Progress {
        void at(int percent);
    }

    /** Jednou stažený soubor se použije znovu, takže opakované ťuknutí už nic nestahuje. */
    static synchronized File download(Context context, String tag, Progress progress) throws IOException {
        File dir = new File(context.getCacheDir(), "aktualizace"), file = new File(dir, tag + ".apk"), part = new File(dir, tag + ".part");
        if (file.exists() && whole(context, file)) return file;
        dir.mkdirs();
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        if (!fetch(context, tag, "Ukolix-Android.apk", part, progress) || !part.renameTo(file) || !whole(context, file)) throw new IOException("Neúplné stažení");
        return file;
    }

    /** Stáhne soubor z vydané verze. Vrací false, když ve verzi není. */
    static boolean fetch(Context context, String tag, String name, File to, Progress progress) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(base(context) + tag + "/" + name).openConnection();
        http.setConnectTimeout(15000);
        http.setReadTimeout(30000);
        try {
            if (http.getResponseCode() == 404) return false;
            if (http.getResponseCode() != 200) throw new IOException("HTTP " + http.getResponseCode());
            long size = http.getContentLengthLong(), done = 0;
            try (InputStream in = http.getInputStream(); OutputStream out = new FileOutputStream(to)) {
                byte[] buffer = new byte[65536];
                int last = -1, n;
                while ((n = in.read(buffer)) > 0) {
                    out.write(buffer, 0, n);
                    done += n;
                    int percent = size > 0 ? (int) (done * 100 / size) : 0;
                    if (progress != null && percent != last) progress.at(last = percent);
                }
            }
            if (size > 0 && done != size) throw new IOException("Neúplné stažení");
            return true;
        } finally {
            http.disconnect();
        }
    }

    /** Jen zkušební sestavení umí stahovat odjinud, a stejně se ověřuje podpis. */
    private static String base(Context c) {
        return BuildConfig.DEBUG && new File(c.getFilesDir(), "zkouska").exists() ? "http://10.0.2.2:8788/" : "https://github.com/LordParek/Ukolix/releases/download/";
    }

    private static boolean whole(Context c, File file) {
        PackageInfo p = c.getPackageManager().getPackageArchiveInfo(file.getPath(), 0);
        return p != null && c.getPackageName().equals(p.packageName);
    }

    static Intent open(Context c, File file) {
        return new Intent(Intent.ACTION_VIEW).setDataAndType(FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", file), "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) updated(context);
    }

    /** Android při aktualizaci aplikaci zavře. Upozorněním se do ní člověk vrátí. */
    private static void updated(Context c) {
        WidgetData.refresh(c);
        File[] old = new File(c.getCacheDir(), "aktualizace").listFiles();
        if (old != null) for (File f : old) f.delete();
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (m == null) return;
        m.createNotificationChannel(new NotificationChannel("aktualizace", "Aktualizace", NotificationManager.IMPORTANCE_DEFAULT));
        m.notify(1, new Notification.Builder(c, "aktualizace").setSmallIcon(R.drawable.ic_stat_ukolix).setContentTitle("Úkolix je aktualizovaný").setContentText("Ťuknutím ho otevřete.").setContentIntent(SmallWidget.open(c, "")).setAutoCancel(true).build());
    }
}
