"""Train the baseline model: python -m model_service.train"""

import argparse
import csv
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_recall_fscore_support
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline, make_pipeline

from model_service.normalize import normalize

VERSION = "tfidf-lr-0.1"


def build_pipeline() -> Pipeline:
    return make_pipeline(
        # Character pieces, not words: Khmer does not put spaces between words.
        TfidfVectorizer(
            preprocessor=normalize, analyzer="char", ngram_range=(1, 5), sublinear_tf=True
        ),
        LogisticRegression(alpha=0.1, class_weight="balanced", max_iter=1000),
    )


def load_rows(path: Path) -> list[dict]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return [r for r in csv.DictReader(f) if (r.get("text") or "").strip()]


def report(rows: list[dict]) -> None:
    """Print cross-validated scores for each language separately."""
    texts = [r["text"] for r in rows]
    labels = [int(r["label"]) for r in rows]
    folds = StratifiedKFold(5, shuffle=True, random_state=0)
    predicted = cross_val_predict(build_pipeline(), texts, labels, cv=folds)
    for lang in sorted({r["lang"] for r in rows}):
        idx = [i for i, r in enumerate(rows) if r["lang"] == lang]
        p, r, f1, _ = precision_recall_fscore_support(
            [labels[i] for i in idx],
            [predicted[i] for i in idx],
            average="binary",
            zero_division=0,
        )
        print(f"{lang}: n={len(idx)} precision={p:.2f} recall={r:.2f} f1={f1:.2f}")


def train(data: Path, out: Path) -> None:
    rows = load_rows(data)
    report(rows)
    pipeline = build_pipeline().fit([r["text"] for r in rows], [int(r["label"]) for r in rows])
    out.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": pipeline, "version": VERSION}, out)
    print(f"saved {out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path("data/seed.csv"))
    parser.add_argument("--out", type=Path, default=Path("artifacts/model.joblib"))
    args = parser.parse_args()
    train(args.data, args.out)
