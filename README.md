# Khmer/English bad word detector

Scores a message in Khmer or English from 0 to 1 and flags rude ones. Other apps call it over HTTP.

> **Status: starter.** The model is an XLM-R that already knows rude English. It has
> not been taught Khmer yet: that needs labelled Khmer messages and the notebook below.
> Do not rely on it to moderate Khmer messages until then.

## Structure

```
web/             front end: one page to try the detector
api/             back end: public API (key, input checks, threshold), serves web/
model_service/   AI: text clean-up, training, and the internal scoring service
notebooks/       fine-tune XLM-R on a free Colab or Kaggle GPU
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

The first start downloads XLM-R (about 1 GB). Until it is ready the page says the
detector is unavailable.

Without Docker (Python 3.13):

```sh
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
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

The reply looks like this (made-up score):

```json
{"score": 0.93, "flagged": true, "model_version": "xlmr-kh-en"}
```

Call it from your app's server, not from browser code, so the key stays secret.

| Setting | Default | Meaning |
|---|---|---|
| `API_KEY` | empty | Key callers must send. Empty means open to anyone: set it before going public |
| `THRESHOLD` | `0.5` | Score at which a message is flagged |
| `MODEL_URL` | `http://localhost:8001` | Where the API finds the model service |
| `MODEL` | `unitary/multilingual-toxic-xlm-roberta` | A Hugging Face model name, a fine-tuned folder, or a baseline `.joblib` file |
| `MODEL_REVISION` | `main` | Which version of a Hugging Face model to use |

## Teach it Khmer

Open [`notebooks/finetune_xlmr.ipynb`](notebooks/finetune_xlmr.ipynb) in Colab or
Kaggle with a GPU and give it a CSV with `text`, `lang` and `label` columns. Keep
English messages in it too, or the model can forget its English. The notebook compares
three models on messages none of them trained on: the small baseline, XLM-R before, and
XLM-R after. Uploading the result to Hugging Face Hub is optional and off by default.

To run the small baseline instead of XLM-R:

```sh
python -m model_service.train
MODEL=artifacts/model.joblib uvicorn model_service.app:app --port 8001
```

With Docker, use `MODEL=artifacts/model.joblib docker compose up --build`.

## Test

```sh
python -m pytest                 # quick, no download
python -m pytest -m real_model   # downloads the real XLM-R
```

## Data

This repository is public. Put real messages in `data/private/`, which git
ignores, or upload them straight to your own Colab or Kaggle session.
