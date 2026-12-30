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
| AI | XLM-R, with TF-IDF + logistic regression as fallback | Clean the text and return a score |

## Why it is split this way

- **The API and the model are separate** so the model can be replaced, or moved
  to a bigger machine, without callers changing anything.
- **The threshold is in the API**, because how strict to be is a product choice
  that should not need retraining.
- **XLM-R starts from `unitary/multilingual-toxic-xlm-roberta`**, which already knows
  rude English. Fine-tuning keeps its output layer, so Khmer is added on top.
- **Long messages are scored in overlapping parts** and the rudest part counts, so an
  insult at the end is not cut off.
- **The baseline stays** as a small fallback and as the score XLM-R has to beat. It uses
  character pieces, not words, because Khmer has no spaces between words.
- **The same clean-up runs in training and serving.** Khmer text may contain
  invisible break characters, which would otherwise make identical words differ.
- **Messages are never logged by this code.** They can be private.

## Roadmap

1. **Starter**: every piece working end to end on example data.
2. **Labelled data**: agree what counts as rude, then collect and label messages in
   both languages, including Khmer typed in Latin letters. Keep a fixed test set
   that is never trained on.
3. **Fine-tune XLM-R** on Colab or Kaggle. Keep it only if it beats the baseline in
   both languages on the fixed test set. Choose the threshold there too.
4. **Publish** the model to Hugging Face Hub and pin it with `MODEL_REVISION`.
5. **Launch**: hosting with enough memory for XLM-R, HTTPS, rate limits, then connect
   the wedding site.
