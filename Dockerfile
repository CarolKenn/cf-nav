# cf-nav · Docker 镜像
# 运行时零依赖：只用 Node 内置模块 + 全局 fetch，源码直接拷进去就能跑。
FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY src ./src

ENV NODE_ENV=production \
    PORT=8787 \
    DATA_DIR=/data

# /data 挂卷持久化 KV（kv.json），非 root 运行
RUN mkdir -p /data && chown -R node:node /data /app
USER node

EXPOSE 8787
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8787/healthz >/dev/null || exit 1

CMD ["node", "server.mjs"]
