import { useEffect, useMemo, useRef, useState } from "react";
import { call } from "./api.js";
import ScoreMeter, { riskTier } from "./components/ScoreMeter.jsx";
import { BATCH_SAMPLE_TEXT, SAMPLES } from "./i18n.js";

const MAX_LENGTH = 2000;
const MAX_HISTORY = 8;
const MAX_BATCH_LINES = 15;
const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || "");

export default function CheckPage({ t }) {
  const [mode, setMode] = useState("single");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);

  const [batchText, setBatchText] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchSlow, setBatchSlow] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });
  const [batchRows, setBatchRows] = useState([]);
  const [batchError, setBatchError] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const batchRunRef = useRef(0);

  useEffect(() => {
    if (!busy) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 3000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  useEffect(() => {
    if (!batchBusy) {
      setBatchSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setBatchSlow(true), 3000);
    return () => window.clearTimeout(timer);
  }, [batchBusy]);

  const allBatchLines = useMemo(
    () =>
      batchText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    [batchText]
  );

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

  async function runBatchCheck(overrideText) {
    const source = typeof overrideText === "string" ? overrideText : batchText;
    const lines = source
      .split(/\r?\n/)
      .map((line) => line.trim().slice(0, MAX_LENGTH))
      .filter(Boolean)
      .slice(0, MAX_BATCH_LINES);
    if (!lines.length || batchBusy) return;

    const runId = ++batchRunRef.current;
    setBatchBusy(true);
    setBatchError("");
    setBatchRows([]);
    setBatchFilter("all");
    setBatchProgress({ done: 0, total: lines.length });

    try {
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const reply = await call("/web/check", { body: { text: line } });
        const data = await reply.json();
        if (batchRunRef.current !== runId) return;
        setBatchRows((prev) => [
          ...prev,
          { id: `${runId}-${i}`, index: i + 1, text: line, result: data },
        ]);
        setBatchProgress({ done: i + 1, total: lines.length });
      }
    } catch (problem) {
      if (batchRunRef.current !== runId) return;
      setBatchError(problem.message);
    } finally {
      if (batchRunRef.current === runId) setBatchBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    runCheck();
  }

  function submitBatch(event) {
    event.preventDefault();
    runBatchCheck();
  }

  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && text.trim() && !busy) {
      event.preventDefault();
      runCheck();
    }
  }

  function handleBatchKeyDown(event) {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key === "Enter" &&
      allBatchLines.length > 0 &&
      !batchBusy
    ) {
      event.preventDefault();
      runBatchCheck();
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

  function verdictLabel(tierValue) {
    if (tierValue === "rude") return t("verdictRude");
    if (tierValue === "borderline") return t("verdictBorderline");
    return t("verdictFine");
  }

  function clearBatch() {
    batchRunRef.current += 1;
    setBatchBusy(false);
    setBatchText("");
    setBatchRows([]);
    setBatchError("");
    setBatchFilter("all");
    setBatchProgress({ done: 0, total: 0 });
  }

  const nearLimit = text.length > 1800;
  const percent = result ? Math.round(result.score * 100) : 0;
  const tier = result ? riskTier(result.score, result.flagged) : null;
  const verdictHeading = tier ? verdictLabel(tier) : t("verdictFine");
  const verdictSub =
    tier === "rude"
      ? t("verdictRudeSub")
      : tier === "borderline"
        ? t("verdictBorderlineSub")
        : t("verdictFineSub");

  const safeCount = batchRows.filter(
    (row) => !row.result.flagged && riskTier(row.result.score, row.result.flagged) === "fine"
  ).length;
  const borderlineCount = batchRows.filter(
    (row) => !row.result.flagged && riskTier(row.result.score, row.result.flagged) === "borderline"
  ).length;
  const rudeCount = batchRows.filter((row) => row.result.flagged).length;
  const batchModelVersion =
    batchRows.find((row) => row.result.model_version)?.result.model_version ?? null;
  const filteredBatchRows = batchRows.filter((row) => {
    if (batchFilter === "rude") return row.result.flagged;
    if (batchFilter === "safe") return !row.result.flagged;
    return true;
  });

  return (
    <div className="checker-stack">
      <div className="page-intro">
        <h1>{t("checkTitle")}</h1>
        <p>{t("checkSubtitle")}</p>
      </div>

      <div className="checker-mode-row">
        <div className="mode-switch" role="tablist" aria-label={t("checkTitle")}>
          <button
            id="checker-mode-single"
            type="button"
            role="tab"
            aria-selected={mode === "single"}
            className="mode-btn"
            onClick={() => setMode("single")}
          >
            {t("modeSingle")}
          </button>
          <button
            id="checker-mode-batch"
            type="button"
            role="tab"
            aria-selected={mode === "batch"}
            className="mode-btn"
            onClick={() => setMode("batch")}
          >
            {t("modeBatch")}
          </button>
        </div>
      </div>

      {mode === "single" ? (
        <>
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
                      <kbd className="kbd">{IS_MAC ? "⌘" : "Ctrl"}</kbd> +{" "}
                      <kbd className="kbd">Enter</kbd>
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
                          <span className="mono-badge layer-model-badge">
                            {result.model_version}
                          </span>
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
                          {verdictLabel(entryTier)} · {entryPct}%
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      ) : (
        <div className="batch-stack">
          <section className="surface-card checker-composer" aria-label={t("batchInputLabel")}>
            <form className="form-stack" onSubmit={submitBatch}>
              <div className="field">
                <div className="field-header">
                  <label className="field-label" htmlFor="batch-text">
                    {t("batchInputLabel")}
                  </label>
                  <span
                    className={`char-counter${allBatchLines.length > MAX_BATCH_LINES ? " is-near-limit" : ""}`}
                  >
                    {allBatchLines.length}{" "}
                    {allBatchLines.length === 1 ? t("wishReady") : t("wishesReady")}
                  </span>
                </div>
                <textarea
                  id="batch-text"
                  className="textarea textarea-check"
                  rows={7}
                  placeholder={t("batchPlaceholder")}
                  value={batchText}
                  onChange={(event) => {
                    setBatchText(event.target.value);
                    setBatchError("");
                  }}
                  onKeyDown={handleBatchKeyDown}
                />
              </div>

              <div className="samples-row">
                <button
                  id="batch-load-samples"
                  type="button"
                  className="sample-chip"
                  disabled={batchBusy}
                  onClick={() => {
                    setBatchText(BATCH_SAMPLE_TEXT);
                    runBatchCheck(BATCH_SAMPLE_TEXT);
                  }}
                >
                  {t("batchTryExamples")}
                </button>
              </div>

              {allBatchLines.length > MAX_BATCH_LINES && (
                <p className="field-hint">{t("maxLinesNotice")}</p>
              )}
              {batchSlow && <p className="cold-start-hint">{t("wakingUp")}</p>}

              <div className="action-bar">
                <button
                  id="batch-clear"
                  type="button"
                  className="btn btn-secondary"
                  disabled={!batchText && batchRows.length === 0 && !batchError}
                  onClick={clearBatch}
                >
                  {t("clear")}
                </button>
                <div className="action-bar-right">
                  <span className="shortcut-hint">
                    <kbd className="kbd">{IS_MAC ? "⌘" : "Ctrl"}</kbd> +{" "}
                    <kbd className="kbd">Enter</kbd>
                  </span>
                  <button
                    id="batch-submit"
                    type="submit"
                    className="btn btn-primary"
                    disabled={batchBusy || allBatchLines.length === 0}
                  >
                    {batchBusy && <span className="spinner" aria-hidden="true" />}
                    {batchBusy
                      ? `${t("testingProgress")} ${batchProgress.done} / ${batchProgress.total}…`
                      : t("batchCheckAll")}
                  </button>
                </div>
              </div>
            </form>
          </section>

          <section
            className="surface-card"
            aria-label={t("batchResultsTitle")}
            aria-live="polite"
          >
            <div className="batch-summary-bar">
              <div className="batch-summary-left">
                <h2>{t("batchResultsTitle")}</h2>
                {batchRows.length > 0 && (
                  <div className="batch-summary-counts">
                    <span className="tag tag-fine">
                      {t("verdictFine")}: {safeCount}
                    </span>
                    {borderlineCount > 0 && (
                      <span className="tag tag-borderline">
                        {t("verdictBorderline")}: {borderlineCount}
                      </span>
                    )}
                    <span className="tag tag-rude">
                      {t("verdictRude")}: {rudeCount}
                    </span>
                    <span className="field-hint">
                      {batchRows.length} {t("batchCheckedCount")}
                    </span>
                  </div>
                )}
                {batchModelVersion && <span className="mono-badge">{batchModelVersion}</span>}
              </div>

              {batchRows.length > 0 && (
                <div className="script-pills" role="group" aria-label={t("batchResultsTitle")}>
                  {[
                    { value: "all", label: t("batchFilterAll") },
                    { value: "rude", label: t("batchFilterFlagged") },
                    { value: "safe", label: t("batchFilterSafe") },
                  ].map((pill) => (
                    <button
                      key={pill.value}
                      id={`batch-filter-${pill.value}`}
                      type="button"
                      className={`pill-btn${batchFilter === pill.value ? " is-active" : ""}`}
                      aria-pressed={batchFilter === pill.value}
                      onClick={() => setBatchFilter(pill.value)}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {batchError && (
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
                <span>{batchError}</span>
              </div>
            )}

            {batchRows.length === 0 && !batchBusy && !batchError && (
              <p className="empty-state">{t("batchEmptySub")}</p>
            )}

            {batchRows.length > 0 && filteredBatchRows.length === 0 && (
              <p className="empty-state">{t("batchNoFilterMatch")}</p>
            )}

            {filteredBatchRows.length > 0 && (
              <div className="batch-results-list">
                {filteredBatchRows.map((row) => {
                  const rowTier = riskTier(row.result.score, row.result.flagged);
                  const rowPct = Math.round(row.result.score * 100);
                  return (
                    <article key={row.id} className={`batch-row is-${rowTier}`}>
                      <div className="batch-row-top">
                        <span className="batch-row-index">#{row.index}</span>
                        <span className="batch-row-text">{row.text}</span>
                        <div className="batch-row-right">
                          <span className={`tag tag-${rowTier}`}>{verdictLabel(rowTier)}</span>
                          <strong className="live-score-num">{rowPct}%</strong>
                        </div>
                      </div>
                      <ScoreMeter
                        score={row.result.score}
                        flagged={row.result.flagged}
                        label={t("meterLabel")}
                        cutoffLabel={t("thresholdCutoff")}
                      />
                      <div className="batch-row-meta">
                        <span>
                          {row.result.reason === "word_list"
                            ? t("wordListBlocked")
                            : t("aiModelEvaluated")}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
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
