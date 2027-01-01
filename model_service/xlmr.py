"""XLM-R toxicity models: loading and scoring, shared by serving and fine-tuning."""

import json
import os
from pathlib import Path

import torch
import transformers.utils.import_utils as transformers_import_utils
from huggingface_hub import hf_hub_download

from model_service.normalize import clean


def guard_cuda_stream_probe() -> None:
    """Avoid probing CUDA during CPU inference on Transformers v5+.

    On Hugging Face ZeroGPU, API routes score on the CPU in the main process
    before ZeroGPU forks a GPU worker for `@spaces.GPU`. Transformers v5's
    `is_cuda_stream_capturing()` calls `torch.cuda.is_current_stream_capturing()`
    even for CPU tensors, which poisons CUDA in the GPU-less parent so later
    forked workers fail with `RuntimeError: No CUDA GPUs are available`.
    """
    original = getattr(transformers_import_utils, "is_cuda_stream_capturing", None)
    if original is None or getattr(original, "_zerogpu_safe", False):
        return

    def _safe_is_cuda_stream_capturing(*args, **kwargs) -> bool:
        if os.getenv("SPACES_ZERO_GPU") == "1" and not os.getenv("CUDA_VISIBLE_DEVICES"):
            return False
        if not torch.cuda.is_initialized():
            return False
        return original(*args, **kwargs)

    _safe_is_cuda_stream_capturing._zerogpu_safe = True
    transformers_import_utils.is_cuda_stream_capturing = _safe_is_cuda_stream_capturing


guard_cuda_stream_probe()

from transformers import AutoModelForSequenceClassification, AutoTokenizer  # noqa: E402

BASE_MODEL = "unitary/multilingual-toxic-xlm-roberta"
MAX_TOKENS = 256
OVERLAP = 32


def load_model_metrics(source: str, revision: str = "main") -> dict | None:
    """Read optional metrics.json saved next to a fine-tuned model (local or Hub)."""
    path = Path(source)
    try:
        if path.is_dir():
            metrics_file = path / "metrics.json"
            if not metrics_file.is_file():
                return None
            return json.loads(metrics_file.read_text(encoding="utf-8"))
        downloaded = hf_hub_download(source, "metrics.json", revision=revision)
        return json.loads(Path(downloaded).read_text(encoding="utf-8"))
    except Exception:
        return None


def toxic_logit(logits: torch.Tensor, config) -> torch.Tensor:
    """One number per text; its sigmoid is the toxicity score.

    Keeping the model's own output layer, rather than starting a new one, is
    what lets fine-tuning build on the English it already knows.
    """
    if config.num_labels == 1:
        return logits[:, 0]
    if config.num_labels == 2:  # neutral, toxic: same as softmax
        return logits[:, 1] - logits[:, 0]
    for index, name in config.id2label.items():
        if name.lower() in ("toxic", "toxicity"):
            return logits[:, int(index)]
    raise ValueError(f"no toxic label among {list(config.id2label.values())}")


class XlmrModel:
    def __init__(self, source: str, revision: str = "main"):
        self.tokenizer = AutoTokenizer.from_pretrained(source, revision=revision)
        self.model = AutoModelForSequenceClassification.from_pretrained(source, revision=revision)
        self.model.eval()
        path = Path(source)
        self.version = path.name if path.is_dir() else f"{source}@{revision}"
        self.metrics = load_model_metrics(source, revision)

    def score(self, text: str) -> float:
        # Long messages are read in overlapping parts and the rudest part counts,
        # so an insult at the end is not cut off.
        parts = self.tokenizer(
            clean(text),
            truncation=True,
            max_length=MAX_TOKENS,
            stride=OVERLAP,
            return_overflowing_tokens=True,
            padding=True,
            return_tensors="pt",
        ).to(self.model.device)
        with torch.inference_mode():
            logits = self.model(
                input_ids=parts["input_ids"], attention_mask=parts["attention_mask"]
            ).logits
        return torch.sigmoid(toxic_logit(logits, self.model.config)).max().item()
