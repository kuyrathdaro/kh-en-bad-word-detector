import { useEffect, useState } from "react";
import { call } from "./api.js";
import ScoreMeter, { riskTier } from "./components/ScoreMeter.jsx";
import { SAMPLES } from "./i18n.js";

const MAX_LENGTH = 2000;
const MAX_HISTORY = 8;
const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || "");

export default function CheckPage({ t }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!busy) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 3000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  async function runCheck(overrideText) {
    const candidate = typeof overrideText === "string" ? overrideText : text;
    if (!candidate.trim() || busy) return;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const reply = await call("/web/check", { body: { text: candidate } });
      const data = await reply.json();
      setResult(data);
      setHistory((prev) => {
        const cleaned = prev.filter((item) => item.text !== candidate);
        return [{ text: candidate, result: data, id: Date.now() }, ...cleaned].slice(0, MAX_HISTORY);
      });
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    runCheck();
  }

  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && text.trim() && !busy) {
      event.preventDefault();
      runCheck();
    }
  }

  function clickSample(sampleText) {
    if (busy) return;
    setText(sampleText);
    runCheck(sampleText);
  }

  function loadHistory(entry) {
    setText(entry.text);
    setResult(entry.result);
    setError("");
  }

  const nearLimit = text.length > 1800;
  const percent = result ? Math.round(result.score * 100) : 0;
  const tier = result ? riskTier(result.score, result.flagged) : null;
  const verdictHeading =
    tier === "rude"
      ? t("verdictRude")
      : tier === "borderline"
        ? t("verdictBorderline")
        : t("verdictFine");
  const verdictSub =
    tier === "rude"
      ? t("verdictRudeSub")
      : tier === "borderline"
        ? t("verdictBorderlineSub")
        : t("verdictFineSub");

  return (
    <div className="checker-stack">
      <div className="page-intro">
        <h1>{t("checkTitle")}</h1>
        <p>{t("checkSubtitle")}</p>
      </div>

      <div className="checker-grid">
        <section className="surface-card checker-composer" aria-label={t("wishMessage")}>
          <form className="form-stack" onSubmit={submit}>
            <div className="field">
              <div className="field-header">
                <label className="field-label" htmlFor="text">
                  {t("wishMessage")}
                </label>
                <span className={`char-counter${nearLimit ? " is-near-limit" : ""}`}>
                  {text.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}
                </span>
              </div>
              <textarea
                id="text"
                className="textarea textarea-check"
                rows={5}
                maxLength={MAX_LENGTH}
                required
                placeholder={t("wishPlaceholder")}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setResult(null);
                  setError("");
                }}
                onKeyDown={handleKeyDown}
              />
            </div>

            <div className="samples-row" aria-label={t("tryExample")}>
              <span className="samples-label">{t("tryExample")}</span>
              {SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  id={sample.id}
                  type="button"
                  className={`sample-chip${text === sample.text ? " is-active" : ""}`}
                  disabled={busy}
                  onClick={() => clickSample(sample.text)}
                >
                  {t(sample.labelKey)}
                </button>
              ))}
            </div>

            {slow && <p className="cold-start-hint">{t("wakingUp")}</p>}

            <div className="action-bar">
              <button
                id="check-clear"
                type="button"
                className="btn btn-secondary"
                disabled={!text || busy}
                onClick={() => {
                  setText("");
                  setResult(null);
                  setError("");
                }}
              >
                {t("clear")}
              </button>
              <div className="action-bar-right">
                <span className="shortcut-hint">
                  <kbd className="kbd">{IS_MAC ? "⌘" : "Ctrl"}</kbd> + <kbd className="kbd">Enter</kbd>
                </span>
                <button
                  id="check-submit"
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !text.trim()}
                >
                  {busy && <span className="spinner" aria-hidden="true" />}
                  {busy ? t("checking") : t("checkWish")}
                </button>
              </div>
            </div>
          </form>
        </section>

        <section
          className={`surface-card decision-card${result ? ` is-${tier}` : ""}`}
          aria-label={t("decisionTitle")}
          aria-live="polite"
        >
          <div className="decision-card-head">
            <h2 className="decision-label">{t("decisionTitle")}</h2>
          </div>

          {error && (
            <div className="banner banner-error">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {!error && !result && (
            <div className="decision-empty">
              <div className="decision-empty-head">
                <div className="decision-empty-icon" aria-hidden="true">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3 5 6v6c0 4.8 3 8.8 7 10 4-1.2 7-5.2 7-10V6l-7-3Z" />
                    <path d="m9 12.2 2.1 2.1 4-4.2" />
                  </svg>
                </div>
                <div>
                  <strong>{t("emptyHeadline")}</strong>
                  <p>{t("emptySub")}</p>
                </div>
              </div>

              <div className="layer-list">
                <div className="layer-row">
                  <span className="layer-badge">1</span>
                  <div className="layer-copy">
                    <span className="layer-name">{t("layerWordList")}</span>
                    <span className="layer-value">{t("layerWordListIdle")}</span>
                  </div>
                </div>
                <div className="layer-row">
                  <span className="layer-badge">2</span>
                  <div className="layer-copy">
                    <span className="layer-name">{t("layerAiModel")}</span>
                    <span className="layer-value">{t("layerAiModelIdle")}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!error && result && (
            <div className="decision-body">
              <div className="result-top">
                <div className="result-verdict">
                  <div className="result-icon" aria-hidden="true">
                    {tier === "rude" ? (
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                        <path d="M12 9v4" />
                        <path d="M12 17h.01" />
                      </svg>
                    ) : tier === "borderline" ? (
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 8v4" />
                        <path d="M12 16h.01" />
                      </svg>
                    ) : (
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <strong className="result-heading">{verdictHeading}</strong>
                    <p className="result-sub">{verdictSub}</p>
                  </div>
                </div>
                <div className="result-score-box">
                  <div className="result-score-value">{percent}%</div>
                  <div className="result-score-label">{t("rudenessScore")}</div>
                </div>
              </div>

              <ScoreMeter
                score={result.score}
                flagged={result.flagged}
                label={t("meterLabel")}
                cutoffLabel={t("thresholdCutoff")}
              />

              <div className="layer-list">
                <div className="layer-row">
                  <span
                    className={`layer-dot ${result.reason === "word_list" ? "is-rude" : "is-fine"}`}
                    aria-hidden="true"
                  />
                  <div className="layer-copy">
                    <span className="layer-name">{t("layerWordList")}</span>
                    <span className="layer-value">
                      {result.reason === "word_list"
                        ? t("layerWordListMatched")
                        : t("layerWordListClear")}
                    </span>
                  </div>
                </div>
                <div className="layer-row">
                  <span
                    className={`layer-dot ${
                      result.reason === "word_list"
                        ? "is-skipped"
                        : tier === "rude"
                          ? "is-rude"
                          : tier === "borderline"
                            ? "is-borderline"
                            : "is-fine"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="layer-copy">
                    <span className="layer-name">{t("layerAiModel")}</span>
                    <span className="layer-value">
                      {result.reason === "word_list"
                        ? t("layerAiModelSkipped")
                        : `${t("aiModelEvaluated")} (${percent}%)`}
                    </span>
                    {result.model_version && (
                      <span className="mono-badge layer-model-badge">{result.model_version}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {history.length > 0 && (
        <section className="surface-card history-card" aria-label={t("recentChecks")}>
          <div className="history-head">
            <div className="history-title-wrap">
              <h2>{t("recentChecks")}</h2>
              <span className="history-hint">{t("recentChecksHint")}</span>
            </div>
            <button
              id="history-clear"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setHistory([])}
            >
              {t("clear")}
            </button>
          </div>
          <ul className="history-list">
            {history.map((entry) => {
              const entryTier = riskTier(entry.result.score, entry.result.flagged);
              const entryPct = Math.round(entry.result.score * 100);
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    className={`history-item${text === entry.text ? " is-active" : ""}`}
                    onClick={() => loadHistory(entry)}
                  >
                    <span className="history-text">{entry.text}</span>
                    <span className={`tag tag-${entryTier}`}>
                      {entryTier === "rude"
                        ? t("verdictRude")
                        : entryTier === "borderline"
                          ? t("verdictBorderline")
                          : t("verdictFine")}{" "}
                      · {entryPct}%
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <aside className="notice-strip" aria-label={t("accuracyNoticeTitle")}>
        <div className="notice-item">
          <div className="notice-icon" aria-hidden="true">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <div className="notice-copy">
            <strong>{t("privacyNoticeTitle")}</strong>
            <p>{t("privacyNoticeBody")}</p>
          </div>
        </div>
        <div className="notice-item">
          <div className="notice-icon is-warning" aria-hidden="true">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
          </div>
          <div className="notice-copy">
            <strong>{t("accuracyNoticeTitle")}</strong>
            <p>{t("accuracyNoticeBody")}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
