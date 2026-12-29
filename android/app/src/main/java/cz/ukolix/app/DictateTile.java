package cz.ukolix.app;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Dlaždice v rychlém panelu: ťuknutí otevře rovnou diktování. Zamčený telefon se nejdřív odemkne. */
public class DictateTile extends TileService {

    @Override
    public void onStartListening() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(Tile.STATE_INACTIVE);
        t.updateTile();
    }

    @Override
    public void onClick() {
        if (isLocked()) unlockAndRun(this::dictate);
        else dictate();
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    private void dictate() {
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(SmallWidget.open(this, "diktovat"));
            return;
        }
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("ukolix://diktovat"), this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivityAndCollapse(i);
    }
}
