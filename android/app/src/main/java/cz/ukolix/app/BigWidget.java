package cz.ukolix.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.util.List;
import org.json.JSONObject;

/** Velký widget: dnešní úkoly, které jdou odškrtnout rovnou z plochy. */
public class BigWidget extends AppWidgetProvider {

    /** Do nízkého widgetu se vejdou čtyři úkoly jen na jeden řádek. */
    static boolean compact(Context c, int id) {
        Bundle o = AppWidgetManager.getInstance(c).getAppWidgetOptions(id);
        boolean tall = c.getResources().getConfiguration().orientation != Configuration.ORIENTATION_LANDSCAPE;
        int height = o.getInt(tall ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        return height > 0 && height < 310;
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        draw(c, m, id);
        m.notifyAppWidgetViewDataChanged(id, R.id.widget_list);
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        List<JSONObject> list = WidgetData.today(c);
        int late = 0;
        for (JSONObject t : list) if (t.optBoolean("late") && !t.optBoolean("done")) late++;
        RemoteViews v = new RemoteViews(c.getPackageName(), compact(c, id) ? R.layout.widget_big_compact : R.layout.widget_big);
        int left = WidgetData.left(list);
        v.setTextViewText(R.id.widget_title, left > 0 ? "Dnes zbývá " + left : list.isEmpty() ? "Dnes volno" : "Dnes hotovo");
        v.setTextViewText(R.id.widget_late, late + " po termínu");
        v.setViewVisibility(R.id.widget_late, late > 0 ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.widget_head, SmallWidget.open(c, ""));
        v.setOnClickPendingIntent(R.id.widget_mic, SmallWidget.open(c, "diktovat"));
        v.setOnClickPendingIntent(R.id.widget_plus, SmallWidget.open(c, "napsat"));
        Intent rows = new Intent(c, WidgetList.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        rows.setData(Uri.parse(rows.toUri(Intent.URI_INTENT_SCHEME))); // každý widget má svůj seznam
        v.setRemoteAdapter(R.id.widget_list, rows);
        v.setEmptyView(R.id.widget_list, R.id.widget_empty);
        Intent tap = new Intent(c, WidgetTap.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        v.setPendingIntentTemplate(R.id.widget_list, PendingIntent.getActivity(c, 1, tap, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
        m.updateAppWidget(id, v);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
        WidgetSync.start(c);
        m.notifyAppWidgetViewDataChanged(ids, R.id.widget_list);
    }
}
