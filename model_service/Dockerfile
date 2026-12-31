# Build from the repository root: see docker-compose.yml
FROM python:3.13-slim
WORKDIR /app
COPY model_service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY model_service model_service
COPY data data
# The small baseline is built in, as a fallback: MODEL=artifacts/model.joblib
RUN python -m model_service.train
# XLM-R is downloaded here on first start; docker-compose.yml keeps it in a volume.
ENV HF_HOME=/models
RUN mkdir /models && chown nobody /models
USER nobody
CMD ["uvicorn", "model_service.app:app", "--host", "0.0.0.0", "--port", "8001"]
