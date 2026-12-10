package cn.snnu.luoxiang.tcm;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/**
 * 络象经纬（《阳迹枢机》）原生 Android 移动客户端壳程序
 * - 硬件加速 WebGL + DOM 存储 + 离线缓存，完美呈现 GPU 阴阳气机场与离线机器学习引擎
 * - 原生文件选择器支持 CSV/JSON 教学数据与教案导入
 * - 沉浸式故宫松青绿启动过渡与断网降级重试页
 */
public class MainActivity extends Activity {

    private static final String ENTRY_URL = "https://dongmingkun.github.io/luoxiang-platform-preview/mobile.html";
    private static final int REQ_FILE_CHOOSER = 1001;

    private WebView webView;
    private View splashLayer;
    private ValueCallback<Uri[]> filePathCallback;
    private long lastBackPressMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0A332C"));

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        webView.setBackgroundColor(Color.parseColor("#0A332C"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri != null ? uri.toString() : "";
                if (url.endsWith(".apk")) {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                }
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                hideSplash();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    hideSplash();
                    String fallback = "<!doctype html><html lang='zh-CN'><head><meta charset='utf-8'/>"
                            + "<meta name='viewport' content='width=device-width,initial-scale=1'/>"
                            + "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
                            + "background:#0A332C;color:#eefaf6;font-family:sans-serif;text-align:center;padding:24px;}"
                            + ".box{max-width:320px;padding:24px;border-radius:16px;background:#0E4D42;border:1px solid #d4a14c;}"
                            + "h2{margin:0 0 8px;color:#fff4cf;}p{font-size:13px;line-height:1.6;opacity:.88;}"
                            + "a{display:inline-block;margin-top:14px;padding:10px 22px;border-radius:999px;background:#f0c26b;"
                            + "color:#1b1204;font-weight:700;text-decoration:none;}</style></head><body><div class='box'>"
                            + "<h2>络象经纬 · 网络连接提示</h2>"
                            + "<p>当前未检测到可用网络，无法拉取最新三维教学资源。请开启 Wi-Fi 或移动数据后重试。</p>"
                            + "<a href='" + ENTRY_URL + "'>重新连接</a></div></body></html>";
                    view.loadDataWithBaseURL(null, fallback, "text/html", "UTF-8", null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        root.addView(webView);
        splashLayer = buildSplashView();
        root.addView(splashLayer);
        setContentView(root);

        webView.loadUrl(ENTRY_URL);
    }

    private View buildSplashView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.parseColor("#0A332C"));
        box.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        TextView title = new TextView(this);
        title.setText("络 象 经 纬");
        title.setTextColor(Color.parseColor("#FCE29C"));
        title.setTextSize(28f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView sub = new TextView(this);
        sub.setText("《阳迹枢机》三维中医数字孪生教学端\n陕西师范大学 · 悬壶码世组");
        sub.setTextColor(Color.parseColor("#BCE6DB"));
        sub.setTextSize(13f);
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, 18, 0, 36);
        box.addView(sub);

        ProgressBar bar = new ProgressBar(this);
        box.addView(bar);
        return box;
    }

    private void hideSplash() {
        if (splashLayer != null && splashLayer.getVisibility() == View.VISIBLE) {
            splashLayer.animate().alpha(0f).setDuration(260)
                    .withEndAction(() -> splashLayer.setVisibility(View.GONE))
                    .start();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(result);
            filePathCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 2000) {
            super.onBackPressed();
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "再按一次退出络象经纬", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
