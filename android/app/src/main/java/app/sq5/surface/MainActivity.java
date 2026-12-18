package app.sq5.surface;

import android.app.Activity;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

/**
 * The whole app: starts the Python engine (the same code as the desktop app) on a background
 * thread, then shows its web surface full screen in a WebView.
 */
public class MainActivity extends Activity {
    private static final String TAG = "SQ5";
    private WebView web;
    private ConnectivityManager.NetworkCallback wifiCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new WebViewClient()); // keep navigation inside the app
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); // the surface is a JavaScript app served by our own local server
        s.setDomStorageEnabled(true);
        s.setTextZoom(100); // the panel is drawn to scale: ignore the system font size
        setContentView(web);
        hideSystemBars();
        bindToWifi();

        new Thread(() -> {
            try {
                if (!Python.isStarted()) Python.start(new AndroidPlatform(getApplicationContext()));
                int port = Python.getInstance().getModule("sq5_android").callAttr("start").toInt();
                runOnUiThread(() -> web.loadUrl("http://127.0.0.1:" + port + "/"));
            } catch (Throwable e) {
                Log.e(TAG, "could not start the SQ5 engine", e);
                runOnUiThread(() -> Toast.makeText(this, "SQ5 could not start: " + e, Toast.LENGTH_LONG).show());
            }
        }, "sq5-start").start();
    }

    /**
     * A mixer Wi-Fi usually has no internet, so Android may send traffic over mobile data instead
     * and the desk becomes unreachable. Bind this app's sockets to Wi-Fi whenever Wi-Fi is up.
     */
    private void bindToWifi() {
        final ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        NetworkRequest req = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build();
        wifiCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                cm.bindProcessToNetwork(network);
            }

            @Override
            public void onLost(Network network) {
                cm.bindProcessToNetwork(null);
            }
        };
        try {
            cm.requestNetwork(req, wifiCallback);
        } catch (RuntimeException e) {
            Log.w(TAG, "could not request the Wi-Fi network", e);
            wifiCallback = null;
        }
    }

    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** Back sends the app to the background instead of closing it mid-service. */
    @Override
    public void onBackPressed() {
        moveTaskToBack(true);
    }

    @Override
    protected void onDestroy() {
        if (wifiCallback != null) {
            ConnectivityManager cm = getSystemService(ConnectivityManager.class);
            cm.unregisterNetworkCallback(wifiCallback);
            cm.bindProcessToNetwork(null);
        }
        web.destroy();
        super.onDestroy();
    }
}
