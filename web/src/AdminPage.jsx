import { useMemo, useState } from "react";
import { call } from "./api.js";

const LANGUAGES = { km: "Khmer", "km-latn": "Khmer in Latin letters", en: "English" };
const PAGE_SIZE = 50;

export default function AdminPage() {
  // Kept in memory only: reloading the page signs you out.
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState("words");

  // Runs one request and shows its result; returns the new data, or null if it failed.
  async function send(path, body) {
    setBusy(true);
    setError("");
    try {
      const latest = await (await call(`/admin/api/${path}`, { body, password })).json();
      setData(latest);
      return latest;
    } catch (problem) {
      setError(problem.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setError("");
    try {
      const file = await (await call("/admin/api/examples.csv", { password })).blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "examples.csv";
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (problem) {
      setError(problem.message);
    }
  }

  function signOut() {
    setData(null);
    setPassword("");
    setShowPassword(false);
    setError("");
    setActiveTab("words");
  }

  const problem = (
    <div role="alert">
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
    </div>
  );

  if (!data) {
    return (
      <div className="auth-wrapper">
        <section className="surface-card auth-card" aria-label="Admin sign in">
          <div className="auth-head">
            <div className="auth-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <h1>Admin sign in</h1>
            <p>
              Enter your admin password to manage bad words and training examples. It stays in
              memory only and clears when you reload this tab.
            </p>
          </div>
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              send("data");
            }}
          >
            <div className="field">
              <label className="field-label" htmlFor="password">Password</label>
              <div className="password-field">
                <input
                  id="password"
                  className="input"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  id="toggle-password"
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <button id="admin-signin" type="submit" className="btn btn-primary" disabled={busy}>
              {busy && <span className="spinner" aria-hidden="true" />}
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          {problem}
        </section>
      </div>
    );
  }

  return (
    <div className="admin-stack">
      <div className="admin-header">
        <div className="admin-header-meta">
          <h1>Admin workspace</h1>
          <div className="storage-status">
            <span
              className={`storage-dot ${data.permanent ? "is-synced" : "is-local"}`}
              aria-hidden="true"
            />
            <span>
              {data.permanent ? "Synced to Hugging Face dataset" : "Local disk only"}
            </span>
          </div>
        </div>
        <div className="admin-actions">
          <button
            id="admin-refresh"
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => send("data")}
          >
            Refresh
          </button>
          <button
            id="admin-signout"
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={signOut}
          >
            Sign out
          </button>
        </div>
      </div>

      {!data.permanent && (
        <div className="banner banner-warning">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
          </svg>
          <span>
            Changes are saved on this machine only and can be lost when it restarts. Set{" "}
            <code className="code-inline">DATA_REPO</code> to keep them.
          </span>
        </div>
      )}

      {problem}

      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        <button
          id="tab-words"
          type="button"
          role="tab"
          aria-selected={activeTab === "words"}
          aria-controls="panel-words"
          className="admin-tab"
          onClick={() => setActiveTab("words")}
        >
          Bad words
          <span className="tab-count">{data.words.length}</span>
        </button>
        <button
          id="tab-examples"
          type="button"
          role="tab"
          aria-selected={activeTab === "examples"}
          aria-controls="panel-examples"
          className="admin-tab"
          onClick={() => setActiveTab("examples")}
        >
          Training examples
          <span className="tab-count">{data.examples.length}</span>
        </button>
        <button
          id="tab-bulk"
          type="button"
          role="tab"
          aria-selected={activeTab === "bulk"}
          aria-controls="panel-bulk"
          className="admin-tab"
          onClick={() => setActiveTab("bulk")}
        >
          Bulk import
        </button>
      </div>

      {activeTab === "words" && (
        <div id="panel-words" role="tabpanel" aria-labelledby="tab-words">
          <Words words={data.words} send={send} busy={busy} />
        </div>
      )}
      {activeTab === "examples" && (
        <div id="panel-examples" role="tabpanel" aria-labelledby="tab-examples">
          <Examples examples={data.examples} send={send} busy={busy} download={download} />
        </div>
      )}
      {activeTab === "bulk" && (
        <div id="panel-bulk" role="tabpanel" aria-labelledby="tab-bulk">
          <Bulk send={send} busy={busy} />
        </div>
      )}
    </div>
  );
}

function LanguageAndLabel({ idPrefix, lang, setLang, label, setLabel }) {
  return (
    <div className="form-grid-2">
      <div className="field">
        <label className="field-label" htmlFor={`${idPrefix}-lang`}>Language</label>
        <select
          id={`${idPrefix}-lang`}
          className="select"
          value={lang}
          onChange={(event) => setLang(event.target.value)}
        >
          {Object.entries(LANGUAGES).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${idPrefix}-label`}>This is</label>
        <select
          id={`${idPrefix}-label`}
          className="select"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        >
          <option value="1">Rude</option>
          <option value="0">Fine</option>
        </select>
      </div>
    </div>
  );
}

function summary({ added, duplicates, blank, invalid }) {
  const parts = [`Added ${added}.`, `Skipped ${duplicates} duplicate, ${blank} blank.`];
  if (invalid.length > 0) {
    const shown = invalid.slice(0, 10).join(", ") + (invalid.length > 10 ? ", …" : "");
    parts.push(`Could not use ${invalid.length} (row ${shown}).`);
  }
  return parts.join(" ");
}

function Bulk({ send, busy }) {
  const [lines, setLines] = useState("");
  const [kind, setKind] = useState("examples");
  const [lang, setLang] = useState("km");
  const [label, setLabel] = useState("1");
  const [done, setDone] = useState("");
  const [dragging, setDragging] = useState(false);

  async function save(path, body) {
    setDone("");
    const latest = await send(path, body);
    if (latest) setDone(summary(latest.result));
    return latest;
  }

  async function handleCsvFile(file) {
    if (!file || busy) return;
    await save("examples/import-csv", { csv: await file.text() });
  }

  return (
    <section className="surface-card" aria-label="Bulk import">
      <div className="section-head">
        <div>
          <h2>Upload CSV file</h2>
          <p>
            Import training examples from a CSV file containing the columns{" "}
            <code className="code-inline">text</code>, <code className="code-inline">lang</code>,
            and <code className="code-inline">label</code>.
          </p>
        </div>
      </div>

      <div
        className={`dropzone${dragging ? " is-dragging" : ""}${busy ? " is-disabled" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={async (event) => {
          event.preventDefault();
          setDragging(false);
          const [file] = event.dataTransfer.files;
          await handleCsvFile(file);
        }}
      >
        <div className="dropzone-icon" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>
        <span className="dropzone-title">
          {busy ? "Importing…" : "Drop a CSV file here, or click to choose"}
        </span>
        <span className="dropzone-sub">Accepted format: .csv (UTF-8)</span>
        <input
          id="csv"
          className="dropzone-input"
          type="file"
          accept=".csv,text/csv"
          aria-label="Upload training examples as a CSV file with the columns text, lang and label"
          disabled={busy}
          onChange={async (event) => {
            const input = event.target;
            const [file] = input.files;
            await handleCsvFile(file);
            input.value = ""; // so the same file can be chosen again after fixing it
          }}
        />
      </div>

      <hr className="section-divider" />

      <div className="section-head">
        <div>
          <h2>Add many at once</h2>
          <p>Paste one entry per line to add multiple training examples or bad words together.</p>
        </div>
      </div>

      <form
        className="form-stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = kind === "words" ? { lines } : { lines, lang, label: Number(label) };
          if (await save(`${kind}/import`, body)) setLines("");
        }}
      >
        <div className="field">
          <label className="field-label" htmlFor="lines">Paste a list, one per line</label>
          <textarea
            id="lines"
            className="textarea"
            rows={6}
            required
            placeholder="One sentence or word per line…"
            value={lines}
            onChange={(event) => setLines(event.target.value)}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="bulk-kind">Save as</label>
          <select
            id="bulk-kind"
            className="select"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="examples">Training examples</option>
            <option value="words">Bad words</option>
          </select>
        </div>

        {kind === "words" ? (
          <p className="field-hint">
            Words in Latin letters, English or Khmer, match as whole words only. Words in Khmer
            script match anywhere.
          </p>
        ) : (
          <LanguageAndLabel
            idPrefix="bulk"
            lang={lang}
            setLang={setLang}
            label={label}
            setLabel={setLabel}
          />
        )}

        <div>
          <button id="bulk-submit" type="submit" className="btn btn-primary" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {busy ? "Adding…" : "Add all"}
          </button>
        </div>
      </form>

      <div className="status-region" role="status" aria-live="polite">
        {done && (
          <div className="banner banner-success">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <span>{done}</span>
          </div>
        )}
      </div>
    </section>
  );
}

function Words({ words, send, busy }) {
  const [word, setWord] = useState("");
  const [query, setQuery] = useState("");

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return words;
    return words.filter((item) => item.toLowerCase().includes(q));
  }, [words, query]);

  return (
    <section className="surface-card" aria-label="Bad words">
      <div className="section-head">
        <div>
          <h2>Bad words ({words.length})</h2>
          <p>
            Any message containing one of these is flagged right away, with no training. A Khmer
            word also matches inside longer words, so avoid ones that are often harmless, like ឆ្កែ
            (dog).
          </p>
        </div>
      </div>

      <form
        className="inline-add-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await send("words", { word })) setWord("");
        }}
      >
        <div className="field">
          <label className="field-label" htmlFor="word">New word or phrase</label>
          <input
            id="word"
            className="input"
            maxLength={100}
            required
            placeholder="Enter a word or phrase to block…"
            value={word}
            onChange={(event) => setWord(event.target.value)}
          />
        </div>
        <button id="word-add" type="submit" className="btn btn-primary" disabled={busy}>
          Add word
        </button>
      </form>

      {words.length > 0 && (
        <>
          <div className="field" style={{ marginTop: "1.35rem" }}>
            <label className="sr-only" htmlFor="words-search">Search bad words</label>
            <input
              id="words-search"
              className="input"
              type="search"
              placeholder="Filter bad words…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="filter-meta">
            <span>
              Showing {filteredWords.length} of {words.length}
            </span>
          </div>
        </>
      )}

      {words.length === 0 ? (
        <p className="empty-state">No bad words added yet. Add a word or phrase above to block it immediately.</p>
      ) : filteredWords.length === 0 ? (
        <p className="empty-state">No words match “{query}”.</p>
      ) : (
        <ul className="item-list">
          {filteredWords.map((item) => (
            <li key={item} className="item-row">
              <div className="item-body">
                <span className="item-text">{item}</span>
              </div>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                disabled={busy}
                aria-label={`Remove ${item}`}
                onClick={() => send("words/remove", { value: item })}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Examples({ examples, send, busy, download }) {
  const [text, setText] = useState("");
  const [lang, setLang] = useState("km");
  const [label, setLabel] = useState("1");
  const [query, setQuery] = useState("");
  const [filterLang, setFilterLang] = useState("all");
  const [filterLabel, setFilterLabel] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const counts = useMemo(() => {
    let rude = 0;
    let fine = 0;
    for (const item of examples) {
      if (item.label) rude += 1;
      else fine += 1;
    }
    return { rude, fine };
  }, [examples]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return examples.filter((item) => {
      if (filterLang !== "all" && item.lang !== filterLang) return false;
      if (filterLabel !== "all" && String(item.label) !== filterLabel) return false;
      if (q && !item.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [examples, query, filterLang, filterLabel]);

  const shown = filtered.slice(0, visibleCount);
  const remaining = filtered.length - shown.length;

  function updateQuery(value) {
    setQuery(value);
    setVisibleCount(PAGE_SIZE);
  }

  function updateFilterLang(value) {
    setFilterLang(value);
    setVisibleCount(PAGE_SIZE);
  }

  function updateFilterLabel(value) {
    setFilterLabel(value);
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <section className="surface-card" aria-label="Training examples">
      <div className="section-head">
        <div>
          <h2>Training examples ({examples.length})</h2>
          <p>
            These teach the model the next time you fine-tune it. They change nothing until then.
            Add both rude and fine ones.
          </p>
        </div>
        {examples.length > 0 && (
          <button
            id="download-examples-csv"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={download}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download examples.csv
          </button>
        )}
      </div>

      <form
        className="form-stack"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await send("examples", { text, lang, label: Number(label) })) setText("");
        }}
      >
        <div className="field">
          <label className="field-label" htmlFor="example">Sentence</label>
          <textarea
            id="example"
            className="textarea"
            rows={2}
            maxLength={2000}
            required
            placeholder="Add a polite or rude wish sentence…"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <LanguageAndLabel
          idPrefix="example"
          lang={lang}
          setLang={setLang}
          label={label}
          setLabel={setLabel}
        />
        <div>
          <button id="example-add" type="submit" className="btn btn-primary" disabled={busy}>
            Add example
          </button>
        </div>
      </form>

      {examples.length > 0 && (
        <>
          <div className="filter-bar">
            <div className="field">
              <label className="sr-only" htmlFor="examples-search">Search training examples</label>
              <input
                id="examples-search"
                className="input"
                type="search"
                placeholder="Search examples…"
                value={query}
                onChange={(event) => updateQuery(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="sr-only" htmlFor="examples-filter-lang">Filter by language</label>
              <select
                id="examples-filter-lang"
                className="select"
                value={filterLang}
                onChange={(event) => updateFilterLang(event.target.value)}
              >
                <option value="all">All languages</option>
                {Object.entries(LANGUAGES).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="sr-only" htmlFor="examples-filter-label">Filter by label</label>
              <select
                id="examples-filter-label"
                className="select"
                value={filterLabel}
                onChange={(event) => updateFilterLabel(event.target.value)}
              >
                <option value="all">All labels</option>
                <option value="1">Rude</option>
                <option value="0">Fine</option>
              </select>
            </div>
          </div>

          <div className="filter-meta">
            <span>
              Showing {shown.length} of {filtered.length} matching
            </span>
            <span>
              Total: {examples.length} ({counts.rude} rude · {counts.fine} fine)
            </span>
          </div>
        </>
      )}

      {examples.length === 0 ? (
        <p className="empty-state">
          No training examples yet. Add examples above or import a CSV in the Bulk import tab.
        </p>
      ) : filtered.length === 0 ? (
        <p className="empty-state">No training examples match the current filters.</p>
      ) : (
        <>
          <ul className="item-list">
            {shown.map((item) => (
              <li key={item.text} className="item-row">
                <div className="item-body">
                  <span className="item-text">{item.text}</span>
                  <div className="item-tags">
                    <span className={`tag ${item.label ? "tag-rude" : "tag-fine"}`}>
                      {item.label ? "Rude" : "Fine"}
                    </span>
                    <span className="tag">{LANGUAGES[item.lang] ?? item.lang}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  disabled={busy}
                  aria-label={`Remove ${item.text}`}
                  onClick={() => send("examples/remove", { value: item.text })}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>

          {remaining > 0 && (
            <div className="list-footer">
              <button
                id="examples-show-more"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              >
                Show {Math.min(PAGE_SIZE, remaining)} more ({remaining} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
