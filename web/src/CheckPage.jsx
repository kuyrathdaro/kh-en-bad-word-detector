import { useState } from "react";
import { call } from "./api.js";

const MAX_LENGTH = 2000;

const SAMPLES = [
  {
    id: "sample-khmer-fine",
    label: "Polite Khmer",
    text: "សូមជូនពរគូស្វាមីភរិយាថ្មីមានសុភមង្គល",
  },
  {
    id: "sample-dog-fine",
    label: 'Harmless "dog"',
    text: "Wishing you and your cute dog a happy life!",
  },
  {
    id: "sample-insult-rude",
    label: "Rude insult",
    text: "You are such a dog, get lost",
  },
];

export default function CheckPage() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function runCheck() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const reply = await call("/web/check", { body: { text } });
      setResult(await reply.json());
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

  function fillSample(sampleText) {
    setText(sampleText);
    setResult(null);
    setError("");
  }

  const nearLimit = text.length > 1800;
  const percent = result ? Math.round(result.score * 100) : 0;

  return (
    <>
      <div className="page-intro">
        <h1>Check a wish</h1>
        <p>
          Paste or type a wish in Khmer, English, or Romanized Khmer to check whether it is polite
          or rude.
        </p>
      </div>

      <section className="surface-card" aria-label="Message checker">
        <form className="form-stack" onSubmit={submit}>
          <div className="field">
            <div className="field-header">
              <label className="field-label" htmlFor="text">Wish message</label>
              <span className={`char-counter${nearLimit ? " is-near-limit" : ""}`}>
                {text.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}
              </span>
            </div>
            <textarea
              id="text"
              className="textarea textarea-check"
              rows={4}
              maxLength={MAX_LENGTH}
              required
              placeholder="Type a wish in Khmer, English, or Khmer Latin…"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setResult(null);
                setError("");
              }}
              onKeyDown={handleKeyDown}
            />
          </div>

          <div className="samples-row" aria-label="Quick example wishes">
            <span className="samples-label">Try an example:</span>
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                id={sample.id}
                type="button"
                className="sample-chip"
                disabled={busy}
                onClick={() => fillSample(sample.text)}
              >
                {sample.label}
              </button>
            ))}
          </div>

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
              Clear
            </button>
            <div className="action-bar-right">
              <span className="shortcut-hint">
                <kbd className="kbd">Ctrl</kbd> + <kbd className="kbd">Enter</kbd>
              </span>
              <button id="check-submit" type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>
                {busy && <span className="spinner" aria-hidden="true" />}
                {busy ? "Checking…" : "Check wish"}
              </button>
            </div>
          </div>
        </form>
      </section>

      <div className="status-region" role="status" aria-live="polite">
        {error && (
          <div className="banner banner-error">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className={`result-card ${result.flagged ? "is-rude" : "is-fine"}`}>
            <div className="result-top">
              <div className="result-verdict">
                <div className="result-icon" aria-hidden="true">
                  {result.flagged ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                      <path d="M12 9v4" />
                      <path d="M12 17h.01" />
                    </svg>
                  ) : (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </div>
                <div>
                  <strong className="result-heading">{result.flagged ? "Rude" : "Fine"}</strong>
                  <p className="result-sub">
                    {result.flagged ? "Flagged — may be offensive" : "Safe to publish"}
                  </p>
                </div>
              </div>
              <div className="result-score-box">
                <div className="result-score-value">{percent}%</div>
                <div className="result-score-label">Rudeness score</div>
              </div>
            </div>

            <div className="meter-wrap">
              <progress className="meter" max="1" value={result.score} aria-label="Rudeness score" />
              <div className="meter-labels">
                <span>0% Safe</span>
                <span>100% Rude</span>
              </div>
            </div>

            <div className="result-meta">
              <span>
                {result.reason === "word_list"
                  ? "Blocked by admin word list"
                  : "Evaluated by AI model"}
              </span>
              {result.model_version && <span className="mono-badge">{result.model_version}</span>}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
