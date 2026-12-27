package cz.ukolix.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.util.List;
import org.json.JSONObject;

/** Velký widget: dnešní úkoly, které jdou odškrtnout rovnou z plochy. */
public class BigWidget extends AppWidgetProvider {

    static final String TICK = "cz.ukolix.app.TICK";

    static void draw(Context c, AppWidgetManager m, int id) {
        List<JSONObject> list = WidgetData.today(c);
        int late = 0;
        for (JSONObject t : list) if (t.optBoolean("late") && !t.optBoolean("done")) late++;
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_big);
        v.setTextViewText(R.id.widget_title, "Dnes zbývá " + WidgetData.left(list));
        v.setTextViewText(R.id.widget_late, late + " po termínu");
        v.setViewVisibility(R.id.widget_late, late > 0 ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.widget_head, SmallWidget.open(c, ""));
        v.setOnClickPendingIntent(R.id.widget_mic, SmallWidget.open(c, "diktovat"));
        v.setRemoteAdapter(R.id.widget_list, new Intent(c, WidgetList.class));
        v.setEmptyView(R.id.widget_list, R.id.widget_empty);
        Intent tick = new Intent(c, BigWidget.class).setAction(TICK);
        v.setPendingIntentTemplate(R.id.widget_list, PendingIntent.getBroadcast(c, 1, tick, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
        m.updateAppWidget(id, v);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
        m.notifyAppWidgetViewDataChanged(ids, R.id.widget_list);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (TICK.equals(i.getAction()) && i.getStringExtra("id") != null) WidgetData.toggle(c, i.getStringExtra("id"));
    }
}
