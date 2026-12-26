package com.expensetracker.tablet;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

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

        if (Build.VERSION.SDK_INT >= 35) {
            View content = findViewById(android.R.id.content);
            if (content != null) {
                content.setBackgroundColor(Color.BLACK);
                ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
                    Insets navBars = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
                    v.setPadding(v.getPaddingLeft(), v.getPaddingTop(), v.getPaddingRight(), navBars.bottom);
                    return new WindowInsetsCompat.Builder(insets)
                            .setInsets(
                                    WindowInsetsCompat.Type.navigationBars(),
                                    Insets.of(navBars.left, navBars.top, navBars.right, 0)
                            )
                            .build();
                });
            }
        }
    }
}
