# Intentionally misconfigured Dockerfile for Trivy IaC demo (runs as root, latest tag)
FROM python:latest
WORKDIR /app
COPY . .
RUN pip install -r requirements.txt
CMD ["python", "app.py"]
