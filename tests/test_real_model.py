"""Downloads the real XLM-R (about 1 GB): python -m pytest -m real_model"""

from pathlib import Path

import pytest

from model_service.finetune import finetune
from model_service.xlmr import BASE_MODEL, XlmrModel

pytestmark = pytest.mark.real_model


def test_english_works_before_any_training():
    model = XlmrModel(BASE_MODEL)
    rude, polite = model.score("you are a stupid idiot"), model.score("thank you for inviting us")
    print(f"labels={model.model.config.id2label} rude={rude:.3f} polite={polite:.3f}")
    assert rude > 0.5 > polite


def test_real_model_can_be_finetuned(tmp_path):
    out = tmp_path / "tuned"
    seed = Path(__file__).parent.parent / "data" / "seed.csv"
    finetune(seed, out, epochs=1, batch_size=8)
    model = XlmrModel(str(out))
    assert model.score("you are a stupid idiot") > model.score("thank you for inviting us")
