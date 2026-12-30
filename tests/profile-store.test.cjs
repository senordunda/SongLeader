"use strict";

// Run with node --test tests/profile-store.test.cjs. Each VM is a browser tab
// running the real store. Sharing one disk lets us control storage event order.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "library-store.js"), "utf8");
const OWNER = "songleader.active-account.v1";
const USER = "demo@example";
const PROFILE = "songleader.library.v1." + encodeURIComponent(USER);
const FAV = "pftl_favorites_v1";
const NOTES = "pftl_notes_v1";
const HISTORY = "pftl_history_v1";
const LISTS = "pftl_setlists_v1";
const LAST_SYNC = "pftl_last_cloud_sync_v1";

function disk(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    writes: [],
    failOn: null,
    get length() { return values.size; },
    key(i) { return [...values.keys()][i] ?? null; },
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      if (key === this.failOn) throw new Error("QuotaExceededError");
      this.writes.push(key);
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); },
  };
}

function signedInDisk() {
  return disk({
    [OWNER]: USER,
    [PROFILE]: JSON.stringify({
      values: { [FAV]: '["12"]', [HISTORY]: "[]", [LISTS]: "[]" },
      checkpoint: { revision: 1, epoch: "a".repeat(32), base: { favorites: ["12"] } },
    }),
  });
}

function openTab(storage) {
  const listeners = {};
  const warning = { hidden: true, textContent: "" };
  const style = {};
  let reloads = 0;
  const window = {
    get localStorage() {
      if (!storage) throw new Error("Browser storage disabled");
      return storage;
    },
    addEventListener(name, callback) { listeners[name] = callback; },
  };
  const document = {
    documentElement: { style },
    getElementById(id) {
      assert.equal(id, "libraryWarning");
      return warning;
    },
  };
  const location = { reload() { reloads++; } };
  vm.runInNewContext(source, { window, document, location }, { filename: "library-store.js" });
  return {
    store: window.SongLeaderStore, warning, style,
    fire(name, event) { listeners[name](event); },
    get reloads() { return reloads; },
  };
}

test("a failed guest claim leaves the guest library intact at either write boundary", () => {
  for (const failedKey of [PROFILE, OWNER]) {
    const storage = disk({ [FAV]: '["ss:274A"]', [HISTORY]: "[]", [LAST_SYNC]: "old" });
    const tab = openTab(storage);
    storage.failOn = failedKey;
    assert.throws(() => tab.store.activate(USER, [FAV, HISTORY]), /Quota/);
    assert.equal(storage.getItem(OWNER), null);
    assert.equal(storage.getItem(FAV), '["ss:274A"]');
    assert.equal(storage.getItem(HISTORY), "[]");
    assert.equal(storage.getItem(LAST_SYNC), "old");
    assert.equal(tab.reloads, 0);
    assert.ok(tab.store.current());
    assert.equal(tab.store.uid, null);
    // If writing the owner failed after creating the profile, that copy must
    // be complete. No half-filled library may become available on a retry.
    const copy = JSON.parse(storage.getItem(PROFILE));
    if (copy) {
      assert.equal(copy.values[FAV], storage.getItem(FAV));
      assert.equal(copy.values[HISTORY], storage.getItem(HISTORY));
      assert.equal(copy.checkpoint, null);
    }
  }
});

test("a successful guest claim moves only selected keys and cannot replace an existing account", () => {
  const storage = disk({ [FAV]: '["1"]', [LAST_SYNC]: "old", unrelated: "keep" });
  const first = openTab(storage);
  first.store.activate(USER, [FAV, HISTORY]);
  assert.equal(first.reloads, 1);
  assert.equal(first.style.visibility, "hidden");
  assert.equal(first.store.current(), false);
  assert.equal(storage.getItem(OWNER), USER);
  assert.equal(storage.getItem(FAV), null);
  assert.equal(storage.getItem(LAST_SYNC), null);
  assert.equal(storage.getItem("unrelated"), "keep");
  const account = openTab(storage);
  assert.equal(account.store.storage.getItem(FAV), '["1"]');
  assert.equal(account.store.storage.getItem("unrelated"), null);
  account.store.activate(null);
  const guest = openTab(storage);
  guest.store.storage.setItem(FAV, '["2"]');
  const original = storage.getItem(PROFILE);
  assert.throws(() => guest.store.activate(USER, [FAV]), /already exists/);
  assert.equal(storage.getItem(PROFILE), original);
  assert.equal(storage.getItem(FAV), '["2"]');
});

test("mutating live songlist items or history does not alter saved ancestors or recovery", () => {
  const storage = signedInDisk();
  const { store } = openTab(storage);
  const live = {
    setlists: [{ id: "sl_1", items: [{ hymnId: "12", cue: "Original" }] }],
    history: [{ id: "hist_1", hymnId: "12" }],
  };
  const checkpoint = { revision: 2, epoch: "a".repeat(32), base: live };
  store.batch(checkpoint, () => {
    store.storage.setItem(LISTS, JSON.stringify(live.setlists));
    store.storage.setItem(HISTORY, JSON.stringify(live.history));
  }, () => assert.fail("Unexpected rollback"));
  assert.deepEqual(storage.writes, [PROFILE]);
  store.saveRecovery(live);
  store.saveCheckpoint(checkpoint);
  live.setlists[0].items[0].cue = "Edited";
  live.history.push({ id: "hist_2", hymnId: "ss:274A" });
  assert.equal(store.checkpoint().base.setlists[0].items[0].cue, "Original");
  assert.equal(store.recovery().history.length, 1);
  store.storage.setItem(LISTS, JSON.stringify(live.setlists));
  store.storage.setItem(HISTORY, JSON.stringify(live.history));
  const saved = JSON.parse(storage.getItem(PROFILE));
  assert.equal(saved.checkpoint.base.history.length, 1);
  assert.equal(saved.recovery.setlists[0].items[0].cue, "Original");
  assert.equal(JSON.parse(saved.values[LISTS])[0].items[0].cue, "Edited");
  assert.equal(JSON.parse(saved.values[HISTORY]).length, 2);
});

test("a stale tab cannot overwrite the same account before or after its storage event", () => {
  for (const eventFirst of [true, false]) {
    const storage = signedInDisk();
    const stale = openTab(storage);
    const writer = openTab(storage);
    writer.store.storage.setItem(FAV, '["12","99"]');
    const newer = storage.getItem(PROFILE);
    if (eventFirst) stale.fire("storage", { key: PROFILE });
    stale.store.storage.setItem(FAV, '["2"]');
    assert.equal(stale.store.current(), false);
    assert.equal(stale.warning.hidden, false);
    assert.match(stale.warning.textContent, /another tab/i);
    assert.equal(stale.reloads, 0);
    assert.throws(() => stale.store.saveCheckpoint(null));
    assert.equal(storage.getItem(PROFILE), newer);
    assert.equal(writer.store.current(), true);
  }
});

test("guest changes veto a stale save or review before the event, after it and on return", () => {
  for (const trigger of ["write", "storage", "pageshow", "review"]) {
    const storage = disk({ [FAV]: '["12"]' });
    const stale = openTab(storage);
    const writer = openTab(storage);
    stale.store.storage.getItem(FAV);
    assert.equal(stale.store.storage.getItem(NOTES), null);
    storage.setItem("not-a-library-key", "session");
    assert.ok(stale.store.current());
    writer.store.storage.setItem(NOTES, '{"12":"other tab"}');
    if (trigger === "review") {
      assert.throws(() => stale.store.guestSnapshot([FAV, NOTES]));
    } else if (trigger !== "write") {
      stale.fire(trigger, { key: NOTES });
      assert.equal(stale.warning.hidden, false);
    }
    stale.store.storage.setItem(FAV, '["12","15"]');
    assert.equal(stale.store.current(), false);
    assert.match(stale.warning.textContent, /another tab/i);
    assert.equal(storage.getItem(FAV), '["12"]');
    assert.equal(storage.getItem(NOTES), '{"12":"other tab"}');
    assert.throws(() => stale.store.activate(USER, [FAV, NOTES]));
    assert.equal(storage.getItem(PROFILE), null);
    assert.equal(storage.getItem(OWNER), null);
    assert.ok(writer.store.current());
  }
});

test("a guest prompt cannot move changes made after review, even after the storage event", () => {
  const storage = disk({ [FAV]: '["12"]' });
  const a = openTab(storage);
  const keys = [FAV, NOTES];
  const reviewed = a.store.guestSnapshot(keys);
  openTab(storage).store.storage.setItem(FAV, '["12","18"]');
  a.fire("storage", { key: FAV });
  assert.throws(() => a.store.activate(USER, keys, reviewed), /Guest library changed/);
  assert.equal(storage.getItem(OWNER), null);
  assert.equal(storage.getItem(PROFILE), null);
  assert.equal(storage.getItem(FAV), '["12","18"]');
  const fresh = openTab(storage);
  fresh.store.activate(USER, keys, fresh.store.guestSnapshot(keys));
  assert.equal(JSON.parse(storage.getItem(PROFILE)).values[FAV], '["12","18"]');
  assert.equal(storage.getItem(FAV), null);
});

test("a failed guest batch rolls back both its saved values and the tab snapshot for retry", () => {
  const storage = disk({ [FAV]: '["12"]' });
  const { store } = openTab(storage);
  const keys = [FAV, LISTS, HISTORY];
  const before = store.guestSnapshot(keys);
  const apply = () => keys.forEach(key => store.storage.setItem(key, "[]"));
  storage.failOn = HISTORY;
  assert.throws(() => store.batch(null, apply, () => {}), /Quota/);
  assert.deepEqual(store.guestSnapshot(keys), before);
  assert.deepEqual(keys.map(key => storage.getItem(key)), ['["12"]', null, null]);
  storage.failOn = null;
  store.batch(null, apply, () => assert.fail("Unexpected rollback"));
  assert.ok(store.current());
  assert.deepEqual(keys.map(key => storage.getItem(key)), ["[]", "[]", "[]"]);
});

test("switching accounts in another tab hides the old document and stops further writes", () => {
  for (const event of ["storage", "pageshow"]) {
    const storage = signedInDisk();
    const tab = openTab(storage);
    const original = storage.getItem(PROFILE);
    storage.setItem(OWNER, "second-account");
    tab.fire(event, { key: OWNER });
    assert.equal(tab.reloads, 1);
    assert.equal(tab.style.visibility, "hidden");
    assert.equal(tab.store.current(), false);
    tab.store.storage.setItem(FAV, "[]");
    assert.equal(storage.getItem(PROFILE), original);
  }
});

test("quota failure rolls back the cloud change in memory and leaves the old checkpoint on disk", () => {
  const storage = signedInDisk();
  const { store } = openTab(storage);
  const before = storage.getItem(PROFILE);
  const incoming = { revision: 2, epoch: "a".repeat(32), base: { favorites: ["23"] } };
  let live = ["12"], rollbacks = 0;
  function apply() {
    live = ["23"];
    store.storage.setItem(FAV, JSON.stringify(live));
    store.storage.setItem(HISTORY, '[{"id":"hist_2","hymnId":"23"}]');
    assert.equal(store.storage.getItem(FAV), '["23"]');
    assert.equal(storage.getItem(PROFILE), before);
  }
  function rollback() {
    rollbacks++;
    live = ["12"];
    store.storage.setItem(FAV, JSON.stringify(live));
    store.storage.setItem(HISTORY, "[]");
  }
  storage.failOn = PROFILE;
  assert.throws(() => store.batch(incoming, apply, rollback), /Quota/);
  assert.equal(rollbacks, 1);
  assert.deepEqual(live, ["12"]);
  assert.equal(store.storage.getItem(FAV), '["12"]');
  assert.equal(store.storage.getItem(HISTORY), "[]");
  assert.equal(store.checkpoint().revision, 1);
  assert.equal(storage.getItem(PROFILE), before);
  assert.deepEqual(storage.writes, []);
  storage.failOn = null;
  store.batch(incoming, apply, rollback);
  assert.equal(store.checkpoint().revision, 2);
  assert.deepEqual(storage.writes, [PROFILE]);
  assert.equal(rollbacks, 1);
});

test("unreadable or malformed account storage blocks writes and never falls back to a guest library", () => {
  const malformed = [null, "{", "null", "{}", '{"values":[],"checkpoint":null}', '{"values":{}}'];
  for (const raw of malformed) {
    const storage = disk({ [OWNER]: USER, [FAV]: '["guest"]' });
    if (raw !== null) storage.setItem(PROFILE, raw);
    const tab = openTab(storage);
    assert.equal(tab.store.current(), false);
    assert.equal(tab.warning.hidden, false);
    assert.equal(tab.store.storage.getItem(FAV), null);
    assert.throws(() => tab.store.saveCheckpoint(null));
    tab.store.storage.setItem(FAV, '["changed"]');
    assert.equal(storage.getItem(FAV), '["guest"]');
    assert.equal(storage.getItem(PROFILE), raw);
  }
  const denied = openTab(null);
  assert.equal(denied.store.current(), false);
  assert.equal(denied.warning.hidden, false);
  assert.equal(denied.store.storage.length, 0);
  assert.equal(denied.store.storage.getItem(FAV), null);
  assert.doesNotThrow(() => denied.store.storage.setItem(FAV, "[]"));
});
