import { useState } from "react";
import { call } from "./api.js";

export default function AdminPage() {
  // Kept in memory only: reloading the page signs you out.
  const [password, setPassword] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Runs one request and shows its result; returns whether it worked.
  async function send(path, body) {
    setBusy(true);
    setError("");
    try {
      setData(await (await call(`/admin/api/${path}`, { body, password })).json());
      return true;
    } catch (problem) {
      setError(problem.message);
      return false;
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
      <Words words={data.words} send={send} busy={busy} />
      <Examples examples={data.examples} send={send} busy={busy} download={download} />
    </>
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
          <label>
            Language
            <select value={lang} onChange={(event) => setLang(event.target.value)}>
              <option value="km">Khmer</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            This is
            <select value={label} onChange={(event) => setLabel(event.target.value)}>
              <option value="1">Rude</option>
              <option value="0">Fine</option>
            </select>
          </label>
        </div>
        <button disabled={busy}>Add example</button>
      </form>
      {examples.length > 0 && <button onClick={download}>Download examples.csv</button>}
      <ul>
        {examples.map((item) => (
          <li key={item.text}>
            <span>
              {item.text} <small>{item.label ? "Rude" : "Fine"}</small>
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
