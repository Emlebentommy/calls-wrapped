package de.callswrapped.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CallsWrappedPlugin.class);
        super.onCreate(savedInstanceState);
        // Inhalte hinter Status- und Navigationsleiste; die Abstände regelt das SystemBars-Plugin
        EdgeToEdge.enable(this);
    }
}
