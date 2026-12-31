import { useState } from "react";
import { call } from "./api.js";

export default function CheckPage() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    setError("");
    try {
      setResult(await (await call("/web/check", { body: { text } })).json());
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Bad word detector</h1>
      <p>Type a sentence in Khmer or English to see whether it is rude.</p>
      <form onSubmit={submit}>
        <label htmlFor="text">Sentence</label>
        <textarea
          id="text"
          rows={4}
          maxLength={2000}
          required
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setResult(null);
          }}
        />
        <button disabled={busy}>{busy ? "Checking…" : "Check"}</button>
      </form>
      <div role="status">
        {error && <p className="error">{error}</p>}
        {result && (
          <div className={`result ${result.flagged ? "rude" : "fine"}`}>
            <strong>{result.flagged ? "Rude" : "Fine"}</strong>
            <span>Rudeness score: {Math.round(result.score * 100)}%</span>
            <progress max="1" value={result.score} aria-label="Rudeness score" />
            {result.reason === "word_list" && <small>Contains a word from the admin's list.</small>}
          </div>
        )}
      </div>
    </>
  );
}
