package cz.ukolix.app;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class WidgetList extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Rows(getApplicationContext(), intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0));
    }

    private static class Rows implements RemoteViewsFactory {

        private final Context c;
        private List<JSONObject> list = new ArrayList<>();

        private final int widget;
        private boolean compact;

        Rows(Context c, int widget) {
            this.c = c;
            this.widget = widget;
        }

        @Override
        public void onCreate() {}

        @Override
        public void onDataSetChanged() {
            list = WidgetData.rows(c);
            compact = BigWidget.compact(c, widget);
        }

        @Override
        public void onDestroy() {}

        @Override
        public int getCount() {
            return list.size();
        }

        @Override
        public RemoteViews getViewAt(int at) {
            RemoteViews v = new RemoteViews(c.getPackageName(), compact ? R.layout.widget_row_compact : R.layout.widget_row);
            if (at >= list.size()) return v;
            JSONObject t = list.get(at);
            boolean done = t.optBoolean("done"), late = t.optBoolean("late"), next = t.optBoolean("next");
            int p = t.optInt("priority", 2);
            int color = c.getColor(p == 3 ? R.color.widget_p3 : p == 1 ? R.color.widget_p1 : R.color.widget_p2);
            v.setTextViewText(R.id.row_title, t.optString("title"));
            v.setInt(R.id.row_title, "setPaintFlags", Paint.ANTI_ALIAS_FLAG | (done ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
            String group = WidgetData.group(t), time = t.optString("time");
            boolean none = group.isEmpty() || group.equals("Nezařazené");
            v.setTextViewText(R.id.row_group, group);
            v.setTextColor(R.id.row_group, WidgetData.groupColor(c, group));
            v.setViewVisibility(R.id.row_group, compact && none ? View.GONE : View.VISIBLE);
            if (compact) v.setTextViewText(R.id.row_info, WidgetData.when(t));
            else {
                v.setTextViewText(R.id.row_info, (late ? "po termínu" : next ? WidgetData.day(t) : "") + (time.isEmpty() ? "" : (late || next ? ", " : "") + time));
                v.setTextViewText(R.id.row_prio, p == 3 ? "Vysoká" : p == 1 ? "Nízká" : "Střední");
                v.setTextColor(R.id.row_prio, color);
            }
            v.setImageViewResource(R.id.row_tick, done ? R.drawable.widget_done : R.drawable.widget_open);
            v.setInt(R.id.row_tick, "setColorFilter", color);
            v.setContentDescription(R.id.row_tick, "Hotovo: " + t.optString("title"));
            v.setInt(R.id.row_root, "setBackgroundResource", late ? R.drawable.widget_row_late : next ? R.drawable.widget_row_next : R.drawable.widget_row_today);
            v.setOnClickFillInIntent(R.id.row_root, new Intent().putExtra("open", t.optString("id")));
            v.setOnClickFillInIntent(R.id.row_tick, new Intent().putExtra("id", t.optString("id")));
            return v;
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 2;
        }

        @Override
        public long getItemId(int at) {
            return at < list.size() ? list.get(at).optString("id").hashCode() : at;
        }

        @Override
        public boolean hasStableIds() {
            return true;
        }
    }
}
