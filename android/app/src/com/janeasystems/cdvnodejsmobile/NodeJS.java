package com.janeasystems.cdvnodejsmobile;

/**
 * nodejs-mobile 引擎的最小 Java 绑定：类名 / 包名 / 原生方法签名与内置 libnode 的 JNI 符号一一对应。
 * 只暴露启动入口，不启用 Cordova 桥接通道。
 */
public final class NodeJS {
  private NodeJS() {}

  static {
    System.loadLibrary("node");
    System.loadLibrary("nodejs-mobile-cordova-native-lib");
  }

  /** 启动内嵌 Node 并阻塞直到进程退出。arguments[0] 固定为 "node"，arguments[1] 为入口脚本绝对路径。 */
  public static native Integer startNodeWithArguments(String[] arguments, String nodePath, boolean redirectOutputToLogcat);

  /** 原生桥回调桩：本应用不使用消息通道，保留空实现以满足符号引用。 */
  public static void sendMessageToApplication(String channelName, String msg) {}
}
