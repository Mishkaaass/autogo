package com.autogo.mobile;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import java.util.Collections;

/** Local evaluation shell. No native JS bridge, remote server setting, or exported deep link. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "http://localhost:8080";
    private static final String ENTRY = ORIGIN + "/?mobile=" + BuildConfig.ROLE;
    private WebView web;
    private LinearLayout errorPanel;
    private ValueCallback<Uri[]> fileResult;
    private GeolocationPermissions.Callback gpsResult;
    private String gpsOrigin;
    private static final int PICK_IMAGE = 41, LOCATION = 42;

    private boolean local(Uri uri) {
        return uri != null && "http".equals(uri.getScheme())
            && "localhost".equals(uri.getHost()) && uri.getPort() == 8080
            && uri.getUserInfo() == null;
    }
    private boolean entry(Uri uri) {
        return local(uri) && ("/offline.html".equals(uri.getPath())
            || ("/".equals(uri.getPath()) && uri.getQueryParameters("mobile").equals(Collections.singletonList(BuildConfig.ROLE))));
    }
    private boolean localWorkspace() {
        return web != null && web.getUrl() != null && entry(Uri.parse(web.getUrl()));
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(18,41,35));
        getWindow().setNavigationBarColor(Color.rgb(18,41,35));
        FrameLayout root = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return insets;
            });
        }
        web = new WebView(this);
        web.setVisibility(View.INVISIBLE);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(android.view.Gravity.CENTER);
        errorPanel.setPadding(32,32,32,32);
        errorPanel.setBackgroundColor(Color.WHITE);
        TextView message = new TextView(this);
        message.setText("AutoGo mobile server is unavailable or incompatible. Start the mobile-enabled local server on port 8080 and connect this device using USB port forwarding.");
        message.setTextSize(16);
        Button retry = new Button(this);
        retry.setText("Reconnect");
        retry.setOnClickListener(v -> load());
        errorPanel.addView(message); errorPanel.addView(retry);
        root.addView(errorPanel, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setGeolocationEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !req.isForMainFrame() || !entry(req.getUrl());
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!entry(Uri.parse(url))) { view.stopLoading(); unavailable(); return; }
                view.evaluateJavascript("document.documentElement.dataset.autogoMobileRole || ''", value -> {
                    if (localWorkspace() && ("\"" + BuildConfig.ROLE + "\"").equals(value)) {
                        web.setVisibility(View.VISIBLE); errorPanel.setVisibility(View.GONE);
                    } else { unavailable(); }
                });
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if(request.isForMainFrame()) unavailable();
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if(request.isForMainFrame()) unavailable();
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) {
                handler.cancel();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!ORIGIN.equals(origin) || !localWorkspace() || gpsResult != null) {
                    callback.invoke(origin,false,false); return;
                }
                if (hasLocation()) { callback.invoke(origin,true,false); return; }
                gpsOrigin=origin; gpsResult=callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOCATION);
            }
            @Override public void onGeolocationPermissionsHidePrompt() { finishLocation(false); }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileResult!=null) { fileResult.onReceiveValue(null); fileResult=null; }
                if (!localWorkspace() || !"provider".equals(BuildConfig.ROLE)) { callback.onReceiveValue(null); return true; }
                fileResult=callback;
                Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE); picker.setType("image/*");
                picker.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(picker,PICK_IMAGE); }
                catch (android.content.ActivityNotFoundException e) { fileResult.onReceiveValue(null); fileResult=null; }
                return true;
            }
        });
        web.setDownloadListener((url,ua,disposition,mime,length)->
            Toast.makeText(this,"Use the desktop demo to export receipts or reports in this version.",Toast.LENGTH_LONG).show());
        load();
    }
    private void unavailable() {
        if(web!=null)web.setVisibility(View.INVISIBLE);
        errorPanel.setVisibility(View.VISIBLE);
    }
    private void load() {
        web.setVisibility(View.INVISIBLE);
        errorPanel.setVisibility(View.GONE);
        web.loadUrl(ENTRY);
    }
    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED;
    }
    private void finishLocation(boolean allowed) {
        if(gpsResult!=null) {
            GeolocationPermissions.Callback cb=gpsResult; String origin=gpsOrigin;
            gpsResult=null; gpsOrigin=null; cb.invoke(origin,allowed,false);
        }
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(request,permissions,results);
        if(request==LOCATION)finishLocation(localWorkspace()&&hasLocation());
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=PICK_IMAGE||fileResult==null)return;
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        String mime=uri!=null&&"content".equals(uri.getScheme())?getContentResolver().getType(uri):null;
        ValueCallback<Uri[]> cb=fileResult;fileResult=null;
        cb.onReceiveValue(localWorkspace()&&mime!=null&&mime.startsWith("image/")?new Uri[]{uri}:null);
    }
    @Override protected void onPause() { if(web!=null)web.onPause(); super.onPause(); }
    @Override protected void onStop() {
        if(web!=null)web.evaluateJavascript("document.dispatchEvent(new Event('autogo-mobile-background'))",null);
        super.onStop();
    }
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
    @Override protected void onDestroy() {
        finishLocation(false);
        if(fileResult!=null){fileResult.onReceiveValue(null);fileResult=null;}
        if(web!=null){web.stopLoading();web.destroy();web=null;}
        super.onDestroy();
    }
}
