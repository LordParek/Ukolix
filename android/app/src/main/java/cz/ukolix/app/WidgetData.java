package cz.ukolix.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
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

    static synchronized String takeQueue(Context c) {
        String q = store(c).getString("queue", "[]");
        store(c).edit().remove("queue").apply();
        return q;
    }

    private static List<String> queue(Context c) {
        List<String> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(store(c).getString("queue", "[]"));
            for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
        } catch (JSONException ignored) {}
        return out;
    }

    static synchronized void toggle(Context c, String id) {
        List<String> q = queue(c);
        if (!q.remove(id)) q.add(id);
        store(c).edit().putString("queue", new JSONArray(q).toString()).apply();
        refresh(c);
    }

    /** Pro seznam: po termínu, dnešní, a když jich zbývá málo, nejbližší další do čtyř. Odškrtnuté jsou dole. */
    static synchronized List<JSONObject> rows(Context c) {
        List<JSONObject> out = new ArrayList<>(), finished = new ArrayList<>();
        for (JSONObject t : today(c)) (t.optBoolean("done") ? finished : out).add(t);
        String day = LocalDate.now().toString();
        List<String> done = queue(c);
        try {
            JSONArray a = new JSONArray(store(c).getString("tasks", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject t = a.getJSONObject(i);
                String date = t.getString("date");
                if (!date.isEmpty() && date.compareTo(day) <= 0) continue;
                boolean ticked = done.contains(t.getString("id"));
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
        List<String> done = queue(c);
        try {
            JSONArray a = new JSONArray(store(c).getString("tasks", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject t = a.getJSONObject(i);
                if (t.getString("date").isEmpty() || t.getString("date").compareTo(day) > 0) continue;
                t.put("late", t.getString("date").compareTo(day) < 0);
                t.put("done", done.contains(t.getString("id")));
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
