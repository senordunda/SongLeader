"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const stage = {
  projectId: "song-leader-staging", authDomain: "song-leader-staging.firebaseapp.com",
  apiKey: "AIza" + "x".repeat(35), appId: "1:1043099655177:web:d0a202d30aae3b10f0acd8"
};

test("no project is selected on a live domain or deploy preview", async () => {
  const { stagingConfig } = await import("../cloud-target.js");
  for (const hostname of ["songleaderapp.com", "example.netlify.app", "localhost.example.org"]) {
    const value = await stagingConfig({ hostname }, () => assert.fail("unexpected request"));
    assert.equal(value, null);
  }
});

test("a local build accepts only a matching staging web registration", async () => {
  const { stagingConfig } = await import("../cloud-target.js");
  for (const hostname of ["127.0.0.1", "localhost"]) {
    const load = patch => stagingConfig({hostname}, async (path, options) => {
      assert.equal(path, "/firebase/staging.local.json");
      assert.equal(options.redirect, "error");
      assert.equal(options.cache, "no-store");
      return { ok: true, json: async () => ({ ...stage, ...patch }) };
    });
    assert.deepEqual(await load({unrelated: 1}), stage);
    for (const patch of [
      {projectId:"song-leader-app",authDomain:"song-leader-app.firebaseapp.com"},
      {authDomain:"song-leader-app.firebaseapp.com"}, {appId:null}, {apiKey:""}, {apiKey:"invalid"},
      {appId:"1:1043099655177:web:abc123"},
      {projectId:"song-leader-staging-2",authDomain:"song-leader-staging-2.firebaseapp.com"},
      {projectId:"unrelated",authDomain:"unrelated.firebaseapp.com"}
    ]) assert.equal(await load(patch), null);
    assert.equal(await stagingConfig({hostname}, async () => ({ok:false})), null);
  }
});
