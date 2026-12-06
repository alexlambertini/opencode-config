FROM node:22-alpine
WORKDIR /app
COPY panel/ /app/
COPY config/postura-critica.md /app/defaults/postura-critica.md
ENV PANEL_BIND=0.0.0.0 PANEL_DOCKER=1 PANEL_PORT=4000
EXPOSE 4000
USER node
CMD ["node", "server.js", "--config", "/config", "--project", "/projects"]
