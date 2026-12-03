# Imagen del frontend (React + Vite) servida con Nginx. Construcción en dos etapas:
#  1) "build": Node compila la aplicación a archivos estáticos (dist/).
#  2) "runtime": Nginx sirve esos archivos y reenvía /api al backend. La imagen final no lleva Node
#     ni node_modules.

# ---------- Etapa 1: compilación ----------
FROM node:22-alpine AS build
WORKDIR /app

# Dependencias primero (capa en caché mientras package-lock.json no cambie).
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# En Docker la app arranca conectada al backend real en vez de en modo demostración.
ARG VITE_MODO_INICIAL=live
ENV VITE_MODO_INICIAL=${VITE_MODO_INICIAL}
RUN npm run build

# ---------- Etapa 2: servidor web ----------
FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
    CMD wget -q --spider http://127.0.0.1/ || exit 1
