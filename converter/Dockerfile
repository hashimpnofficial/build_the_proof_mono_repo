# Turns an uploaded document into page pictures, and an image or video into a small card picture. It opens files from strangers, so it runs with no
# secrets, no internet and a memory limit (see the converter service in deployment/compose.yml).
FROM node:22-trixie-slim
# The nogui packages leave out the desktop parts of LibreOffice. Carlito and Caladea have the same widths as
# Calibri and Cambria; Noto covers Malayalam and the other Indian scripts.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libreoffice-impress-nogui libreoffice-writer-nogui libreoffice-calc-nogui poppler-utils libvips-tools ffmpegthumbnailer \
      fonts-noto-core fonts-noto-color-emoji fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server.mjs ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://localhost:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
