#!/usr/bin/env bash
# 局域网传输中枢 · Linux / macOS 启动脚本
cd "$(dirname "$0")"
exec node server.js "$@"
