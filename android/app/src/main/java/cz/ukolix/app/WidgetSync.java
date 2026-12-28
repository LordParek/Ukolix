package cz.ukolix.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Widget bez otevřené aplikace: odškrtnutí pošle hned, změny odjinud si stahuje na pozadí. */
public class WidgetSync extends JobService {

    private static final int REGULAR = 71, NOW = 72;
    private static final Object LOCK = new Object();

    /** Pravidelně po čtvrt hodině, častěji to Android nedovolí. */
    static void start(Context c) {
        JobScheduler s = c.getSystemService(JobScheduler.class);
        if (s == null || WidgetData.key(c) == null) return;
        if (s.getPendingJob(REGULAR) == null) s.schedule(new JobInfo.Builder(REGULAR, new ComponentName(c, WidgetSync.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(15 * 60_000L).setPersisted(true).build());
    }

    /** Hned, jak bude internet. */
    static void now(Context c) {
        JobScheduler s = c.getSystemService(JobScheduler.class);
        if (s == null || WidgetData.key(c) == null) return;
        JobInfo.Builder b = new JobInfo.Builder(NOW, new ComponentName(c, WidgetSync.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setBackoffCriteria(30_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL);
        if (Build.VERSION.SDK_INT >= 31) b.setExpedited(true);
        else b.setOverrideDeadline(1000);
        if (s.schedule(b.build()) != JobScheduler.RESULT_SUCCESS && Build.VERSION.SDK_INT >= 31) s.schedule(b.setExpedited(false).build());
    }

    static void stop(Context c) {
        JobScheduler s = c.getSystemService(JobScheduler.class);
        if (s == null) return;
        s.cancel(REGULAR);
        s.cancel(NOW);
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        new Thread(() -> {
            boolean again = false;
            try {
                synchronized (LOCK) {
                    run(this);
                }
            } catch (Exception e) {
                android.util.Log.w("Ukolix", "widget: " + e);
                again = true;
            }
            jobFinished(p, again && p.getJobId() == NOW);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        return p.getJobId() == NOW;
    }

    private static void run(Context c) throws Exception {
        String[] key = WidgetData.key(c);
        if (key == null) return;
        List<String> done = WidgetData.list(c, "queue"), back = WidgetData.list(c, "back");
        String midnight = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant().toString();
        byte[] body = new JSONObject().put("klic", key[1]).put("den", LocalDate.now().toString()).put("od", midnight).put("hotovo", new JSONArray(done)).put("zpet", new JSONArray(back)).toString().getBytes(StandardCharsets.UTF_8);
        HttpURLConnection http = (HttpURLConnection) new URL(key[0]).openConnection();
        try {
            http.setConnectTimeout(15000);
            http.setReadTimeout(20000);
            http.setRequestMethod("POST");
            http.setRequestProperty("Content-Type", "application/json");
            http.setDoOutput(true);
            try (OutputStream out = http.getOutputStream()) {
                out.write(body);
            }
            int code = http.getResponseCode();
            if (code == 401) { // odhlášeno jinde; aplikace si při otevření řekne o nový
                WidgetData.setKey(c, null, null, null);
                stop(c);
                return;
            }
            if (code != 200) throw new IOException("HTTP " + code);
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            try (InputStream in = http.getInputStream()) {
                for (int n; (n = in.read(buffer)) > 0; ) all.write(buffer, 0, n);
            }
            JSONArray tasks = new JSONObject(all.toString("UTF-8")).getJSONArray("ukoly");
            String[] still = WidgetData.key(c);
            if (still != null && still[1].equals(key[1])) WidgetData.synced(c, tasks.toString(), done, back);
        } finally {
            http.disconnect();
        }
    }
}
