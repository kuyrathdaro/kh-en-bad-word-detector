const form = document.getElementById("form");
const result = document.getElementById("result");
const button = form.querySelector("button");

function show(message, kind) {
  result.textContent = message;
  result.className = kind;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  show("Checking…", "");
  try {
    const response = await fetch("v1/check", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": document.getElementById("key").value,
      },
      body: JSON.stringify({ text: document.getElementById("text").value }),
    });
    if (response.status === 401) return show("Wrong or missing API key.", "error");
    if (response.status === 422) return show("Type a message first.", "error");
    if (!response.ok) return show("The detector is unavailable. Try again.", "error");
    const { score, flagged } = await response.json();
    const percent = Math.round(score * 100);
    show(`${flagged ? "Rude" : "OK"}: score ${percent}%`, flagged ? "rude" : "ok");
  } catch {
    show("Could not reach the server.", "error");
  } finally {
    button.disabled = false;
  }
});
