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
      <nav>
        <a href="#" aria-current={admin ? undefined : "page"}>Check</a>
        <a href="#admin" aria-current={admin ? "page" : undefined}>Admin</a>
      </nav>
      <main>{admin ? <AdminPage /> : <CheckPage />}</main>
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
