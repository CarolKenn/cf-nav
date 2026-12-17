# cf-nav · Docker 镜像
# 运行时零依赖：只用 Node 内置模块 + 全局 fetch，源码直接拷进去就能跑。
FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY src ./src
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

ENV NODE_ENV=production \
    PORT=8787 \
    DATA_DIR=/data

# su-exec 用来在 entrypoint 里从 root 降权到 node；/data 是 KV 落盘的卷
RUN apk add --no-cache su-exec \
 && chmod +x /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /data \
 && chown -R node:node /data /app

EXPOSE 8787
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${SERVER_PORT:-${PORT:-8787}}/healthz" >/dev/null || exit 1'

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.mjs"]
