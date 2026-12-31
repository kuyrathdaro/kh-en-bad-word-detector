# One container for everything: web page, admin page, API and model.
# Runs as a Hugging Face Docker Space or on any other Docker host.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web .
RUN npm run build

FROM python:3.13-slim
# Spaces run containers as user 1000.
RUN useradd --create-home --uid 1000 app
WORKDIR /app
RUN chown app /app
RUN mkdir admin-data && chown app admin-data
USER app
ENV PATH=/home/app/.local/bin:$PATH HF_HOME=/home/app/hf PYTHONUNBUFFERED=1
COPY model_service/requirements.txt model_service/
COPY api/requirements.txt api/
RUN pip install --no-cache-dir --user -r model_service/requirements.txt -r api/requirements.txt

# Keep the model in the image, so waking up does not download it again.
ARG MODEL=unitary/multilingual-toxic-xlm-roberta
ENV MODEL=$MODEL
COPY model_service model_service
COPY data/seed.csv data/seed.csv
# The small baseline is a fallback: run with MODEL=artifacts/model.joblib
RUN python -m model_service.train
RUN case "$MODEL" in *.joblib) ;; *) python -c \
  "import os; from model_service.xlmr import XlmrModel; XlmrModel(os.environ['MODEL'])" ;; esac

COPY api api
COPY start.sh .
COPY --from=web /web/dist web/dist
EXPOSE 7860
CMD ["bash", "start.sh"]
