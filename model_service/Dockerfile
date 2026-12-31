# Build from the repository root: see docker-compose.yml
FROM python:3.13-slim
WORKDIR /app
COPY model_service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY model_service model_service
COPY data data
RUN python -m model_service.train
USER nobody
CMD ["uvicorn", "model_service.app:app", "--host", "0.0.0.0", "--port", "8001"]
