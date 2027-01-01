import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import AdminPage from "./AdminPage.jsx";
import CheckPage from "./CheckPage.jsx";
import "./style.css";

function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const admin = hash === "#admin";

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <a href="#" className="brand" id="brand-link">
            <span className="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 5 6v6c0 4.8 3 8.8 7 10 4-1.2 7-5.2 7-10V6l-7-3Z" />
                <path d="m9 12.2 2.1 2.1 4-4.2" />
              </svg>
            </span>
            <span>Wish Moderator</span>
          </a>
          {admin ? (
            <a id="nav-check" href="#" className="btn btn-secondary btn-sm">← Back to checker</a>
          ) : (
            <span className="brand-lang">KH · EN</span>
          )}
        </div>
      </header>
      <main className="page-shell">{admin ? <AdminPage /> : <CheckPage />}</main>
      <footer className="site-footer">
        <span>Moderates Khmer, English, and Romanized Khmer wishes</span>
        <span>Messages are not stored or logged</span>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
