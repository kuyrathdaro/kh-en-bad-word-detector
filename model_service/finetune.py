"""Fine-tune XLM-R on labelled messages. Needs a GPU for real data:
use notebooks/finetune_xlmr.ipynb on Colab or Kaggle.

python -m model_service.finetune --data data/private/messages.csv
"""

import argparse
import json
import random
from collections import Counter
from pathlib import Path

import torch
from sklearn.metrics import precision_recall_fscore_support
from sklearn.model_selection import train_test_split

from model_service.normalize import clean
from model_service.train import build_pipeline, load_rows
from model_service.xlmr import BASE_MODEL, MAX_TOKENS, XlmrModel, toxic_logit


THRESHOLDS = (0.3, 0.4, 0.5, 0.6, 0.7)


def measure(rows: list[dict], scores: list[float], threshold: float = 0.5) -> dict:
    """Precision, recall and F1 at the given threshold, for each language."""
    result = {}
    for lang in sorted({r["lang"] for r in rows}):
        pairs = [
            (int(r["label"]), int(s >= threshold)) for r, s in zip(rows, scores) if r["lang"] == lang
        ]
        p, r, f1, _ = precision_recall_fscore_support(
            *zip(*pairs), average="binary", zero_division=0
        )
        result[lang] = {
            "n": len(pairs),
            "precision": round(float(p), 3),
            "recall": round(float(r), 3),
            "f1": round(float(f1), 3),
        }
    return result


def measure_thresholds(
    rows: list[dict], scores: list[float], thresholds: tuple[float, ...] = THRESHOLDS
) -> dict:
    """Precision, recall and F1 per language across candidate thresholds."""
    return {f"{t:.1f}": measure(rows, scores, threshold=t) for t in thresholds}


def dedupe(rows: list[dict]) -> list[dict]:
    """Keep the first row per unique cleaned text so duplicates cannot leak across splits."""
    seen: set[str] = set()
    unique = []
    for row in rows:
        key = clean(row["text"])
        if key and key not in seen:
            seen.add(key)
            unique.append(row)
    return unique


def split_rows(rows: list[dict]) -> tuple[list[dict], list[dict]]:
    """Split rows into train and test, keeping singletons in train and falling back safely on small data."""
    groups = Counter(f"{r['lang']}:{r['label']}" for r in rows)
    single = [r for r in rows if groups[f"{r['lang']}:{r['label']}"] == 1]
    rest = [r for r in rows if groups[f"{r['lang']}:{r['label']}"] > 1]
    strata = [f"{r['lang']}:{r['label']}" for r in rest]
    n_strata = len(set(strata))
    n_test = max(n_strata, round(len(rest) * 0.2))
    label_counts = Counter(r["label"] for r in rest)
    if len(rest) >= 2 * n_strata:
        train_rows, test_rows = train_test_split(
            rest, test_size=n_test, random_state=0, stratify=strata
        )
    elif len(rest) >= 4 and len(label_counts) == 2 and all(c >= 2 for c in label_counts.values()):
        train_rows, test_rows = train_test_split(
            rest,
            test_size=max(2, round(len(rest) * 0.2)),
            random_state=0,
            stratify=[r["label"] for r in rest],
        )
    else:
        train_rows, test_rows = train_test_split(
            rest, test_size=max(1, round(len(rest) * 0.2)), random_state=0
        )
    train_rows += single
    return train_rows, test_rows


def fit(xlmr: XlmrModel, rows: list[dict], epochs: int, batch_size: int, lr: float) -> None:
    model, device = xlmr.model, xlmr.model.device
    steps = epochs * -(-len(rows) // batch_size)
    warmup = max(1, steps // 10)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    schedule = torch.optim.lr_scheduler.LambdaLR(
        optimizer, lambda s: min((s + 1) / warmup, (steps - s) / max(1, steps - warmup))
    )
    use_amp = device.type == "cuda"
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)
    positives = sum(int(r["label"]) for r in rows)
    negatives = len(rows) - positives
    pos_weight = (
        torch.tensor([negatives / positives], device=device) if positives and negatives else None
    )
    model.train()
    optimizer.zero_grad(set_to_none=True)
    for epoch in range(epochs):
        order = random.sample(rows, len(rows))
        total = 0.0
        for start in range(0, len(order), batch_size):
            batch = order[start : start + batch_size]
            inputs = xlmr.tokenizer(
                [clean(r["text"]) for r in batch],
                truncation=True,
                max_length=MAX_TOKENS,
                padding=True,
                return_tensors="pt",
            ).to(device)
            labels = torch.tensor([float(r["label"]) for r in batch], device=device)
            with torch.autocast(device.type, dtype=torch.float16, enabled=use_amp):
                logits = model(
                    input_ids=inputs["input_ids"], attention_mask=inputs["attention_mask"]
                ).logits
            loss = torch.nn.functional.binary_cross_entropy_with_logits(
                toxic_logit(logits, model.config).float(), labels, pos_weight=pos_weight
            )
            scaler.scale(loss).backward()
            scaler.unscale_(optimizer)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scale_before = scaler.get_scale()
            scaler.step(optimizer)
            scaler.update()
            if not use_amp or scaler.get_scale() >= scale_before:
                schedule.step()
            optimizer.zero_grad(set_to_none=True)
            total += loss.item() * len(batch)
        print(f"epoch {epoch + 1}/{epochs}: loss {total / len(rows):.4f}")
    model.eval()


def finetune(
    data: Path,
    out: Path,
    test: Path | None = None,
    base: str = BASE_MODEL,
    revision: str = "main",
    epochs: int = 3,
    batch_size: int = 16,
    lr: float = 2e-5,
) -> dict:
    random.seed(0)
    torch.manual_seed(0)
    rows = dedupe(load_rows(data))
    if test:
        train_rows, test_rows = rows, dedupe(load_rows(test))
        seen = {clean(r["text"]) for r in train_rows}
        if any(clean(r["text"]) in seen for r in test_rows):
            raise ValueError("some test messages are also in the training data")
    else:
        train_rows, test_rows = split_rows(rows)

    baseline = build_pipeline().fit(
        [r["text"] for r in train_rows], [int(r["label"]) for r in train_rows]
    )
    xlmr = XlmrModel(base, revision)
    xlmr.model.to("cuda" if torch.cuda.is_available() else "cpu")

    texts = [r["text"] for r in test_rows]
    metrics = {
        "baseline": measure(test_rows, list(baseline.predict_proba(texts)[:, 1])),
        "xlmr_before": measure(test_rows, [xlmr.score(t) for t in texts]),
    }
    fit(xlmr, train_rows, epochs, batch_size, lr)
    after_scores = [xlmr.score(t) for t in texts]
    metrics["xlmr_after"] = measure(test_rows, after_scores)
    metrics["thresholds"] = measure_thresholds(test_rows, after_scores)

    out.mkdir(parents=True, exist_ok=True)
    xlmr.model.save_pretrained(out)
    xlmr.tokenizer.save_pretrained(out)
    summary = {"base": base, "revision": revision, "trained_on": len(train_rows), **metrics}
    (out / "metrics.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))
    print(f"saved {out}")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path("data/seed.csv"))
    parser.add_argument("--test", type=Path, help="fixed test CSV; default: hold out 20%% of --data")
    parser.add_argument("--out", type=Path, default=Path("artifacts/xlmr-kh-en"))
    parser.add_argument("--base", default=BASE_MODEL)
    parser.add_argument("--revision", default="main")
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=2e-5)
    finetune(**vars(parser.parse_args()))
