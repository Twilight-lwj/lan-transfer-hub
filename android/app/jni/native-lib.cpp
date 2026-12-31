/*
 * 局域网传输 · 安卓壳 JNI 层
 *
 * 与 nodejs-mobile-cordova 原生桥的 Java 符号对齐：仅实现 startNodeWithArguments，
 * 把参数搬到连续内存后调用 libnode 的 node::Start，并把 stdout/stderr 重定向到 logcat。
 */
#include <jni.h>
#include <android/log.h>
#include <pthread.h>
#include <unistd.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

#include "node.h"

#define LOG_TAG "LTH-NODE"

static int g_pipe_out[2];
static int g_pipe_err[2];
static pthread_t g_th_out;
static pthread_t g_th_err;

static void redirect_loop(int fd, int level) {
  char buf[2048];
  ssize_t n;
  while ((n = read(fd, buf, sizeof(buf) - 1)) > 0) {
    if (buf[n - 1] == '\n') --n;
    buf[n] = '\0';
    __android_log_write(level, LOG_TAG, buf);
  }
}

static void *out_thread(void *arg) {
  redirect_loop(g_pipe_out[0], ANDROID_LOG_INFO);
  return NULL;
}

static void *err_thread(void *arg) {
  redirect_loop(g_pipe_err[0], ANDROID_LOG_ERROR);
  return NULL;
}

static int start_redirect(void) {
  setvbuf(stdout, NULL, _IONBF, 0);
  setvbuf(stderr, NULL, _IONBF, 0);
  if (pipe(g_pipe_out) != 0) return -1;
  if (pipe(g_pipe_err) != 0) return -1;
  dup2(g_pipe_out[1], STDOUT_FILENO);
  dup2(g_pipe_err[1], STDERR_FILENO);
  if (pthread_create(&g_th_out, NULL, out_thread, NULL) != 0) return -1;
  pthread_detach(g_th_out);
  if (pthread_create(&g_th_err, NULL, err_thread, NULL) != 0) return -1;
  pthread_detach(g_th_err);
  return 0;
}

extern "C" jint JNICALL
Java_com_janeasystems_cdvnodejsmobile_NodeJS_startNodeWithArguments(
    JNIEnv *env, jclass /* clazz */, jobjectArray arguments, jstring nodePath, jboolean redirect) {

  const char *path = env->GetStringUTFChars(nodePath, NULL);
  if (path != NULL) {
    setenv("NODE_PATH", path, 1);
    env->ReleaseStringUTFChars(nodePath, path);
  }

  jsize argc = env->GetArrayLength(arguments);
  char **argv = (char **)calloc((size_t)argc + 1, sizeof(char *));
  if (argv == NULL) return -1;
  for (jsize i = 0; i < argc; i++) {
    jstring arg = (jstring)env->GetObjectArrayElement(arguments, i);
    const char *utf = env->GetStringUTFChars(arg, NULL);
    argv[i] = strdup(utf == NULL ? "" : utf);
    if (utf != NULL) env->ReleaseStringUTFChars(arg, utf);
    env->DeleteLocalRef(arg);
  }

  if (redirect) start_redirect();

  int code = node::Start((int)argc, argv);

  for (jsize i = 0; i < argc; i++) free(argv[i]);
  free(argv);
  return (jint)code;
}
