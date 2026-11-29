FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY site.config.json ./
COPY scripts/ ./scripts/

ENV PYTHONUNBUFFERED=1

CMD ["python3", "scripts/cloud_refresh.py"]
