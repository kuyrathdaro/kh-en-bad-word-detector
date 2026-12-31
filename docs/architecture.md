# Architecture

```
your app (e.g. wedding site server) ──┐
                                      ├─> API :8000 ──> model service :8001
browser ──> web page (served by API) ─┘   public         internal
```

| Part | Technology | Job |
|---|---|---|
| Front end | Plain HTML, CSS, JavaScript | Try a message, see the score. No build step |
| Back end | FastAPI | API key, input limits, threshold, stable `/v1/check` contract |
| AI | scikit-learn now, XLM-R later | Clean the text and return a score |

## Why it is split this way

- **The API and the model are separate** so the model can be replaced, or moved
  to a bigger machine, without callers changing anything.
- **The threshold is in the API**, because how strict to be is a product choice
  that should not need retraining.
- **Character pieces, not words**, because Khmer has no spaces between words.
- **The same `normalize()` runs in training and serving.** Khmer text may contain
  invisible break characters, which would otherwise make identical words differ.
- **Messages are never logged by this code.** They can be private.

## Roadmap

1. **Starter**: every piece working end to end on example data.
2. **Labelled data**: agree what counts as rude, then collect and label messages in
   both languages, including Khmer typed in Latin letters. Keep a fixed test set
   that is never trained on.
3. **Baseline**: retrain TF-IDF + logistic regression, choose the threshold from the
   test set, and publish the model to Hugging Face Hub, pinned by revision.
4. **XLM-R**: fine-tune on Colab or Kaggle. Switch only if it beats the baseline on
   the same test set by enough to justify its size and slower CPU speed.
5. **Launch**: hosting, HTTPS, rate limits, then connect the wedding site.
