package cz.ukolix.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(UkolixPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
