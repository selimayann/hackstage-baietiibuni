# Owner: Ayan. Imaginea backend-ului (FastAPI).
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app

# Rulăm fără root. Datele stau în PostgreSQL (DATABASE_URL din docker-compose); fără el, în SQLite la /app/.state.
RUN useradd --create-home --uid 1000 app && mkdir -p /app/.state && chown app /app/.state
USER app

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
