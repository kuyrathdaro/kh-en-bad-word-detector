// Where the API is. Empty when the API itself serves this page.
export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

// Returns the response, or throws an Error whose message can be shown to the user.
export async function call(path, { body, password, signal } = {}) {
  let response;
  try {
    response = await fetch(API_URL + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        // Encoded because headers cannot carry Khmer or other non-Latin text as is.
        ...(password && { "X-Admin-Password": encodeURIComponent(password) }),
      },
      body: body && JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error("Could not reach the wish moderator API. It may be waking up — try again in a minute.");
  }
  if (response.ok) return response;
  if (response.status === 422) throw new Error("That text is empty or too long.");
  const { detail } = await response.json().catch(() => ({}));
  throw new Error(typeof detail === "string" ? `${detail}.` : "Something went wrong. Try again.");
}

export async function checkHealth(signal) {
  try {
    const response = await fetch(API_URL + "/health", { method: "GET", signal });
    if (!response.ok) return { ok: false, modelVersion: null };
    const data = await response.json().catch(() => ({}));
    return { ok: true, modelVersion: data.model_version ?? null };
  } catch {
    return { ok: false, modelVersion: null };
  }
}
