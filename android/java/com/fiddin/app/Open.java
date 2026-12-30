package com.fiddin.app;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.RemoteException;
import android.support.customtabs.ICustomTabsCallback;
import android.support.customtabs.ICustomTabsService;
import java.util.ArrayList;
import java.util.List;

/**
 * Opens the site full screen in the phone's own browser (a Trusted Web Activity). The browser checks that the site
 * names this app in /.well-known/assetlinks.json; if it does not, the site opens with a thin address bar instead.
 * Without a browser that can do this, the site opens as an ordinary page.
 */
public final class Open extends Activity {
  private static final String CONNECT = "android.support.customtabs.action.CustomTabsService", TRUSTED = "androidx.browser.trusted.category.TrustedWebActivities",
      SESSION = "android.support.customtabs.extra.SESSION", AS_APP = "android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY";
  private final Handler later = new Handler(Looper.getMainLooper());
  private ServiceConnection connection;
  private boolean opened;

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    // One FIDDIN among the recent apps, also when a link in another app opened it.
    int flags = getIntent().getFlags();
    if ((flags & Intent.FLAG_ACTIVITY_NEW_TASK) == 0 || (flags & Intent.FLAG_ACTIVITY_NEW_DOCUMENT) != 0) {
      startActivity(new Intent(getIntent()).setFlags((flags | Intent.FLAG_ACTIVITY_NEW_TASK) & ~Intent.FLAG_ACTIVITY_NEW_DOCUMENT));
      finish();
      return;
    }
    final Uri page = page();
    final String browser = browser();
    if (browser == null) { asPage(page, null); return; }
    connection = new ServiceConnection() {
      @Override public void onServiceConnected(ComponentName name, IBinder binder) {
        if (opened || isFinishing()) return;
        try {
          ICustomTabsService service = ICustomTabsService.Stub.asInterface(binder);
          Quiet session = new Quiet();
          service.warmup(0);
          if (service.newSession(session)) asApp(page, browser, session); else asPage(page, browser);
        } catch (RemoteException | RuntimeException e) { asPage(page, browser); }
      }
      @Override public void onServiceDisconnected(ComponentName name) { }
    };
    boolean bound = false;
    try { bound = bindService(new Intent(CONNECT).setPackage(browser), connection, Context.BIND_AUTO_CREATE | Context.BIND_WAIVE_PRIORITY); } catch (SecurityException e) { /* opens as a page */ }
    if (!bound) asPage(page, browser);
    else later.postDelayed(new Runnable() { @Override public void run() { asPage(page, browser); } }, 6000);
  }

  @Override protected void onDestroy() {
    later.removeCallbacksAndMessages(null);
    if (connection != null) try { unbindService(connection); } catch (IllegalArgumentException e) { /* never bound */ }
    super.onDestroy();
  }

  /** The page a link asked for, if it is on our site. Otherwise the first page. */
  private Uri page() {
    String host = getString(R.string.host);
    Uri asked = getIntent().getData();
    return asked != null && "https".equals(asked.getScheme()) && host.equals(asked.getAuthority()) ? asked : Uri.parse("https://" + host + "/");
  }

  /** The browser that shows the site: the phone's default one if it can, then Chrome, then any that came with the phone. */
  private String browser() {
    PackageManager phone = getPackageManager();
    List<String> able = new ArrayList<>();
    String builtIn = null;
    for (ResolveInfo found : phone.queryIntentServices(new Intent(CONNECT), PackageManager.GET_RESOLVED_FILTER)) {
      if (found.serviceInfo == null || found.filter == null || !found.filter.hasCategory(TRUSTED)) continue;
      able.add(found.serviceInfo.packageName);
      if (builtIn == null && (found.serviceInfo.applicationInfo.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0) builtIn = found.serviceInfo.packageName;
    }
    ResolveInfo usual = phone.resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/")).addCategory(Intent.CATEGORY_BROWSABLE), PackageManager.MATCH_DEFAULT_ONLY);
    if (usual != null && able.contains(usual.activityInfo.packageName)) return usual.activityInfo.packageName;
    return able.contains("com.android.chrome") ? "com.android.chrome" : builtIn;
  }

  private void asApp(Uri page, String browser, IBinder session) {
    Bundle extras = new Bundle();
    extras.putBinder(SESSION, session);
    extras.putBoolean(AS_APP, true);
    show(new Intent(Intent.ACTION_VIEW, page).setPackage(browser).putExtras(extras));
  }

  private void asPage(Uri page, String browser) {
    if (opened || isFinishing()) return;
    // The own host is ours too, so the browser is asked for by name: without one, this app would open itself again and again.
    if (browser == null) {
      ResolveInfo any = getPackageManager().resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/")).addCategory(Intent.CATEGORY_BROWSABLE), PackageManager.MATCH_DEFAULT_ONLY);
      if (any != null) browser = any.activityInfo.packageName;
    }
    Intent intent = new Intent(Intent.ACTION_VIEW, page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    if (browser == null || "android".equals(browser)) intent = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER).setData(page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    else intent.setPackage(browser);
    show(intent);
  }

  private void show(Intent intent) {
    if (opened) return;
    opened = true;
    try { startActivity(intent); } catch (RuntimeException e) { android.widget.Toast.makeText(this, "FIDDIN needs a browser such as Chrome.", android.widget.Toast.LENGTH_LONG).show(); }
    finish();
  }

  /** The browser wants somebody to tell its news to. Nothing here needs it. */
  private static final class Quiet extends ICustomTabsCallback.Stub {
    @Override public void onNavigationEvent(int event, Bundle extras) { }
    @Override public void extraCallback(String name, Bundle args) { }
    @Override public void onMessageChannelReady(Bundle extras) { }
    @Override public void onPostMessage(String message, Bundle extras) { }
    @Override public void onRelationshipValidationResult(int relation, Uri origin, boolean result, Bundle extras) { }
    @Override public Bundle extraCallbackWithResult(String name, Bundle args) { return null; }
    @Override public void onActivityResized(int height, int width, Bundle extras) { }
    @Override public void onWarmupCompleted(Bundle extras) { }
    @Override public void onActivityLayout(int left, int top, int right, int bottom, int state, Bundle extras) { }
    @Override public void onMinimized(Bundle extras) { }
    @Override public void onUnminimized(Bundle extras) { }
  }
}
