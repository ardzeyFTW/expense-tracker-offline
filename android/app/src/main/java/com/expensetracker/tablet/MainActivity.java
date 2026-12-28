package com.expensetracker.tablet;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private int statusBarTopDp = 0;

    private void applyTopInsetToWebView() {
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().evaluateJavascript(
                    "document.documentElement.style.setProperty('--android-status-bar-height', '" + statusBarTopDp + "px');",
                    null
            );
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        getWindow().setNavigationBarColor(Color.BLACK);

        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightNavigationBars(false);
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().evaluateJavascript(
                            "(function(){ return typeof window.__onAndroidBack === 'function' ? window.__onAndroidBack() : false; })()",
                            result -> {
                                if (!"true".equals(result)) {
                                    finish();
                                }
                            }
                    );
                } else {
                    finish();
                }
            }
        });

        View content = findViewById(android.R.id.content);
        if (content != null) {
            if (Build.VERSION.SDK_INT >= 35) {
                content.setBackgroundColor(Color.BLACK);
            }
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
                Insets topInsets = insets.getInsets(
                        WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.displayCutout()
                );
                statusBarTopDp = Math.round(topInsets.top / getResources().getDisplayMetrics().density);
                applyTopInsetToWebView();

                if (Build.VERSION.SDK_INT >= 35) {
                    Insets navBars = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
                    v.setPadding(v.getPaddingLeft(), v.getPaddingTop(), v.getPaddingRight(), navBars.bottom);
                    return new WindowInsetsCompat.Builder(insets)
                            .setInsets(
                                    WindowInsetsCompat.Type.navigationBars(),
                                    Insets.of(navBars.left, navBars.top, navBars.right, 0)
                            )
                            .build();
                }
                return insets;
            });
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().post(this::applyTopInsetToWebView);
        }
    }
}
