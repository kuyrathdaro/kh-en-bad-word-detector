from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from model_service.app import app
from model_service.normalize import normalize
from model_service.train import load_rows, train

SEED = Path(__file__).parent.parent / "data" / "seed.csv"


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    out = tmp_path_factory.mktemp("model") / "model.joblib"
    train(SEED, out)
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("MODEL", str(out))
        with TestClient(app) as test_client:
            yield test_client


def score(client, text):
    return client.post("/predict", json={"text": text}).json()["score"]


def test_normalize_drops_invisible_breaks_case_and_extra_spaces():
    assert normalize("អា\u200bល្ងង់") == "អាល្ងង់"
    assert normalize("  You   IDIOT ") == "you idiot"


def test_seed_rows_are_valid_and_unique():
    rows = load_rows(SEED)
    assert {r["label"] for r in rows} == {"0", "1"}
    assert {r["lang"] for r in rows} == {"en", "km"}
    texts = [normalize(r["text"]) for r in rows]
    assert len(texts) == len(set(texts))


@pytest.mark.parametrize(
    ("rude", "polite"),
    [("you are an idiot", "thank you for inviting us"), ("អាល្ងង់", "សូមអបអរសាទរ")],
)
def test_rude_scores_above_polite(client, rude, polite):
    assert score(client, rude) > 0.5 > score(client, polite)


def test_invisible_breaks_do_not_change_the_score(client):
    assert score(client, "អា\u200bល្ងង់") == score(client, "អាល្ងង់")


def test_load_rows_strips_utf8_bom_and_skips_blank_lines(tmp_path):
    csv_path = tmp_path / "excel.csv"
    csv_path.write_bytes(
        "\ufefftext,lang,label\n\nyou are a dog,en,1\n   ,en,0\nអាឆ្កែ,km,1\n".encode("utf-8")
    )
    rows = load_rows(csv_path)
    assert rows == [
        {"text": "you are a dog", "lang": "en", "label": "1"},
        {"text": "អាឆ្កែ", "lang": "km", "label": "1"},
    ]
