# Etapa 1: Build
FROM node:22-alpine AS build
WORKDIR /app

ARG VITE_API_URL=/api
ARG VITE_EXPORT_API_URL=/export-api
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_EXPORT_API_URL=$VITE_EXPORT_API_URL

COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

# Etapa 2: Servir com Nginx
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
