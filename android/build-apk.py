#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""局域网传输 · Android APK 构建脚本（WebView 壳 + 内嵌 nodejs-mobile）

流程：整理内嵌 Node 工程（仓库 Web 源码 + 安卓入口 main.js）→ clang 编译 JNI 壳
     → aapt2 编译资源 / 链接清单 → javac 编译 Java 壳 → d8 生成 dex
     → 组装 APK（dex + lib/arm64-v8a）→ zipalign → apksigner 签名（沿用发布密钥 lth）。

依赖（可用环境变量覆盖）：
  ANDROID_SDK（默认 ~/dev-env/android-sdk，需 build-tools/34.0.0 与 platforms/android-34）
  JDK_HOME（默认 ~/dev-env/jdk17）
  NDK_HOME（默认 ~/dev-env/android-ndk-r25c）
  NODE_MOBILE（默认 ~/dev-env/nodejs-mobile，内含 npm pack nodejs-mobile-cordova@0.4.3 解压出的 package/）
  LTH_KS / LTH_KS_PASS（默认 android/keys/lth-release.keystore，口令也可放同目录 keystore.pass）
  LTH_OUT_DIR（默认 <repo>/release）
"""
import hashlib
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = pathlib.Path(__file__).resolve().parent          # <repo>/android
REPO = HERE.parent                                       # 仓库根（Web 源码 + server.js）
WS = REPO

PACKAGE = "com.lwj.lantransfer"
LABEL = "局域网传输"
VERSION_NAME = "2.0.2"
VERSION_CODE = 22
MIN_SDK = 24
TARGET_SDK = 34
ABI = "arm64-v8a"
KS_ALIAS = "lth"

OUT_DIR = pathlib.Path(os.environ["LTH_OUT_DIR"]) if os.environ.get("LTH_OUT_DIR", "").strip() else (REPO / "release")
OUT = OUT_DIR / ("%s-%s.apk" % (LABEL, VERSION_NAME))


def home():
    return pathlib.Path(os.path.expanduser("~"))


def env_path(name, default):
    v = os.environ.get(name, "").strip()
    return pathlib.Path(v) if v else pathlib.Path(default)


SDK = env_path("ANDROID_SDK", home() / "dev-env" / "android-sdk")
BT = SDK / "build-tools" / "34.0.0"
JAR = SDK / "platforms" / "android-34" / "android.jar"
JDK = env_path("JDK_HOME", home() / "dev-env" / "jdk17")
NDK = env_path("NDK_HOME", home() / "dev-env" / "android-ndk-r25c")
NODE_MOBILE = env_path("NODE_MOBILE", home() / "dev-env" / "nodejs-mobile")
NODE_LIB = NODE_MOBILE / "package" / "libs" / "android" / "libnode"
KS = env_path("LTH_KS", HERE / "keys" / "lth-release.keystore")
KS_PASS = os.environ.get("LTH_KS_PASS", "").strip()
if not KS_PASS:
    pf = KS.parent / "keystore.pass"
    if pf.is_file():
        KS_PASS = pf.read_text(encoding="utf-8").strip()

JAVAC = JDK / "bin" / ("javac.exe" if os.name == "nt" else "javac")
KEYTOOL = JDK / "bin" / ("keytool.exe" if os.name == "nt" else "keytool")
CLANG = NDK / "toolchains" / "llvm" / "prebuilt" / "windows-x86_64" / "bin" / ("clang++.exe" if os.name == "nt" else "clang++")
SYSROOT = NDK / "toolchains" / "llvm" / "prebuilt" / "windows-x86_64" / "sysroot"


def _pick(name):
    exts = (".exe", ".bat", ".cmd", "") if os.name == "nt" else ("",)
    for ext in exts:
        p = BT / (name + ext)
        if p.exists():
            return p
    return BT / name


AAPT2 = _pick("aapt2")
D8 = _pick("d8")
ZIPALIGN = _pick("zipalign")
APKSIGNER = _pick("apksigner")


def run(cmd, cwd=None, check=True):
    cmd = [str(c) for c in cmd]
    if os.name == "nt" and cmd[0].lower().endswith((".bat", ".cmd")):
        cmd = ["cmd", "/c"] + cmd
    env = dict(os.environ)
    env["PATH"] = str(JDK / "bin") + os.pathsep + env.get("PATH", "")
    if os.name == "nt":
        env["JAVA_HOME"] = str(JDK)
    env["LC_ALL"] = "C.UTF-8"
    env["JAVA_TOOL_OPTIONS"] = "-Dfile.encoding=UTF-8 -Dsun.jnu.encoding=UTF-8 -Xmx768m -XX:MaxMetaspaceSize=256m"
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env=env, cwd=str(cwd) if cwd else None)
    if check and r.returncode != 0:
        print((r.stdout or "")[-4000:])
        print((r.stderr or "")[-4000:])
        raise SystemExit("命令失败：%s" % cmd[0])
    return (r.stdout or "") + (r.stderr or "")


def copy_tree(src, dst):
    for p in pathlib.Path(src).rglob("*"):
        if p.is_file():
            rel = p.relative_to(src)
            out = pathlib.Path(dst) / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(p, out)


def stage_assets(build):
    assets = build / "assets"
    proj = assets / "nodejs-project"
    proj.mkdir(parents=True, exist_ok=True)
    for name in ("server.js", "package.json"):
        shutil.copyfile(REPO / name, proj / name)
    copy_tree(REPO / "lib", proj / "lib")
    copy_tree(REPO / "public", proj / "public")
    shutil.copyfile(HERE / "nodejs" / "main.js", proj / "main.js")
    files = sorted(p for p in proj.rglob("*") if p.is_file())
    rel_paths = [p.relative_to(proj).as_posix() for p in files]
    bad_fonts = [rel for rel in rel_paths if rel.lower().endswith((".ttf", ".otf", ".woff", ".woff2"))]
    if bad_fonts:
        raise SystemExit("不应再打包字体文件（Inkline 系统字族方案）：%s" % bad_fonts[:3])
    # 精确文件清单：安卓端按此清单逐文件 am.open 释放，避免 AssetManager.list() 文件/目录误判
    (assets / "nodejs-project-manifest.txt").write_text(
        "".join(rel + "\n" for rel in rel_paths), encoding="utf-8")
    count = len(files)
    size = sum(p.stat().st_size for p in files)
    print("[1/8] 内嵌 Node 工程 %d 个文件 / %.2f MB（清单已生成）" % (count, size / 1048576))
    return assets


def build_native(build):
    libdir = build / "libs" / ABI
    libdir.mkdir(parents=True, exist_ok=True)
    # libnode.so（nodejs-mobile 预编译的 Node 12.19）
    gz = NODE_LIB / "bin" / ABI / "libnode.so.gz"
    dst_node = libdir / "libnode.so"
    if gz.is_file():
        import gzip
        with gzip.open(gz, "rb") as f, open(dst_node, "wb") as o:
            shutil.copyfileobj(f, o)
    else:
        cand = NODE_MOBILE / "libnode-arm64.so"
        if not cand.is_file():
            raise SystemExit("缺少 libnode.so（%s）" % gz)
        shutil.copyfile(cand, dst_node)
    # libc++_shared.so（NDK 提供，libnode 依赖）
    cxx = SYSROOT / "usr" / "lib" / "aarch64-linux-android" / "libc++_shared.so"
    shutil.copyfile(cxx, libdir / "libc++_shared.so")
    # JNI 壳
    out_so = libdir / "libnodejs-mobile-cordova-native-lib.so"
    run([CLANG, "--target=aarch64-linux-android%d" % MIN_SDK,
         "--sysroot=" + str(SYSROOT),
         "-shared", "-fPIC", "-O2", "-std=c++14", "-DANDROID",
         "-I", str(NODE_LIB / "include" / "node"),
         "-I", str(NODE_LIB / "include"),
         str(HERE / "app" / "jni" / "native-lib.cpp"),
         "-L", str(libdir), "-lnode", "-llog",
         "-Wl,-soname,libnodejs-mobile-cordova-native-lib.so",
         "-o", str(out_so)])
    print("[2/8] 原生库就绪：libnode.so + libc++_shared.so + JNI 壳（%d B）" % out_so.stat().st_size)


def main():
    for p in (REPO / "server.js", JAR, KS, NODE_LIB, CLANG, JAVAC):
        if not pathlib.Path(p).exists():
            raise SystemExit("缺少输入：%s" % p)
    if not KS_PASS:
        raise SystemExit("缺少签名口令：请设 LTH_KS_PASS，或把 keystore.pass 放到密钥同目录")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    build = pathlib.Path(tempfile.mkdtemp(prefix="lth_apk_"))
    try:
        assets = stage_assets(build)

        build_native(build)

        res_zip = build / "res.zip"
        run([AAPT2, "compile", "--dir", HERE / "app" / "res", "-o", res_zip])
        print("[3/8] aapt2 compile 资源完成")

        gen = build / "gen"
        gen.mkdir()
        unsigned = build / "unsigned.apk"
        run([AAPT2, "link", "-o", unsigned,
             "-I", JAR,
             "--manifest", HERE / "app" / "AndroidManifest.xml",
             "-A", assets,
             "--java", gen,
             "--min-sdk-version", MIN_SDK,
             "--target-sdk-version", TARGET_SDK,
             "--version-code", VERSION_CODE,
             "--version-name", VERSION_NAME,
             "--auto-add-overlay",
             res_zip])
        print("[4/8] aapt2 link 清单与资源完成")

        java_files = sorted(str(p) for p in (HERE / "app" / "src").rglob("*.java"))
        java_files += sorted(str(p) for p in gen.rglob("*.java"))
        classes = build / "classes"
        classes.mkdir()
        # android.jar 里没有 LambdaMetafactory，需把 build-tools 的 core-lambda-stubs.jar 放进引导类路径
        boot = os.pathsep.join([str(BT / "core-lambda-stubs.jar"), str(JAR)])
        run([JAVAC, "-encoding", "UTF-8", "-source", "8", "-target", "8",
             "-bootclasspath", boot, "-classpath", boot, "-nowarn",
             "-d", classes] + java_files)
        print("[5/8] javac 编译 %d 个源文件完成" % len(java_files))

        dexdir = build / "dex"
        dexdir.mkdir()
        class_files = sorted(str(p) for p in classes.rglob("*.class"))
        run([D8, "--lib", JAR, "--min-api", str(MIN_SDK), "--release",
             "--output", dexdir] + class_files)
        dex = dexdir / "classes.dex"
        if not dex.exists():
            raise SystemExit("d8 未产出 classes.dex")
        print("[6/8] d8 生成 classes.dex（%d B）" % dex.stat().st_size)

        with zipfile.ZipFile(unsigned, "a", zipfile.ZIP_DEFLATED) as z:
            z.write(dex, "classes.dex")
            for so in sorted((build / "libs" / ABI).glob("*.so")):
                z.write(so, "lib/%s/%s" % (ABI, so.name))
        print("[7/8] classes.dex 与原生库已组装进 APK")

        aligned = build / "aligned.apk"
        run([ZIPALIGN, "-f", "-p", "4", unsigned, aligned])
        run([APKSIGNER, "sign",
             "--ks", KS, "--ks-key-alias", KS_ALIAS,
             "--ks-pass", "pass:" + KS_PASS, "--key-pass", "pass:" + KS_PASS,
             "--v1-signing-enabled", "true", "--v2-signing-enabled", "true",
             "--v3-signing-enabled", "true", "--v4-signing-enabled", "false",
             "--out", OUT, aligned])
        print("[8/8] zipalign + 签名完成")

        badging = run([AAPT2, "dump", "badging", OUT])
        checks = [
            ("package: name='%s'" % PACKAGE, "包名"),
            ("versionName='%s'" % VERSION_NAME, "versionName"),
            ("versionCode='%d'" % VERSION_CODE, "versionCode"),
            ("sdkVersion:'%d'" % MIN_SDK, "minSdk"),
            ("targetSdkVersion:'%d'" % TARGET_SDK, "targetSdk"),
            ("native-code: '%s'" % ABI, "native-code"),
            ("application-label:'%s'" % LABEL, "应用名"),
        ]
        for key, name in checks:
            if key not in badging:
                badging_tail = "\n".join(badging.splitlines()[:20])
                raise SystemExit("%s 不正确（找不到 %s）\n%s" % (name, key, badging_tail))
        certs = run([APKSIGNER, "verify", "--print-certs", OUT])
        fp = next((l.split(": ", 1)[1] for l in certs.splitlines() if "certificate SHA-256 digest:" in l), "")
        if not fp.lower().startswith("f407ffb3"):
            raise SystemExit("签名证书指纹与发布密钥不一致：%s" % fp)
        run([ZIPALIGN, "-c", "4", OUT])

        with zipfile.ZipFile(OUT) as z:
            names = z.namelist()
            for must in ("classes.dex", "resources.arsc", "AndroidManifest.xml",
                         "lib/%s/libnode.so" % ABI,
                         "lib/%s/libc++_shared.so" % ABI,
                         "lib/%s/libnodejs-mobile-cordova-native-lib.so" % ABI,
                         "assets/nodejs-project/main.js",
                         "assets/nodejs-project/server.js",
                         "assets/nodejs-project/lib/config.js",
                         "assets/nodejs-project-manifest.txt",
                         "assets/nodejs-project/public/index.html"):
                if must not in names:
                    raise SystemExit("APK 缺少 %s" % must)
            # 清单与 APK 内嵌工程文件集合严格一一对应，且每个文件与暂存源码逐字节一致
            mf = [l for l in z.read("assets/nodejs-project-manifest.txt").decode("utf-8").splitlines() if l.strip()]
            if len(mf) != len(set(mf)):
                raise SystemExit("内嵌工程清单存在重复路径")
            zip_proj = {n[len("assets/nodejs-project/"):] for n in names
                        if n.startswith("assets/nodejs-project/") and not n.endswith("/")}
            if zip_proj != set(mf):
                raise SystemExit("APK 内嵌文件与清单不一致：多出 %s / 缺少 %s" %
                                 (sorted(zip_proj - set(mf))[:3], sorted(set(mf) - zip_proj)[:3]))
            for rel in mf:
                if z.read("assets/nodejs-project/" + rel) != (assets / "nodejs-project" / rel).read_bytes():
                    raise SystemExit("内嵌文件与源码不一致：" + rel)
            print("内嵌工程逐字节校验通过（共 %d 个文件，清单一致）" % len(mf))

        print("\n产物：%s" % OUT)
        print("大小：%.2f MB ｜ SHA256 %s" % (OUT.stat().st_size / 1048576,
                                            hashlib.sha256(OUT.read_bytes()).hexdigest()))
        print("包名 %s ｜ versionName %s / versionCode %d ｜ minSdk %d / targetSdk %d" %
              (PACKAGE, VERSION_NAME, VERSION_CODE, MIN_SDK, TARGET_SDK))
        print("签名证书 SHA-256 %s（与 lan-transfer-hub 发布密钥一致）" % fp)
    finally:
        shutil.rmtree(build, ignore_errors=True)


if __name__ == "__main__":
    main()
