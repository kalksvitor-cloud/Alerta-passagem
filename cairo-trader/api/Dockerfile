FROM python:3.12-slim
WORKDIR /app
COPY api/requirements.txt api/requirements.txt
RUN pip install --no-cache-dir -r api/requirements.txt
COPY db db
COPY api api
WORKDIR /app/api
RUN useradd -r cairo && chown -R cairo /app
USER cairo
EXPOSE 8000
CMD ["uvicorn", "cairo_api.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
