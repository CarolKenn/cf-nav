#!/bin/sh
set -e

# 以 root 启动时（compose / docker run 默认就是），先把 /data 交给 node 用户再降权。
# 原因：绑定宿主机目录时，目录往往是 root:root，非 root 用户写不了 kv.json。
if [ "$(id -u)" = "0" ]; then
  mkdir -p "${DATA_DIR:-/data}"
  chown -R node:node "${DATA_DIR:-/data}" 2>/dev/null || true
  exec su-exec node:node "$@"
fi

exec "$@"
