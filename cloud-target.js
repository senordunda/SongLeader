// Draft release gate. There is intentionally no production fallback. An
// approved cutover must explicitly change this after the rules rehearsal.
export async function stagingConfig(location, request) {
  if (!["localhost", "127.0.0.1"].includes(location.hostname)) return null;
  // The test server supplies only a web registration from a staging project.
  // Do not select a backend via URL parameters or persisted user preferences.
  const response = await request("/firebase/staging.local.json", {
    cache: "no-store", redirect: "error", credentials: "omit", mode: "same-origin",
  });
  if (!response.ok) return null;
  const { projectId, authDomain, apiKey, appId } = await response.json();
  if (typeof projectId !== "string" || !/^song-leader-staging(?:-[a-z0-9]+)?$/.test(projectId) ||
      authDomain !== projectId + ".firebaseapp.com" ||
      typeof appId !== "string" || !/^1:\d+:web:[a-f0-9]+$/.test(appId) ||
      typeof apiKey !== "string" || !/^AIza[\w-]{35}$/.test(apiKey)) return null;
  // Auth selects the project using the API key. Refuse a mixed copy of
  // the production web registration even when the project name was edited.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(apiKey));
  const fingerprint = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
  if (appId.startsWith("1:469604828616:") ||
      fingerprint === "336706b5796bb0facb063346eeda32417ddb961e56cec735c8bf6ea2207f3423") return null;
  return { projectId, authDomain, apiKey, appId };
}
