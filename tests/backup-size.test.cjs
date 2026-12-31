"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
globalThis.window = globalThis;
require("../backup-size.js");
const { measure } = window.SongLeaderSize;
const marker = Object.freeze({
  app: "pftl-song-leader", version: 3, status: "deleted", revision: 99, epoch: "a".repeat(32),
});
const active = data => ({ ...marker, status: "active", data });

test("document path, metadata and pending timestamp are counted once", () => {
  // Path 39, document 32, app 21, version 16, status 15, revision 17, epoch 39, timestamp 18.
  const expected = { bytes: 197, warning: false, blocked: false };
  assert.deepEqual(measure("alice", marker), expected);
  assert.deepEqual(measure("alice", { ...marker, revision: 1, updatedAt: { seconds: 0 } }), expected);
  assert.equal(measure("alicé", marker).bytes, 198);
  assert.equal(measure("alice", active({})).bytes, 233);
});

test("UTF-8 field names, lists, maps and scalars follow Firestore sizes", () => {
  const data = {
    notes: { "1": "¡Sí! 🎉" },
    nested: [{ "día": "á" }, null, true, false, 0, -1.5],
  };
  // notes: 6 + 32 + 2 + 12. nested: 7 + (32 + 5 + 3) + 1 + 1 + 1 + 8 + 8.
  assert.equal(measure("alice", active(data)).bytes, 233 + 52 + 66);
});

test("warn at 512 KiB and stop at 1 MiB using the entire document", () => {
  const note = text => measure("alice", active({ notes: { "1": text } }));
  const overhead = note("").bytes;
  const fill = bytes => note("x".repeat(bytes - overhead));
  for (const [bytes, warning, blocked] of [
    [524287, false, false], [524288, true, false], [1048575, true, false],
    [1048576, true, true], [1048577, true, true],
  ]) assert.deepEqual(fill(bytes), { bytes, warning, blocked });
  assert.equal(note("ñ".repeat(270 * 1024)).warning, true);
  assert.equal(note("🎉".repeat(256 * 1024)).blocked, true);
});

test("unsupported inputs cannot silently count as zero", () => {
  assert.throws(() => measure("", marker), TypeError);
  assert.throws(() => measure("alice", null), TypeError);
  for (const value of [undefined, new Date(), { a: undefined }, [undefined], 1n]) {
    assert.throws(() => measure("alice", active({ value })), TypeError);
  }
});
