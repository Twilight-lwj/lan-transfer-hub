package com.lwj.lantransfer;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.system.Os;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.widget.Toast;

import com.janeasystems.cdvnodejsmobile.NodeJS;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/**
 * 局域网传输 · 安卓壳
 *
 * 启动流程：复制内嵌 Node 工程 → 用 nodejs-mobile 运行 server.js（本机 47890 端口）→
 * WebView 载入 http://127.0.0.1:47890/ 。界面与传输逻辑全部复用仓库里的 Web 版代码。
 */
public class MainActivity extends Activity {
  private static final String TAG = "LTH";
  private static final int DEFAULT_PORT = 47890;
  private static final int DISCO_PORT = 47891;
  private static final int REQ_FILE = 1001;
  private static final int REQ_STORAGE = 1002;

  private static final String HOOK_JS =
      "(function(){try{"
      + "if(window.LTH&&window.LTH.saveImage)return;"
      + "var t=(document.querySelector('meta[name=\"fl-token\"]')||{}).content||'';"
      + "window.LTH={saveImage:function(id,name){"
      + "fetch('/api/messages/image/'+encodeURIComponent(id),{headers:{'X-Local-Token':t},cache:'no-store'})"
      + ".then(function(r){if(!r.ok)throw new Error('load');return r.blob();})"
      + ".then(function(b){var fr=new FileReader();fr.onload=function(){var s=String(fr.result);var i=s.indexOf(',');AndroidShell.saveBase64(name||'image',i>=0?s.slice(i+1):s);};fr.readAsDataURL(b);})"
      + ".catch(function(){});}};"
      + "}catch(e){}})();";

  private WebView web;
  private TextView boot;
  private View root;
  private final Handler main = new Handler(Looper.getMainLooper());
  private ValueCallback<Uri[]> fileCallback;
  private WifiManager.MulticastLock multicastLock;

  private boolean booted = false;
  private boolean pageLoaded = false;
  private boolean pendingGrant = false;
  private String downloadDirPath = "";
  private int insetTop = 0;
  private int insetBottom = 0;
  private Boolean lastDark = null;
  private volatile int httpPort = DEFAULT_PORT;

  @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    setContentView(R.layout.activity_main);
    root = findViewById(R.id.root);
    web = findViewById(R.id.web);
    boot = findViewById(R.id.boot);

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true);
    s.setUseWideViewPort(false);
    s.setLoadWithOverviewMode(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setTextZoom(100);
    s.setCacheMode(WebSettings.LOAD_NO_CACHE);
    WebView.setWebContentsDebuggingEnabled(true);

    web.setBackgroundColor(Color.WHITE);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.addJavascriptInterface(new ShellBridge(), "AndroidShell");

    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri u = request.getUrl();
        if (u == null) return false;
        String scheme = u.getScheme();
        String host = u.getHost();
        int port = u.getPort();
        boolean local = ("http".equals(scheme) || "https".equals(scheme))
            && ("127.0.0.1".equals(host) || "localhost".equals(host)) && port == httpPort;
        if (local) return false;
        openExternal(u);
        return true;
      }

      @Override
      public void onPageFinished(WebView view, String url) {
        pageLoaded = true;
        boot.setVisibility(View.GONE);
        pushInsets();
        view.evaluateJavascript(HOOK_JS, null);
        applySavedNight();
      }
    });

    web.setWebChromeClient(new WebChromeClient() {
      @Override
      public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = callback;
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        if (params != null && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
          intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        try {
          startActivityForResult(Intent.createChooser(intent, "选择文件"), REQ_FILE);
        } catch (ActivityNotFoundException e) {
          fileCallback = null;
          callback.onReceiveValue(null);
          return false;
        }
        return true;
      }

      @Override
      public boolean onConsoleMessage(ConsoleMessage m) {
        Log.d(TAG, "JS " + m.messageLevel() + ": " + m.message() + " @" + m.lineNumber());
        return true;
      }
    });

    web.setDownloadListener(new DownloadListener() {
      @Override
      public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
        Log.d(TAG, "download: " + url);
        if (url != null && url.startsWith("blob:")) {
          toast("请点击页面内的「保存」按钮保存该文件");
          return;
        }
        try {
          startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
          toast("无法打开下载链接");
        }
      }
    });

    setupInsets();
    acquireMulticast();
    startHubService();
    requestStorageThenBoot();
  }

  /* ---------------- 系统栏 / 手势条避让 ---------------- */

  private void setupInsets() {
    if (Build.VERSION.SDK_INT >= 30) {
      Window w = getWindow();
      w.setDecorFitsSystemWindows(false);
      w.setStatusBarColor(Color.TRANSPARENT);
      w.setNavigationBarColor(Color.TRANSPARENT);
      w.setStatusBarContrastEnforced(false);
      w.setNavigationBarContrastEnforced(false);
    }
    root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
      @Override
      public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
        if (Build.VERSION.SDK_INT >= 30) {
          android.graphics.Insets bars = insets.getInsets(
              WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
          android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
          insetTop = bars.top;
          insetBottom = bars.bottom;
          web.setPadding(0, 0, 0, Math.max(0, ime.bottom));
        } else {
          insetTop = 0;
          insetBottom = 0;
        }
        pushInsets();
        return insets;
      }
    });
  }

  private void pushInsets() {
    if (web == null) return;
    final String js = "window.__applyInsets && window.__applyInsets(" + insetTop + "," + insetBottom + ");";
    if (Looper.myLooper() == Looper.getMainLooper()) web.evaluateJavascript(js, null);
    else main.post(new Runnable() {
      @Override
      public void run() {
        web.evaluateJavascript(js, null);
      }
    });
  }

  private void applyNight(boolean dark) {
    if (lastDark != null && lastDark == dark) return;
    lastDark = dark;
    Window w = getWindow();
    int bg = dark ? Color.BLACK : Color.WHITE;
    root.setBackgroundColor(bg);
    web.setBackgroundColor(bg);
    if (Build.VERSION.SDK_INT >= 30) {
      WindowInsetsController c = w.getInsetsController();
      if (c != null) {
        int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        c.setSystemBarsAppearance(dark ? 0 : mask, mask);
      }
      w.setStatusBarColor(Color.TRANSPARENT);
      w.setNavigationBarColor(Color.TRANSPARENT);
    } else if (Build.VERSION.SDK_INT >= 23) {
      View d = w.getDecorView();
      int flags = d.getSystemUiVisibility();
      if (dark) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
      else flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
      if (Build.VERSION.SDK_INT >= 26) {
        if (dark) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        else flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
      }
      d.setSystemUiVisibility(flags);
      w.setStatusBarColor(bg);
      w.setNavigationBarColor(bg);
    }
  }

  private void applySavedNight() {
    SharedPreferences sp = getSharedPreferences("lth", MODE_PRIVATE);
    boolean dark;
    if (sp.contains("night")) {
      dark = sp.getBoolean("night", false);
    } else {
      int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
      dark = mode == Configuration.UI_MODE_NIGHT_YES;
    }
    applyNight(dark);
  }

  /* ---------------- 桥接对象 ---------------- */

  public class ShellBridge {
    @JavascriptInterface
    public String isSystemDark() {
      int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
      return String.valueOf(mode == Configuration.UI_MODE_NIGHT_YES);
    }

    @JavascriptInterface
    public void setNight(final boolean dark) {
      getSharedPreferences("lth", MODE_PRIVATE).edit().putBoolean("night", dark).apply();
      main.post(new Runnable() {
        @Override
        public void run() {
          applyNight(dark);
        }
      });
    }

    @JavascriptInterface
    public void saveText(String name, String content) {
      saveBytes(name, content == null ? new byte[0] : content.getBytes(StandardCharsets.UTF_8));
    }

    @JavascriptInterface
    public void saveBase64(String name, String base64) {
      try {
        saveBytes(name, Base64.decode(base64, Base64.DEFAULT));
      } catch (Throwable t) {
        toast("保存失败：" + t.getMessage());
      }
    }

    private void saveBytes(String name, byte[] data) {
      try {
        String n = name == null ? "file" : new File(name).getName();
        n = n.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        if (n.isEmpty()) n = "file";
        String dirPath = downloadDirPath;
        if (dirPath == null || dirPath.isEmpty()) {
          File ext = getExternalFilesDir(null);
          dirPath = (ext != null ? ext : getFilesDir()).getAbsolutePath();
        }
        File dir = new File(dirPath);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("无法创建保存目录");
        File out = new File(dir, n);
        String base = n;
        String ext = "";
        int dot = n.lastIndexOf('.');
        if (dot > 0) {
          base = n.substring(0, dot);
          ext = n.substring(dot);
        }
        int i = 1;
        while (out.exists()) {
          out = new File(dir, base + "(" + i + ")" + ext);
          i++;
        }
        OutputStream os = new FileOutputStream(out);
        try {
          os.write(data);
        } finally {
          os.close();
        }
        toast("已保存到 " + out.getAbsolutePath());
      } catch (Throwable t) {
        toast("保存失败：" + t.getMessage());
      }
    }
  }

  /* ---------------- 服务与 Node 启动 ---------------- */

  private void startHubService() {
    try {
      Intent i = new Intent(this, HubService.class);
      if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
      else startService(i);
    } catch (Throwable t) {
      Log.w(TAG, "start service failed", t);
    }
  }

  private void acquireMulticast() {
    try {
      WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
      if (wm != null) {
        multicastLock = wm.createMulticastLock("lan-transfer");
        multicastLock.setReferenceCounted(false);
        multicastLock.acquire();
      }
    } catch (Throwable t) {
      Log.w(TAG, "multicast lock failed", t);
    }
  }

  private void requestStorageThenBoot() {
    if (Build.VERSION.SDK_INT >= 30) {
      if (Environment.isExternalStorageManager()) {
        bootNode(true);
        return;
      }
      new AlertDialog.Builder(this)
          .setTitle("授予「所有文件访问权限」")
          .setMessage("授予后可共享整机存储，并把接收到的文件保存到系统「下载」目录。\n\n选择「暂不」则仅共享应用专属目录，之后可在系统设置中随时开启。")
          .setCancelable(false)
          .setPositiveButton("去授权", (d, w) -> {
            pendingGrant = true;
            try {
              startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                  Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
              try {
                startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
              } catch (Exception e2) {
                pendingGrant = false;
                bootNode(false);
              }
            }
          })
          .setNegativeButton("暂不", (d, w) -> bootNode(false))
          .show();
      return;
    }
    if (Build.VERSION.SDK_INT >= 23
        && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
      requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
      return;
    }
    bootNode(Build.VERSION.SDK_INT >= 23);
  }

  @Override
  public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
    if (requestCode == REQ_STORAGE) {
      boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
      if (!ok) toast("未授权，改用应用专属目录（重新打开应用可再次授权）");
      bootNode(ok);
    }
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (pendingGrant) {
      pendingGrant = false;
      boolean ok = Build.VERSION.SDK_INT >= 30 && Environment.isExternalStorageManager();
      if (!ok) toast("未授权，改用应用专属目录（重新打开应用可再次授权）");
      bootNode(ok);
    }
  }

  private void bootNode(final boolean full) {
    if (booted) return;
    booted = true;
    boot.setText(R.string.boot_text);
    final File files = getFilesDir();
    final String shareDir;
    final String dlDir;
    if (full) {
      File rootDir = Environment.getExternalStorageDirectory();
      File dl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
      shareDir = rootDir.getAbsolutePath();
      dlDir = dl.getAbsolutePath();
    } else {
      File ext = getExternalFilesDir(null);
      if (ext == null) ext = files;
      shareDir = new File(ext, "共享").getAbsolutePath();
      dlDir = new File(ext, "下载").getAbsolutePath();
    }
    downloadDirPath = dlDir;
    final String dataDir = new File(files, "data").getAbsolutePath();
    final String name = deviceName();
    Log.i(TAG, "boot node full=" + full + " share=" + shareDir + " dl=" + dlDir);

    Thread t = new Thread(new Runnable() {
      @Override
      public void run() {
        try {
          File project = syncProject();
          if (project == null) {
            showBoot("应用资源缺失，请重新安装");
            return;
          }
          try {
            Os.setenv("HOME", files.getAbsolutePath(), true);
            Os.setenv("TMPDIR", getCacheDir().getAbsolutePath(), true);
          } catch (Throwable te) {
            Log.w(TAG, "env", te);
          }
          String projectPath = project.getAbsolutePath();
          File portFile = new File(files, "node-port.txt");
          //noinspection ResultOfMethodCallIgnored
          if (portFile.exists()) portFile.delete();
          Log.i(TAG, "starting node in " + projectPath);
          NodeJS.startNodeWithArguments(new String[]{
              "node", projectPath + "/main.js",
              "--port", String.valueOf(DEFAULT_PORT),
              "--disco-port", String.valueOf(DISCO_PORT),
              "--port-file", portFile.getAbsolutePath(),
              "--name", name,
              "--share", shareDir,
              "--downloads", dlDir,
              "--data", dataDir
          }, projectPath, true);
          Log.w(TAG, "node exited");
          showBoot("本地服务已停止，请重新打开应用");
        } catch (Throwable e) {
          Log.e(TAG, "node failed", e);
          showBoot("本地服务启动失败：" + e.getMessage());
        }
      }
    }, "lth-node");
    t.start();
    waitForServer();
  }

  private void waitForServer() {
    Thread t = new Thread(new Runnable() {
      @Override
      public void run() {
        File portFile = new File(getFilesDir(), "node-port.txt");
        for (int i = 0; i < 240; i++) {
          int port = readPortFile(portFile);
          if (port > 0) {
            httpPort = port;
            if (httpServerReady(port)) {
              main.post(new Runnable() {
                @Override
                public void run() {
                  if (!pageLoaded) web.loadUrl("http://127.0.0.1:" + httpPort + "/");
                }
              });
              return;
            }
          }
          SystemClock.sleep(250);
        }
        showBoot("本地服务启动超时，请重新打开应用");
      }
    }, "lth-wait");
    t.start();
  }

  private static int readPortFile(File f) {
    try {
      if (!f.isFile()) return -1;
      byte[] buf = new byte[(int) Math.min(f.length(), 32)];
      java.io.FileInputStream in = new java.io.FileInputStream(f);
      int n = in.read(buf);
      in.close();
      if (n <= 0) return -1;
      int p = Integer.parseInt(new String(buf, 0, n, StandardCharsets.US_ASCII).trim());
      return (p > 0 && p <= 65535) ? p : -1;
    } catch (Throwable e) {
      return -1;
    }
  }

  private static boolean httpServerReady(int port) {
    java.net.HttpURLConnection conn = null;
    try {
      java.net.URL u = new java.net.URL("http://127.0.0.1:" + port + "/");
      conn = (java.net.HttpURLConnection) u.openConnection();
      conn.setConnectTimeout(800);
      conn.setReadTimeout(1500);
      conn.setUseCaches(false);
      if (conn.getResponseCode() != 200) return false;
      java.io.InputStream in = conn.getInputStream();
      java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
      byte[] tmp = new byte[4096];
      int n;
      int total = 0;
      while ((n = in.read(tmp)) > 0 && total < 65536) {
        bos.write(tmp, 0, n);
        total += n;
      }
      in.close();
      String html = new String(bos.toByteArray(), StandardCharsets.UTF_8);
      return html.contains("name=\"fl-token\"") && html.contains("id=\"dock\"");
    } catch (Exception e) {
      return false;
    } finally {
      if (conn != null) conn.disconnect();
    }
  }

  private void showBoot(final String text) {
    main.post(new Runnable() {
      @Override
      public void run() {
        if (pageLoaded) {
          toast(text);
          return;
        }
        boot.setVisibility(View.VISIBLE);
        boot.setText(text);
      }
    });
  }

  private void toast(final String msg) {
    main.post(new Runnable() {
      @Override
      public void run() {
        try {
          Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show();
        } catch (Throwable ignored) {
        }
      }
    });
  }

  private String deviceName() {
    String n = Build.MODEL == null ? "" : Build.MODEL.trim();
    if (n.isEmpty()) n = "安卓手机";
    // 服务端还会做 cleanDeviceName 清洗，这里只去掉可能影响展示的空白
    return n.replaceAll("\\s+", " ");
  }

  /* ---------------- 内嵌 Node 工程释放 ---------------- */

  private static final String PROJECT_FORMAT = "m1";

  private File syncProject() throws IOException {
    File dir = new File(getFilesDir(), "www/nodejs-project");
    SharedPreferences sp = getSharedPreferences("lth", MODE_PRIVATE);
    long ver = 0;
    try {
      ver = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
    } catch (Exception ignored) {
    }
    String want = ver + ":" + PROJECT_FORMAT;
    if (want.equals(sp.getString("project_ver", ""))
        && new File(dir, "main.js").isFile()
        && new File(dir, "lib/config.js").isFile()) {
      return dir;
    }
    try {
      deleteRecursive(dir);
      if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("无法创建工程目录");
      extractProjectByManifest(dir);
      sp.edit().putString("project_ver", want).apply();
      return dir;
    } catch (IOException e) {
      // 释放失败时清除版本标记并清理残缺目录，避免下次启动误判已同步
      sp.edit().remove("project_ver").apply();
      deleteRecursive(dir);
      throw e;
    }
  }

  /**
   * 按打包生成的文件清单逐个释放内嵌 Node 工程。
   * 不使用 AssetManager.list()：部分机型/打包方式下对文件路径调用 list() 会返回该文件自身，
   * 旧递归写法会把 lib/config.js 当成目录，释放成 lib/config.js/config.js 导致 require 失败（ENOENT）。
   */
  private void extractProjectByManifest(File to) throws IOException {
    AssetManager am = getAssets();
    int count = 0;
    InputStream min = am.open("nodejs-project-manifest.txt");
    BufferedReader br = new BufferedReader(new InputStreamReader(min, "UTF-8"));
    try {
      String line;
      while ((line = br.readLine()) != null) {
        String rel = line.trim();
        if (rel.length() == 0) continue;
        // 防路径穿越：仅允许安全的相对路径段
        if (rel.startsWith("/") || rel.contains("..") || rel.indexOf('\\') >= 0) {
          throw new IOException("非法的工程文件路径：" + rel);
        }
        File target = new File(to, rel);
        File parent = target.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
          throw new IOException("无法创建目录 " + parent.getAbsolutePath());
        }
        File tmp = new File(parent, rel.substring(rel.lastIndexOf('/') + 1) + ".tmp");
        InputStream in = am.open("nodejs-project/" + rel);
        try {
          OutputStream out = new FileOutputStream(tmp);
          try {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.flush();
          } finally {
            out.close();
          }
        } finally {
          in.close();
        }
        if (target.exists() && !target.delete()) throw new IOException("无法替换文件 " + target.getAbsolutePath());
        if (!tmp.renameTo(target)) {
          // 部分文件系统 rename 跨目录/目标存在时失败，回退直接复制
          InputStream rin = new java.io.FileInputStream(tmp);
          try {
            OutputStream rout = new FileOutputStream(target);
            try {
              byte[] buf = new byte[16384];
              int n;
              while ((n = rin.read(buf)) > 0) rout.write(buf, 0, n);
            } finally {
              rout.close();
            }
          } finally {
            rin.close();
          }
          tmp.delete();
        }
        if (!target.isFile()) throw new IOException("释放文件失败：" + target.getAbsolutePath());
        count++;
      }
    } finally {
      try { br.close(); } catch (IOException ignored) { }
      try { min.close(); } catch (IOException ignored) { }
    }
    if (count < 3 || !new File(to, "lib/config.js").isFile() || !new File(to, "main.js").isFile()) {
      throw new IOException("内嵌工程清单不完整（仅释放 " + count + " 个文件）");
    }
  }

  private static void deleteRecursive(File f) {
    if (f == null || !f.exists()) return;
    if (f.isDirectory()) {
      File[] children = f.listFiles();
      if (children != null) {
        for (File c : children) deleteRecursive(c);
      }
    }
    //noinspection ResultOfMethodCallIgnored
    f.delete();
  }

  /* ---------------- 其它 ---------------- */

  private void openExternal(Uri u) {
    try {
      Intent i = new Intent(Intent.ACTION_VIEW, u);
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(i);
    } catch (Exception e) {
      toast("无法打开外部链接");
    }
  }

  @Override
  protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    if (requestCode == REQ_FILE) {
      if (fileCallback == null) return;
      Uri[] result = null;
      if (resultCode == RESULT_OK && data != null) {
        if (data.getClipData() != null) {
          int count = data.getClipData().getItemCount();
          result = new Uri[count];
          for (int i = 0; i < count; i++) result[i] = data.getClipData().getItemAt(i).getUri();
        } else if (data.getData() != null) {
          result = new Uri[]{data.getData()};
        }
      }
      fileCallback.onReceiveValue(result);
      fileCallback = null;
      return;
    }
    super.onActivityResult(requestCode, resultCode, data);
  }

  @Override
  public void onBackPressed() {
    if (web != null && web.canGoBack()) {
      web.goBack();
      return;
    }
    moveTaskToBack(true);
  }

  @Override
  protected void onDestroy() {
    try {
      if (multicastLock != null && multicastLock.isHeld()) multicastLock.release();
    } catch (Throwable ignored) {
    }
    super.onDestroy();
  }
}
