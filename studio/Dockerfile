FROM node@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4
WORKDIR /app/studio
RUN apk add --no-cache openssl tar && mkdir /data && chown node:node /data
COPY studio/package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY studio/example.json studio/*.js studio/*.html studio/*.css ./
COPY studio/locales/*.json ./locales/
COPY tlsbench/wire.cjs tlsbench/session.cjs /app/tlsbench/
USER node
CMD ["node", "index.js"]
