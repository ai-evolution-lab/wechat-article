#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

NODE_BIN=""
if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
else
  ARCH="$(uname -m)"
  case "$ARCH" in
    arm64) NODE_ARCH="arm64" ;;
    x86_64) NODE_ARCH="x64" ;;
    *) echo "不支持的 Mac 架构：$ARCH"; read -r; exit 1 ;;
  esac

  NODE_VERSION="v22.22.2"
  NODE_DIR=".runtime/node-${NODE_VERSION}-darwin-${NODE_ARCH}"
  NODE_TAR="${NODE_DIR}.tar.xz"
  NODE_URL="https://nodejs.org/dist/${NODE_VERSION}/node-${NODE_VERSION}-darwin-${NODE_ARCH}.tar.xz"

  if [ ! -x "${NODE_DIR}/bin/node" ]; then
    mkdir -p .runtime
    echo "未检测到 Node.js，正在下载本地运行时..."
    curl -L "$NODE_URL" -o "$NODE_TAR"
    tar -xf "$NODE_TAR" -C .runtime
  fi

  export PATH="$PWD/${NODE_DIR}/bin:$PATH"
  NODE_BIN="$PWD/${NODE_DIR}/bin/node"
fi

echo "Node: $("$NODE_BIN" -v)"

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules ]; then
  echo "正在安装依赖..."
  npm install
fi

(sleep 4; open "http://localhost:5173") &
npm run dev
