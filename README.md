# Khmer/English bad word detector

Scores a message in Khmer or English from 0 to 1 and flags rude ones. Other apps call it over HTTP.

> **Status: starter.** The model is trained on 40 example sentences, enough to
> prove the pieces work together but not to moderate real messages.

## Structure

```
web/             front end: one page to try the detector
api/             back end: public API (key, input checks, threshold), serves web/
model_service/   AI: text clean-up, training, and the internal scoring service
data/seed.csv    example sentences: text, lang (en/km), label (1 = rude)
tests/           tests for the API and the model
docs/            architecture and roadmap
```

See [docs/architecture.md](docs/architecture.md) for how they fit together.

## Run it

With Docker:

```sh
docker compose up --build
```

Without Docker (Python 3.13):

```sh
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
python -m model_service.train
uvicorn model_service.app:app --port 8001 &
uvicorn api.main:app --port 8000
```

Then open <http://localhost:8000>. API docs are at <http://localhost:8000/docs>.

## Call it

```sh
curl http://localhost:8000/v1/check \
  -H "Content-Type: application/json" -H "X-API-Key: $API_KEY" \
  -d '{"text": "អាល្ងង់"}'
```

```json
{"score": 0.8946, "flagged": true, "model_version": "tfidf-lr-0.1"}
```

Call it from your app's server, not from browser code, so the key stays secret.

| Setting | Default | Meaning |
|---|---|---|
| `API_KEY` | empty | Key callers must send. Empty means open to anyone: set it before going public |
| `THRESHOLD` | `0.5` | Score at which a message is flagged |
| `MODEL_URL` | `http://localhost:8001` | Where the API finds the model service |
| `MODEL_PATH` | `artifacts/model.joblib` | Model file the model service loads |

## Test

```sh
python -m pytest
```

## Data

This repository is public. Put real messages in `data/private/`, which git
ignores, and train on them with `python -m model_service.train --data <file>`.
