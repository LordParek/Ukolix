package cz.ukolix.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Úkoly pro widget. Zapisuje je aplikace, odškrtnutí z plochy čeká ve frontě, než se aplikace otevře. */
final class WidgetData {

    private WidgetData() {}

    private static SharedPreferences store(Context c) {
        return c.getSharedPreferences("ukolix_widget", Context.MODE_PRIVATE);
    }

    static synchronized void save(Context c, String json) {
        store(c).edit().putString("tasks", json).apply();
        refresh(c);
    }

    /** Adresa, klíč a komu patří; null, když widget sám nesynchronizuje. */
    static String[] key(Context c) {
        SharedPreferences p = store(c);
        String url = p.getString("url", null), key = p.getString("key", null);
        return url == null || key == null ? null : new String[] { url, key, p.getString("owner", "") };
    }

    static synchronized void setKey(Context c, String url, String key, String owner) {
        store(c).edit().putString("url", url).putString("key", key).putString("owner", owner).apply();
    }

    /** Server převzal odškrtnutí a poslal nový seznam. Co člověk ťukl mezitím, zůstává ve frontě. */
    static synchronized void synced(Context c, String json, List<String> done, List<String> back) {
        List<String> q = list(c, "queue"), b = list(c, "back");
        List<String> undone = new ArrayList<>(done), redone = new ArrayList<>(back);
        undone.removeAll(q); // odeslané jako hotové, ale člověk to mezitím vrátil
        redone.removeAll(b);
        q.removeAll(done);
        b.removeAll(back);
        for (String id : undone) if (!b.contains(id)) b.add(id);
        for (String id : redone) if (!q.contains(id)) q.add(id);
        Set<String> before = open(store(c).getString("tasks", "[]")), now = open(json);
        before.removeAll(now);
        for (String id : before) quiet(c, id); // dokončené jinde
        store(c).edit().putString("tasks", json).putString("queue", new JSONArray(q).toString()).putString("back", new JSONArray(b).toString()).apply();
        refresh(c);
        if (!undone.isEmpty() || !redone.isEmpty()) WidgetSync.now(c);
    }

    private static Set<String> open(String json) {
        Set<String> out = new HashSet<>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) if (!a.getJSONObject(i).optBoolean("done")) out.add(a.getJSONObject(i).optString("id"));
        } catch (JSONException ignored) {}
        return out;
    }

    /** Zruší druhou připomínku úkolu, který je už hotový. Číslo se počítá stejně jako v aplikaci (device.ts, num). */
    private static void quiet(Context c, String id) {
        int h = 7;
        for (char x : ("p" + id).toCharArray()) h = h * 31 + x;
        PendingIntent p = PendingIntent.getBroadcast(c, Math.max(1, Math.abs(h)), new Intent(c, TimedNotificationPublisher.class), PendingIntent.FLAG_NO_CREATE | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
        if (p == null) return;
        c.getSystemService(AlarmManager.class).cancel(p);
        p.cancel();
    }

    static synchronized String takeQueue(Context c, String name) {
        String q = store(c).getString(name, "[]");
        store(c).edit().remove(name).apply();
        return q;
    }

    static synchronized List<String> list(Context c, String name) {
        List<String> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(store(c).getString(name, "[]"));
            for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
        } catch (JSONException ignored) {}
        return out;
    }

    private static boolean isDone(JSONObject t, List<String> queue, List<String> back) {
        String id = t.optString("id");
        return queue.contains(id) || (t.optBoolean("done") && !back.contains(id));
    }

    static synchronized void toggle(Context c, String id) {
        List<String> q = list(c, "queue"), b = list(c, "back");
        boolean was = q.contains(id);
        try {
            JSONArray a = new JSONArray(store(c).getString("tasks", "[]"));
            for (int i = 0; i < a.length() && !was; i++) was = id.equals(a.getJSONObject(i).optString("id")) && isDone(a.getJSONObject(i), q, b);
        } catch (JSONException ignored) {}
        if (was) {
            if (!q.remove(id)) b.add(id);
        } else if (!b.remove(id)) q.add(id);
        if (!was) quiet(c, id);
        store(c).edit().putString("queue", new JSONArray(q).toString()).putString("back", new JSONArray(b).toString()).apply();
        refresh(c);
        WidgetSync.now(c);
    }

    /** Pro seznam: po termínu, dnešní, a když jich zbývá málo, nejbližší další do čtyř. Odškrtnuté jsou dole. */
    static synchronized List<JSONObject> rows(Context c) {
        List<JSONObject> out = new ArrayList<>(), finished = new ArrayList<>();
        for (JSONObject t : today(c)) (t.optBoolean("done") ? finished : out).add(t);
        String day = LocalDate.now().toString();
        List<String> q = list(c, "queue"), back = list(c, "back");
        try {
            JSONArray a = new JSONArray(store(c).getString("tasks", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject t = a.getJSONObject(i);
                String date = t.getString("date");
                if (!date.isEmpty() && date.compareTo(day) <= 0) continue;
                boolean ticked = isDone(t, q, back);
                t.put("next", true).put("done", ticked);
                if (ticked) finished.add(t);
                else if (out.size() < 4) out.add(t);
            }
        } catch (JSONException ignored) {}
        out.addAll(finished);
        return out;
    }

    static String day(JSONObject t) {
        String date = t.optString("date");
        if (date.isEmpty()) return "bez termínu";
        LocalDate d = LocalDate.parse(date), now = LocalDate.now();
        if (d.equals(now)) return "dnes";
        if (d.equals(now.plusDays(1))) return "zítra";
        String[] names = { "po", "út", "st", "čt", "pá", "so", "ne" };
        return names[d.getDayOfWeek().getValue() - 1] + " " + d.getDayOfMonth() + ". " + d.getMonthValue() + ".";
    }

    /** Název skupiny bez času, který za ním v údajích stojí. */
    static String group(JSONObject t) {
        String info = t.optString("info"), time = t.optString("time");
        return !time.isEmpty() && info.endsWith(", " + time) ? info.substring(0, info.length() - time.length() - 2) : info;
    }

    static void setColors(Context c, String json) {
        store(c).edit().putString("colors", json).apply();
    }

    /** Barva skupiny jako v aplikaci, čitelná na světlém i tmavém widgetu. */
    static int groupColor(Context c, String group) {
        try {
            JSONObject all = new JSONObject(store(c).getString("colors", "{}"));
            if (all.has(group)) {
                boolean dark = (c.getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
                return android.graphics.Color.HSVToColor(new float[] { (float) all.getDouble(group), dark ? 0.35f : 0.9f, dark ? 0.97f : 0.45f });
            }
        } catch (JSONException ignored) {
            // bez barev se použije běžná barva textu
        }
        return c.getColor(R.color.widget_ink);
    }

    /** Krátký údaj do nízkého widgetu. */
    static String when(JSONObject t) {
        String time = t.optString("time");
        if (!t.optBoolean("late") && !t.optBoolean("next")) return time.isEmpty() ? "dnes" : time;
        return (day(t) + " " + (t.optBoolean("late") ? "" : time)).trim();
    }

    /** Dnešní a prošvihnuté úkoly. Den se počítá tady, aby widget po půlnoci neukazoval včerejšek. */
    static synchronized List<JSONObject> today(Context c) {
        List<JSONObject> out = new ArrayList<>();
        String day = LocalDate.now().toString();
        List<String> q = list(c, "queue"), back = list(c, "back");
        try {
            JSONArray a = new JSONArray(store(c).getString("tasks", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject t = a.getJSONObject(i);
                if (t.getString("date").isEmpty() || t.getString("date").compareTo(day) > 0) continue;
                t.put("late", t.getString("date").compareTo(day) < 0);
                t.put("done", isDone(t, q, back));
                out.add(t);
            }
        } catch (JSONException ignored) {}
        return out;
    }

    static int left(List<JSONObject> list) {
        int n = 0;
        for (JSONObject t : list) if (!t.optBoolean("done")) n++;
        return n;
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] big = m.getAppWidgetIds(new ComponentName(c, BigWidget.class));
        for (int id : big) BigWidget.draw(c, m, id);
        if (big.length > 0) m.notifyAppWidgetViewDataChanged(big, R.id.widget_list);
        for (int id : m.getAppWidgetIds(new ComponentName(c, SmallWidget.class))) SmallWidget.draw(c, m, id);
    }
}
