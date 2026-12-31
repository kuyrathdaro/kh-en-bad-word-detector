// Returns the response, or throws an Error whose message can be shown to the user.
export async function call(path, { body, password } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        // Encoded because headers cannot carry Khmer or other non-Latin text as is.
        ...(password && { Authorization: `Bearer ${encodeURIComponent(password)}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the server.");
  }
  if (response.ok) return response;
  if (response.status === 422) throw new Error("That text is empty or too long.");
  const { detail } = await response.json().catch(() => ({}));
  throw new Error(typeof detail === "string" ? `${detail}.` : "Something went wrong. Try again.");
}
