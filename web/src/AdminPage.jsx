import { useState } from "react";
import { call } from "./api.js";

const LANGUAGES = { km: "Khmer", "km-latn": "Khmer in Latin letters", en: "English" };

export default function AdminPage() {
  // Kept in memory only: reloading the page signs you out.
  const [password, setPassword] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  const problem = <div role="alert">{error && <p className="error">{error}</p>}</div>;

  if (!data) {
    return (
      <>
        <h1>Admin</h1>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send("data");
          }}
        >
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button disabled={busy}>Sign in</button>
        </form>
        {problem}
      </>
    );
  }

  return (
    <>
      <h1>Admin</h1>
      {!data.permanent && (
        <p className="notice">
          Changes are saved on this machine only and can be lost when it restarts. Set DATA_REPO to
          keep them.
        </p>
      )}
      {problem}
      <Bulk send={send} busy={busy} />
      <Words words={data.words} send={send} busy={busy} />
      <Examples examples={data.examples} send={send} busy={busy} download={download} />
    </>
  );
}

function LanguageAndLabel({ lang, setLang, label, setLabel }) {
  return (
    <>
      <label>
        Language
        <select value={lang} onChange={(event) => setLang(event.target.value)}>
          {Object.entries(LANGUAGES).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        This is
        <select value={label} onChange={(event) => setLabel(event.target.value)}>
          <option value="1">Rude</option>
          <option value="0">Fine</option>
        </select>
      </label>
    </>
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

  async function save(path, body) {
    setDone("");
    const latest = await send(path, body);
    if (latest) setDone(summary(latest.result));
    return latest;
  }

  return (
    <section>
      <h2>Add many at once</h2>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const body = kind === "words" ? { lines } : { lines, lang, label: Number(label) };
          if (await save(`${kind}/import`, body)) setLines("");
        }}
      >
        <label htmlFor="lines">Paste a list, one per line</label>
        <textarea
          id="lines"
          rows={6}
          required
          value={lines}
          onChange={(event) => setLines(event.target.value)}
        />
        <label>
          Save as
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="examples">Training examples</option>
            <option value="words">Bad words</option>
          </select>
        </label>
        {kind === "words" ? (
          <small>
            Words in Latin letters, English or Khmer, match as whole words only. Words in Khmer
            script match anywhere.
          </small>
        ) : (
          <div className="row">
            <LanguageAndLabel lang={lang} setLang={setLang} label={label} setLabel={setLabel} />
          </div>
        )}
        <button disabled={busy}>Add all</button>
      </form>
      <form className="file">
        <label htmlFor="csv">
          Or upload training examples as a CSV file with the columns text, lang and label
        </label>
        <input
          id="csv"
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={async (event) => {
            const input = event.target;
            const [file] = input.files;
            if (file) await save("examples/import-csv", { csv: await file.text() });
            input.value = ""; // so the same file can be chosen again after fixing it
          }}
        />
      </form>
      <p role="status">{done}</p>
    </section>
  );
}

function Words({ words, send, busy }) {
  const [word, setWord] = useState("");
  return (
    <section>
      <h2>Bad words ({words.length})</h2>
      <p>
        Any message containing one of these is flagged right away, with no training. A Khmer word
        also matches inside longer words, so avoid ones that are often harmless, like ឆ្កែ (dog).
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await send("words", { word })) setWord("");
        }}
      >
        <label htmlFor="word">New word or phrase</label>
        <input
          id="word"
          maxLength={100}
          required
          value={word}
          onChange={(event) => setWord(event.target.value)}
        />
        <button disabled={busy}>Add word</button>
      </form>
      <ul>
        {words.map((item) => (
          <li key={item}>
            <span>{item}</span>
            <button
              disabled={busy}
              aria-label={`Remove ${item}`}
              onClick={() => send("words/remove", { value: item })}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Examples({ examples, send, busy, download }) {
  const [text, setText] = useState("");
  const [lang, setLang] = useState("km");
  const [label, setLabel] = useState("1");
  return (
    <section>
      <h2>Training examples ({examples.length})</h2>
      <p>
        These teach the model the next time you fine-tune it. They change nothing until then. Add
        both rude and fine ones.
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await send("examples", { text, lang, label: Number(label) })) setText("");
        }}
      >
        <label htmlFor="example">Sentence</label>
        <textarea
          id="example"
          rows={2}
          maxLength={2000}
          required
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="row">
          <LanguageAndLabel lang={lang} setLang={setLang} label={label} setLabel={setLabel} />
        </div>
        <button disabled={busy}>Add example</button>
      </form>
      {examples.length > 0 && <button onClick={download}>Download examples.csv</button>}
      <ul>
        {examples.map((item) => (
          <li key={item.text}>
            <span>
              {item.text}{" "}
              <small>
                {item.label ? "Rude" : "Fine"}, {LANGUAGES[item.lang]}
              </small>
            </span>
            <button
              disabled={busy}
              aria-label={`Remove ${item.text}`}
              onClick={() => send("examples/remove", { value: item.text })}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
