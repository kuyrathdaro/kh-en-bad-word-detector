import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import AdminPage from "./AdminPage.jsx";
import CheckPage from "./CheckPage.jsx";
import BrandLogo from "./components/BrandLogo.jsx";
import { checkHealth } from "./api.js";
import { createTranslator } from "./i18n.js";
import "./style.css";

function readInitialLang() {
  try {
    const saved = localStorage.getItem("wm-lang");
    if (saved === "en" || saved === "km") return saved;
  } catch {
    // ignore storage errors
  }
  return "en";
}

function readInitialTheme() {
  try {
    const saved = localStorage.getItem("wm-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

function isAdminRoute() {
  return window.location.hash === "#admin" || /^\/admin\/?$/.test(window.location.pathname);
}

function App() {
  const [admin, setAdmin] = useState(isAdminRoute);
  const [lang, setLang] = useState(readInitialLang);
  const [theme, setTheme] = useState(readInitialTheme);
  const [apiStatus, setApiStatus] = useState("checking");
  const [modelVersion, setModelVersion] = useState(null);

  const t = useMemo(() => createTranslator(lang), [lang]);

  useEffect(() => {
    const update = () => setAdmin(isAdminRoute());
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("popstate", update);
    };
  }, []);

  function goToChecker(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    if (window.location.pathname !== "/" || window.location.hash) {
      window.history.pushState({}, "", "/");
    }
    setAdmin(false);
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("wm-lang", lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("wm-theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal).then(({ ok, modelVersion: version }) => {
      if (!controller.signal.aborted) {
        setApiStatus(ok ? "online" : "offline");
        if (version) setModelVersion(version);
      }
    });
    return () => controller.abort();
  }, []);

  const statusLabel =
    apiStatus === "online"
      ? t("apiOnline")
      : apiStatus === "offline"
        ? t("apiOffline")
        : t("apiChecking");

  return (
    <>
      <header className="site-header">
        <div className={`site-header-inner${admin ? " is-admin" : ""}`}>
          <a href="/" className="brand" id="brand-link" onClick={goToChecker}>
            <span className="brand-mark" aria-hidden="true">
              <BrandLogo size={32} />
            </span>
            <span className="brand-text">{t("brand")}</span>
          </a>

          <div className="header-controls">
            <span
              className={`api-status is-${apiStatus}`}
              title={statusLabel}
              aria-label={statusLabel}
            >
              <span className="api-status-dot" aria-hidden="true" />
              <span className="api-status-text">{statusLabel}</span>
            </span>

            <div className="lang-switch" role="group" aria-label="Language">
              <button
                id="lang-en"
                type="button"
                className={`lang-btn${lang === "en" ? " is-active" : ""}`}
                aria-pressed={lang === "en"}
                onClick={() => setLang("en")}
              >
                EN
              </button>
              <button
                id="lang-km"
                type="button"
                className={`lang-btn${lang === "km" ? " is-active" : ""}`}
                aria-pressed={lang === "km"}
                onClick={() => setLang("km")}
              >
                ខ្មែរ
              </button>
            </div>

            <button
              id="theme-toggle"
              type="button"
              className="icon-btn"
              aria-label={theme === "dark" ? t("switchToLight") : t("switchToDark")}
              title={theme === "dark" ? t("switchToLight") : t("switchToDark")}
              onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? (
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2" />
                  <path d="M12 20v2" />
                  <path d="m4.93 4.93 1.41 1.41" />
                  <path d="m17.66 17.66 1.41 1.41" />
                  <path d="M2 12h2" />
                  <path d="M20 12h2" />
                  <path d="m6.34 17.66-1.41 1.41" />
                  <path d="m19.07 4.93-1.41 1.41" />
                </svg>
              ) : (
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              )}
            </button>

            {admin && (
              <a id="nav-check" href="/" className="btn btn-secondary btn-sm" onClick={goToChecker}>
                <span aria-hidden="true">←</span> {t("backToChecker")}
              </a>
            )}
          </div>
        </div>
      </header>

      <main className={`page-shell ${admin ? "is-admin" : "is-checker"}`}>
        {admin ? (
          <AdminPage lang={lang} t={t} />
        ) : (
          <CheckPage
            lang={lang}
            t={t}
            apiStatus={apiStatus}
            modelVersion={modelVersion}
            onModelVersion={setModelVersion}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className={`site-footer-inner${admin ? " is-admin" : ""}`}>
          <span className="footer-credit">
            © {new Date().getFullYear()} {t("brand")} · Rathdaro Kuy
          </span>
          <nav className="footer-links" aria-label="Project links">
            <a
              href="https://github.com/kuyrathdaro/kh-en-wish-moderator"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <span aria-hidden="true" className="footer-sep">·</span>
            <a
              href="https://huggingface.co/spaces/kuyrathdaro/kh-en-wish-moderator"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("footerSpace")}
            </a>
          </nav>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
