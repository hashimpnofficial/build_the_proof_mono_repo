# The website camera's only way to the internet. It opens public addresses only (see proxy.mjs and deployment/compose.yml).
FROM node:22-trixie-slim
WORKDIR /app
COPY addresses.mjs proxy.mjs ./
USER node
EXPOSE 3128
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD node -e "fetch('http://localhost:3128/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "proxy.mjs"]
