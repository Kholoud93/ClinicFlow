# The web app, built here and served by Caddy, which also gets the HTTPS
# certificate and passes /api to the API.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM caddy:2-alpine
COPY deploy/hostinger/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
