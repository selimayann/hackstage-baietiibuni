# Owner: Ayan. Imaginea de DEPLOY: un singur container care servește și aplicația, și API-ul.
# (Pentru lucru local folosim docker-compose.yml, cu nginx și PostgreSQL separate.)
# Merge pe orice serviciu care rulează un Dockerfile și dă un PORT (Render, Railway, Fly).
FROM node:24-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM python:3.14-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    STATIC_DIR=/app/static
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/app ./app
COPY --from=frontend /app/dist ./static

RUN useradd --create-home --uid 1000 app && mkdir -p /app/.state && chown app /app/.state
USER app

EXPOSE 8000
# Platforma de deploy dă portul în variabila PORT.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
