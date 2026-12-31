"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// Load the same two classic scripts as index.html. No Firebase SDK or DOM.
globalThis.window = globalThis;
require("../library-merge.js");
require("../cloud-plan.js");
const { defaults, decide } = window.SongLeaderPlan;
const app = "pftl-song-leader";
const first = "a".repeat(32);
const second = "b".repeat(32);
const third = "c".repeat(32);
const stamp = { seconds: 1800000000, nanoseconds: 0 };
const data = (patch = {}) => ({ ...structuredClone(defaults), ...patch });
const library = data({ favorites: ["12"] });
const legacy = (partial, updatedAt = "2026-12-27T00:00:00.000Z") => ({
  app, version: 2, updatedAt, data: partial,
});
const active = (body = library, revision = 7, epoch = first) => ({
  app, version: 3, status: "active", revision, epoch, updatedAt: stamp, data: body,
});
const deleted = (revision = 8, epoch = second) => ({
  app, version: 3, status: "deleted", revision, epoch, updatedAt: stamp,
});
const checkpoint = (base = library, revision = 7, epoch = first) => ({ base, revision, epoch });

function plan(options = {}) {
  return decide({
    raw: null, checkpoint: null, local: data(), action: "sync", freshEpoch: second,
    ...options,
  });
}

function review(options, reason) {
  const result = plan(options);
  assert.deepEqual(Object.keys(result), ["review"], "review cannot commit either copy");
  assert.equal(result.review.reason, reason);
  return result.review.remote;
}

function checkActive(options, expectedData, revision, epoch) {
  const result = plan(options);
  assert.deepEqual(result, {
    data: expectedData,
    write: { app, version: 3, status: "active", data: expectedData, revision, epoch },
  });
  // The adapter adds the server timestamp after the transaction decision.
  return { ...result.write, updatedAt: stamp };
}

test("empty account stays empty, explicit settings and device-only edits count", () => {
  assert.deepEqual(plan(), { empty: true });
  for (const local of [library, data({ darkMode: true }), data({ manualKeys: { "12": "C Major" } }),
    data({ startNotes: { "12": "3" } }), data({ transpositions: { "12": 1 } })]) {
    checkActive({ local }, local, 1, second);
  }
});

test("missing cloud copy with a prior checkpoint requires deliberate re-enrollment", () => {
  const options = { local: library, checkpoint: checkpoint() };
  const expected = review(options, "missing");
  assert.deepEqual(expected, { status: "absent", revision: 0, epoch: null });
  review({ ...options, action: "resume" }, "changed");
  checkActive({ ...options, action: "resume", expected }, library, 1, second);
  review({ ...options, action: "resume", expected, raw: active() }, "changed");
});

test("legacy v2 fills absent settings and migrates once, never mixing in unrelated local edits", () => {
  for (const partial of [{}, { favorites: ["12"] }, { favorites: [12], bibleVersion: "NASV" }]) {
    const normalized = window.SongLeaderMerge.normalize(partial, defaults);
    const migrated = checkActive({ raw: legacy(partial) }, normalized, 1, second);
    assert.deepEqual(plan({ raw: migrated, local: normalized, checkpoint: checkpoint(normalized, 1, second) }),
      { data: normalized, revision: 1, epoch: second });
  }
  review({ raw: legacy(library), local: data({ favorites: ["45"] }) }, "first");
  review({ raw: legacy(library), local: library, checkpoint: checkpoint() }, "generation");
});

test("language migrates across v2 and v3 and syncs independently without a redundant write", () => {
  const spanish = data({ uiLanguage: "es" });
  checkActive({ local: spanish }, spanish, 1, second);
  checkActive({ raw: legacy({}) }, data({ uiLanguage: "en" }), 1, second);
  checkActive({ raw: legacy({ uiLanguage: "es" }) }, spanish, 1, second);

  const old = data();
  delete old.uiLanguage;
  const raw = active(old);
  const prior = checkpoint(old);
  assert.deepEqual(plan({ raw, local: old, checkpoint: prior }),
    { data: data({ uiLanguage: "en" }), revision: 7, epoch: first });
  // Mismatching an explicit setting under the same revision still pauses sync.
  review({ raw: active(spanish), checkpoint: prior }, "generation");

  const phone = checkActive({ raw, local: spanish, checkpoint: prior }, spanish, 8, first);
  const tablet = checkActive({ raw: phone, local: { ...old, favorites: ["23"] }, checkpoint: prior },
    { ...spanish, favorites: ["23"] }, 9, first);
  const received = plan({ raw: tablet, local: spanish, checkpoint: checkpoint(spanish, 8) });
  assert.equal(received.write, undefined);
  assert.deepEqual(received.data, tablet.data);
  checkActive({ raw: tablet, local: data({ favorites: ["23"] }), checkpoint: checkpoint(tablet.data, 9) },
    data({ favorites: ["23"] }), 10, first);
});

test("legacy import requires a current choice if the library on this device differs", () => {
  const options = { raw: legacy({ favorites: ["12"] }), local: data({ darkMode: true }) };
  const expected = review(options, "first");
  checkActive({ ...options, expected, action: "cloud" }, library, 1, second);
  checkActive({ ...options, expected, action: "local" }, options.local, 1, second);
  for (const action of ["cloud", "local"]) {
    review({ ...options, expected, action, raw: legacy({ favorites: ["45"] }) }, "changed");
  }
});

test("first use and clean sync adopt the cloud without incrementing its revision", () => {
  const raw = active();
  const next = { data: library, revision: 7, epoch: first };
  assert.deepEqual(plan({ raw }), next);
  assert.deepEqual(plan({ raw, local: library }), next);
  assert.deepEqual(plan({ raw, local: library, checkpoint: checkpoint() }), next);
  assert.deepEqual(plan({ raw, local: data(), checkpoint: checkpoint(data(), 6) }), next);
});

test("a stale device changing a setting cannot drop another device's favorite", () => {
  const local = data({ ...library, darkMode: true });
  const remote = data({ favorites: ["12", "45"] });
  const raw = active(remote, 8);
  const options = { raw, local, checkpoint: checkpoint() };
  const before = structuredClone(options);
  const expected = { ...remote, darkMode: true };
  checkActive(options, expected, 9, first);
  checkActive(options, expected, 9, first);
  assert.deepEqual(options, before, "a transaction retry must not mutate its input");
});

test("concurrent edits are reconciled against the new transaction read, ignoring device clocks", () => {
  const local = data({ favorites: ["12", "45"] });
  const old = active();
  const options = { local, checkpoint: checkpoint() };
  checkActive({ ...options, raw: old }, local, 8, first);
  const newer = active(data({ favorites: ["12", "108"] }), 8);
  for (const seconds of [0, 3000000000]) {
    const raw = { ...newer, updatedAt: { seconds, nanoseconds: 0 } };
    const merged = checkActive({ ...options, raw }, data({ favorites: ["12", "108", "45"] }), 9, first);
    // An identical retry after an acknowledged commit generates no further write.
    assert.equal(plan({ ...options, raw: merged }).write, undefined);
  }
  for (const date of ["1999-01-01", "2099-01-01"]) {
    review({ raw: legacy(library, date + "T00:00:00.000Z"), local }, "first");
  }
});

test("same-note conflict requires a choice and both choices are bound to the reviewed copy", () => {
  const base = data({ notes: { "12": "base" } });
  const local = data({ notes: { "12": "local" } });
  const remote = data({ notes: { "12": "cloud" } });
  const raw = active(remote, 8);
  const options = { checkpoint: checkpoint(base), raw, local };
  const expected = review(options, "conflict");
  assert.deepEqual(expected, { revision: 8, epoch: first, status: "active", data: remote });
  for (const action of ["local", "cloud"]) {
    review({ ...options, action }, "conflict");
    for (const changed of [active(remote, 9), active(library, 8), active(remote, 8, third), null, deleted()]) {
      review({ ...options, action, expected, raw: changed }, "changed");
    }
  }
  assert.deepEqual(plan({ ...options, action: "cloud", expected }), { data: remote, revision: 8, epoch: first });
  checkActive({ ...options, action: "local", expected }, local, 9, first);
});

test("lower revision, reused revision with altered data and epoch mismatch require review", () => {
  const options = { checkpoint: checkpoint(), local: data({ ...library, darkMode: true }) };
  for (const raw of [active(library, 6), active(data(), 7), active(library, 10, third)]) {
    review({ ...options, raw }, "generation");
  }
});

test("a fresh review cannot authorize a stale device to replace another generation", () => {
  const options = { checkpoint: checkpoint(), local: data({ darkMode: true }) };
  for (const raw of [active(library, 6), active(data(), 7), active(library, 10, third)]) {
    const expected = review({ ...options, raw }, "generation");
    review({ ...options, raw, expected, action: "local" }, "generation");
    assert.deepEqual(plan({ ...options, raw, expected, action: "cloud" }),
      { data: raw.data, revision: raw.revision, epoch: raw.epoch });
  }
});

test("a broken checkpoint cannot authorize a blind write", () => {
  const options = { raw: active(), local: data({ ...library, darkMode: true }) };
  for (const revision of [undefined, null, 0, -1, 2.5, "2", Number.MAX_SAFE_INTEGER + 1]) {
    review({ ...options, checkpoint: { ...checkpoint(), revision } }, "generation");
  }
  review({ ...options, checkpoint: checkpoint({ favorites: [] }, 6) }, "conflict");
});

test("deletion creates a marker without personal data, including for malformed legacy records", () => {
  for (const raw of [null, legacy({ history: [null] }), active()]) {
    const result = plan({ raw, action: "delete", local: library });
    assert.deepEqual(result, { deleted: true,
      write: { app, version: 3, status: "deleted", revision: (raw?.revision || 0) + 1, epoch: second } });
  }
  assert.deepEqual(plan({ raw: deleted(), action: "delete" }), { deleted: true });
});

test("a tombstone beats pending work and a stale resume cannot recreate a deleted library", () => {
  const options = { raw: deleted(), local: library, checkpoint: checkpoint(), freshEpoch: third };
  const expected = review(options, "deleted");
  review({ ...options, checkpoint: null }, "deleted");
  review({ ...options, action: "local", expected }, "deleted");
  review({ ...options, action: "resume" }, "changed");
  review({ ...options, action: "resume", expected, raw: deleted(9) }, "changed");
  const renewed = checkActive({ ...options, action: "resume", expected }, library, 9, third);
  review({ ...options, action: "resume", expected, raw: renewed }, "changed");
  review({ ...options, raw: renewed }, "generation");
  review({ ...options, raw: renewed, local: data({ favorites: ["12", "99"] }) }, "generation");
});

test("a local reset and subsequent theme change leave a remote library intact", () => {
  const options = { checkpoint: { paused: "reset" }, raw: active(), local: data({ darkMode: true }) };
  const expected = review(options, "reset");
  review({ ...options, action: "local", expected }, "reset");
  review({ ...options, action: "resume", expected }, "changed");
  assert.deepEqual(plan({ ...options, action: "cloud", expected }), { data: library, revision: 7, epoch: first });
  review({ ...options, raw: active(library, 8), action: "cloud", expected }, "changed");
});

test("unsupported envelopes, mismatched schemas, partial v3 data and malformed entries fail closed", () => {
  for (const raw of [
    { ...active(), app: "another-app" }, { ...active(), version: 4 },
    { ...active(), unknownField: true }, { ...deleted(), data: library },
    { ...legacy(library), updatedAt: 5 }, { ...active(), status: "pending" },
    active(library, 0), active(library, 1.5), active(library, 8, "bad"),
    active({ favorites: ["12"] }), active(data({ futureField: "es" })),
    active(data({ uiLanguage: "xx" })), legacy({ uiLanguage: null }),
    legacy({ history: [null] }), active(data({ history: [null] })),
  ]) assert.throws(() => plan({ raw, local: library }));
});

test("invalid local records cannot be created, resumed or manually uploaded", () => {
  const conflict = review({ raw: active(), local: data({ darkMode: true }) }, "first");
  const tombstone = review({ raw: deleted(), local: library }, "deleted");
  for (const local of [data({ history: [null] }), data({ futureField: [] }), { favorites: [] }]) {
    assert.throws(() => plan({ local }));
    assert.throws(() => plan({ local, raw: active(), expected: conflict, action: "local" }));
    assert.throws(() => plan({ local, raw: deleted(), expected: tombstone, action: "resume", freshEpoch: third }));
    assert.ok(plan({ local, raw: active(), action: "delete" }).deleted);
  }
});
