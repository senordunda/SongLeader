"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const stage = {
  projectId: "song-leader-staging", authDomain: "song-leader-staging.firebaseapp.com",
  apiKey: "AIza" + "x".repeat(35), appId: "1:1043099655177:web:d0a202d30aae3b10f0acd8"
};
const phone = "https://deploy-preview-46--songleader-z8gz.netlify.app";

test("no production, lookalike, unencrypted or unrelated preview origin can start sync", async () => {
  const { stagingConfig } = await import("../cloud-target.js");
  for (const origin of ["https://songleaderapp.com", "https://www.songleaderapp.com",
      "https://localhost.example.org", "https://example.netlify.app", phone + ".example.org",
      phone.replace("-46--", "-45--"), phone.replace("https:", "http:"), phone + ":8443"]) {
    const value = await stagingConfig(new URL(origin), () => assert.fail("unexpected request"));
    assert.equal(value, null);
  }
});

test("an unprovisioned phone cannot select another project", async () => {
  const { stagingConfig } = await import("../cloud-target.js");
  assert.equal(await stagingConfig(new URL(phone), () => assert.fail("unexpected request")), null);
  assert.equal(await stagingConfig(new URL("https://localhost"), async () => ({
    ok: true, json: async () => stage
  })), null, "a plausible key from another project must be rejected");
});

test("a loopback build accepts only its pinned registration", async () => {
  // Replace only the expected digest in memory to avoid a real project key in tests.
  const source = fs.readFileSync(path.resolve(__dirname, "../cloud-target.js"), "utf8");
  const digest = require("node:crypto").createHash("sha256").update(stage.apiKey).digest("hex");
  const fixture = source.replace(/const expected = "[a-f0-9]{64}";/, 'const expected = "' + digest + '";');
  const { stagingConfig } = await import("data:text/javascript;base64," + Buffer.from(fixture).toString("base64"));
  for (const hostname of ["127.0.0.1", "localhost"]) {
    const load = patch => stagingConfig({hostname}, async (path, options) => {
      assert.equal(path, "/firebase/staging.local.json");
      assert.equal(options.redirect, "error");
      assert.equal(options.cache, "no-store");
      assert.equal(options.credentials, "omit");
      return { ok: true, json: async () => ({ ...stage, ...patch }) };
    });
    assert.deepEqual(await load({unrelated: 1}), stage);
    for (const patch of [
      {projectId:"song-leader-app",authDomain:"song-leader-app.firebaseapp.com"},
      {authDomain:"song-leader-app.firebaseapp.com"}, {appId:null}, {apiKey:""}, {apiKey:"invalid"},
      {appId:"1:1043099655177:web:abc123"}, {apiKey:"AIza" + "z".repeat(35)},
      {projectId:"song-leader-staging-2",authDomain:"song-leader-staging-2.firebaseapp.com"},
      {projectId:"unrelated",authDomain:"unrelated.firebaseapp.com"}
    ]) assert.equal(await load(patch), null);
    assert.equal(await stagingConfig({hostname}, async () => ({ok:false})), null);
  }
});
