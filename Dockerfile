FROM python:3.11-slim

WORKDIR /app

COPY pyproject.toml .
COPY nexus/ nexus/

RUN pip install --no-cache-dir -e "."

EXPOSE 7700

CMD ["sh", "-c", "uvicorn nexus.backend.app:app --host 0.0.0.0 --port ${NEXUS_PORT:-7700}"]
