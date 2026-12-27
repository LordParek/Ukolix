package cz.ukolix.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

/** Malý widget: počet úkolů a mikrofon. */
public class SmallWidget extends AppWidgetProvider {

    static PendingIntent open(Context c, String where) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("ukolix://" + where), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, where.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_small);
        v.setTextViewText(R.id.widget_count, String.valueOf(WidgetData.left(WidgetData.today(c))));
        v.setOnClickPendingIntent(R.id.widget_root, open(c, ""));
        v.setOnClickPendingIntent(R.id.widget_mic, open(c, "diktovat"));
        m.updateAppWidget(id, v);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
    }
}
