// DRAFT ONLY. Never fall back to the production project or accept a project
// supplied by a link. Remove this preview adapter at the reviewed cutover.
const preview = "https://deploy-preview-46--songleader-z8gz.netlify.app";
const registration = {
  projectId: "song-leader-staging",
  authDomain: "song-leader-staging.firebaseapp.com",
  appId: "1:1043099655177:web:d0a202d30aae3b10f0acd8",
};
const expected = "50bc6cb32231ce7bb7c4e47a9942cbe34149d8d397eddf635b7499431a7ad890";
const setting = "songleader.preview46.web-id";

async function matches(value) {
  if (typeof value !== "string" || !/^AIza[\w-]{35}$/.test(value)) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("") === expected;
}

// Keep the public Firebase client identifier out of the public Git history.
// The review link unwraps a single pinned registration on this HTTPS origin.
// This is a delivery convenience. Firebase Auth and Firestore rules control access.
async function phoneConfig() {
  const code = sessionStorage.getItem("songleader.preview46.setup");
  sessionStorage.removeItem("songleader.preview46.setup");
  if (code && /^[0-9a-f]{32}$/.test(code)) {
    const bytes = Uint8Array.from(atob("JJso1dTBw5YfjnL/DnoVd1LDSkOjyKOGBNf4sO1Bc4l8HBpz+UC2LDSRaa4RRbHo2DLnqFYw5Etljnpi955p0TWGjA=="), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw",
      Uint8Array.from(code.match(/../g), hex => parseInt(hex, 16)), "AES-GCM", false, ["decrypt"]);
    const raw = await crypto.subtle.decrypt({
      name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(preview),
    }, key, bytes.slice(12));
    const apiKey = new TextDecoder().decode(raw);
    if (await matches(apiKey)) localStorage.setItem(setting, apiKey);
  }
  const apiKey = localStorage.getItem(setting);
  return await matches(apiKey) ? { ...registration, apiKey } : null;
}

export async function stagingConfig(location, request) {
  if (location.origin === preview) return phoneConfig().catch(() => null);
  if (!["localhost", "127.0.0.1"].includes(location.hostname)) return null;
  const response = await request("/firebase/staging.local.json", {
    cache: "no-store", redirect: "error", credentials: "omit", mode: "same-origin",
  });
  if (!response.ok) return null;
  const fields = await response.json();
  if (!fields || Object.entries(registration).some(([k, v]) => fields[k] !== v)) return null;
  return await matches(fields.apiKey) ? { ...registration, apiKey: fields.apiKey } : null;
}
