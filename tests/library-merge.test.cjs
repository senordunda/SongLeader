"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
require("../library-merge.js");
const { normalize, merge, equal } = globalThis.SongLeaderMerge;

function library(overrides = {}) {
  return {
    favorites: [], customTags: {}, dontSing: {}, notes: {}, transpositions: {},
    manualKeys: {}, startNotes: {}, startNoteDisplay: "solfege", keepAwake: true,
    setlists: [], history: [], showSupplement: false, darkMode: false,
    readability: "small", bibleVersion: "KJV", primaryHymnal: "pftl", uiLanguage: "en",
    multiBookMode: false, enabledHymnals: ["pftl"], worshipElementsEnabled: false,
    customSongRoles: [], hiddenDefaultRoles: [], hideSearchFooter: false,
    hideDontSing: false, hideTopicFilters: false,
    quickBuildTemplate: ["Opening", "Lord's Supper", "Before Sermon", "Invitation", "Closing"],
    ...overrides,
  };
}

const entry = (id, time = 1) => ({
  id, createdAt: time, hymnId: "ss:274A", date: "2026-12-27", service: "Sunday AM",
});
const plan = id => ({
  id, name: "Sunday AM", date: "2026-12-27", notes: "", loggedAt: null,
  items: [
    { hymnId: "12", slot: "Opening", cue: "Verses 1 & 3" },
    { type: "element", element: "Prayer", cue: "Mañana" },
    { hymnId: "sotc:A", slot: "Closing" },
  ],
});

function success(base, left, right) {
  const result = merge(base, left, right);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(merge(base, right, left), result, "device order must not change the result");
  assert.deepEqual(normalize(result.data), result.data);
  return result.data;
}

function conflict(base, left, right, path) {
  for (const [one, two] of [[left, right], [right, left]]) {
    const result = merge(base, one, two);
    assert.equal(result.data, null, "never return a partial merge");
    assert.ok(result.conflicts.includes(path), String(result.conflicts));
  }
}

test("key order is irrelevant, nested values, types and array order matter", () => {
  assert.ok(equal({ a: null, b: [1, { c: true }] }, { b: [1, { c: true }], a: null }));
  assert.ok(!equal({ a: 0 }, { a: false }));
  assert.ok(!equal(["A", "B"], ["B", "A"]));
  assert.ok(!equal([], {}));
  assert.ok(!equal({ b: undefined }, {}));
});

test("partial v2 library uses defaults only for absent fields and clones all structures", () => {
  const defaults = library({ keepAwake: true, setlists: [plan("s")] });
  const raw = { keepAwake: false, notes: { "12": "" }, customTags: { "12": ["Niños"] } };
  const result = normalize(raw, defaults);
  assert.deepEqual(result, { ...defaults, ...raw });
  result.setlists[0].items[0].cue = "new";
  result.customTags["12"].push("more");
  assert.deepEqual(defaults.setlists[0], plan("s"));
  assert.deepEqual(raw.customTags["12"], ["Niños"]);
  assert.throws(() => normalize({ keepAwake: null }, defaults));
  assert.throws(() => normalize({}));
});

test("legacy numeric IDs, PFTL aliases, NASV, omitted optional values and draft plans", () => {
  const result = normalize({
    favorites: [12, "pftl:99", "hfw:0", "sotc:A", "sotc:1a", "cgsh:1A", "ss:274A"],
    notes: { "pftl:99": "Old" }, dontSing: { "99": true }, bibleVersion: "NASV",
    customSongRoles: ["Baptism"], quickBuildTemplate: ["Opening", "Opening"],
    history: [{ id: "history1", hymnId: 12, date: "2024-02-29" }],
    setlists: [{ id: "plan1", name: "", date: "", items: [{ hymnId: 12 }] }],
  }, library());
  assert.deepEqual(result.favorites, ["12", "99", "hfw:0", "sotc:A", "sotc:1a", "cgsh:1A", "ss:274A"]);
  assert.deepEqual(result.notes, { "99": "Old" });
  assert.equal(result.dontSing["99"].reason, "");
  assert.equal(result.bibleVersion, "NASB");
  assert.equal(result.history[0].hymnId, "12");
  assert.equal(result.setlists[0].items[0].hymnId, "12");
});

test("real v2 collection shapes round-trip, including repeated songs and explicit cues", () => {
  const list = plan("sl_1800000000000_abc12");
  list.items.push({ ...list.items[0], cue: "All" });
  list.loggedAt = "2026-12-27T19:05:32.456Z";
  const data = library({
    favorites: ["1", "sfp:23"], customTags: { "1": ["A", "B"] },
    dontSing: { "sfp:23": { reason: "Too high" } }, transpositions: { "1": -2 },
    manualKeys: { "1": "Bb Major" }, startNotes: { "1": "low-5", "ss:274A": "8" },
    startNoteDisplay: "numbers", notes: { "1": "Read before singing" },
    history: [entry("a"), entry("b")], setlists: [list], multiBookMode: true,
    enabledHymnals: ["sfp", "pftl"], hiddenDefaultRoles: ["Song 2"], customSongRoles: ["Special"],
  });
  assert.deepEqual(normalize(data), data);
  assert.deepEqual(success(library(), data, data), data);
});

test("language is independent of hymnal, scripture version and editing device", () => {
  const base = library();
  delete base.uiLanguage;
  assert.deepEqual(normalize(base), library());
  const spanish = library({ uiLanguage: "es" });
  const changedBook = { primaryHymnal: "ss", enabledHymnals: ["ss"], bibleVersion: "ASV" };
  const merged = success(base, spanish, { ...base, ...changedBook });
  assert.deepEqual(merged, { ...spanish, ...changedBook });
  // A partial file import preserves existing settings when the file omits them.
  assert.equal(normalize({ favorites: ["1"] }, spanish).uiLanguage, "es");
  assert.equal(normalize({ uiLanguage: "en" }, spanish).uiLanguage, "en");
});

test("reject corrupt, unsupported or ambiguous inputs before writing any fields", () => {
  for (const patch of [
    null, [], 4, new Date(), { futureField: "es" }, { version: 3, data: {} },
    { uiLanguage: "" }, { uiLanguage: null }, { uiLanguage: "es-MX" }, { uiLanguage: ["es"] },
    { primaryHymnal: "future" }, { enabledHymnals: ["ss", "newBook"] },
    { favorites: ["12", "pftl:12"] }, { favorites: ["future:2"] }, { favorites: [null] },
    { favorites: [12.5] }, { darkMode: "false" }, { bibleVersion: "unknown" },
    { customTags: { "1": [null] } }, { customTags: { "1": ["Alpha", "alpha"] } },
    { notes: { "12": [] } }, { notes: { "12": "a", "pftl:12": "b" } },
    { dontSing: { "12": { reason: 34 } } }, { transpositions: { "12": 0.5 } },
    { manualKeys: { "12": false } }, { startNotes: { "12": "low-8" } },
    { quickBuildTemplate: [1] }, { customSongRoles: ["A", "B", "C", "D", "E", "F", "G"] },
    { history: [null] }, { history: [entry("a"), entry("a")] },
    { history: [{ ...entry("a"), date: "2026-02-29" }] },
    { history: [{ ...entry("a"), createdAt: NaN }] },
    { history: [{ ...entry("a"), newField: 0 }] },
    { setlists: [plan("s"), plan("s")] }, { setlists: [{ ...plan("s"), date: "2026-13-01" }] },
    { setlists: [{ ...plan("s"), loggedAt: "not a timestamp" }] },
    { setlists: [{ ...plan("s"), items: [null] }] },
    { setlists: [{ ...plan("s"), items: [{ type: "element", element: 2 }] }] },
    { setlists: [{ ...plan("s"), items: [{ hymnId: "1", cue: [] }] }] },
    { setlists: [{ ...plan("s"), items: [{ hymnId: "1", foreign: "extra" }] }] },
    JSON.parse('{"notes":{"__proto__":"unexpected"}}'),
  ]) assert.throws(() => normalize(patch, library()), /Invalid or unsupported/);
});

test("merge rejects unknown or missing fields, even when another side is unchanged", () => {
  const base = library();
  for (const bad of [library({ futureField: "es" }), library({ uiLanguage: "fr" }),
    { favorites: [] }, library({ history: [null] })]) {
    for (const args of [[base, bad, base], [bad, base, base], [base, base, bad]]) {
      const result = merge(...args);
      assert.equal(result.data, null);
      assert.ok(result.conflicts.length);
    }
  }
});

test("favorite additions, removals and unrelated settings survive a stale client", () => {
  const base = library({ favorites: ["12", "45"] });
  const left = library({ favorites: ["12", "108"], darkMode: true });
  const right = library({ favorites: ["12", "45", "ss:274A"], readability: "large" });
  const result = success(base, left, right);
  assert.deepEqual(result.favorites, ["12", "108", "ss:274A"]);
  assert.equal(result.darkMode, true);
  assert.equal(result.readability, "large");
  assert.deepEqual(success(base, result, result), result);
  conflict(base, library({ bibleVersion: "ASV" }), library({ bibleVersion: "ESV" }), "bibleVersion");
});

test("merge all combinations of three favorites without reviving a deletion", () => {
  const ids = ["12", "45", "108"];
  const cases = Array.from({ length: 8 }, (_, mask) =>
    library({ favorites: ids.filter((_, bit) => mask & (1 << bit)) }));
  for (const base of cases) for (const left of cases) for (const right of cases) {
    const result = merge(base, left, right);
    assert.deepEqual(result.conflicts, []);
    for (const id of ids) {
      const [b, l, r] = [base, left, right].map(v => v.favorites.includes(id));
      assert.equal(result.data.favorites.includes(id), b === l ? r : l);
    }
  }
});

test("song maps combine independent edits and preserve case-sensitive display text", () => {
  const base = library({ notes: { "1": "old" }, customTags: { "1": ["Core", "Remove"] } });
  const left = library({ notes: { "1": "new" }, customTags: { "1": ["Core", "Niños"] },
    dontSing: { "45": { reason: "reason" } }, startNotes: { "1": "5" } });
  const right = library({ notes: { "1": "old", "2": "other" }, customTags: { "1": ["Core", "Remove", "More"] },
    transpositions: { "1": -1 }, manualKeys: { "3": "C Major" } });
  const result = success(base, left, right);
  assert.deepEqual(result.notes, { "1": "new", "2": "other" });
  assert.deepEqual(result.customTags["1"], ["Core", "More", "Niños"]);
  for (const key of ["dontSing", "startNotes"]) assert.deepEqual(result[key], left[key]);
  for (const key of ["transpositions", "manualKeys"]) assert.deepEqual(result[key], right[key]);
  result.customTags["1"].push("independent");
  assert.deepEqual(left.customTags["1"], ["Core", "Niños"]);
});

test("same-note edits, delete versus edit, and incompatible tag casing block the entire merge", () => {
  const base = library({ notes: { "1": "before" } });
  const left = library({ notes: { "1": "left" }, favorites: ["12"] });
  conflict(base, left, library({ notes: { "1": "right" } }), "notes.1");
  conflict(base, left, library(), "notes.1");
  conflict(library(), library({ customTags: { "1": ["Test"] } }),
    library({ customTags: { "1": ["test"] } }), "customTags.1");
});

test("history uses IDs, keeps separate performances, honors deletion and sorts by recency", () => {
  const old = entry("old"), keep = entry("keep", 2);
  const base = library({ history: [keep, old] });
  const left = library({ history: [entry("a", 4), keep] });
  const right = library({ history: [entry("b", 3), keep, old] });
  const result = success(base, left, right);
  assert.deepEqual(result.history.map(r => r.id), ["a", "b", "keep"]);
  const changed = { ...old, service: "PM" };
  conflict(base, left, library({ history: [keep, changed] }), "history.old");
  conflict(library(), library({ history: [old] }), library({ history: [changed] }), "history.old");
});

test("separate plans merge by ID, while an ordered service remains indivisible", () => {
  const base = library({ setlists: [plan("s"), plan("t")] });
  const left = structuredClone(base), right = structuredClone(base);
  left.setlists[0].items.reverse();
  right.setlists[1].notes = "Check order";
  const data = success(base, left, right);
  assert.deepEqual(data.setlists, [left.setlists[0], right.setlists[1]]);
  data.setlists[0].items[1].cue = "new";
  assert.equal(left.setlists[0].items[1].cue, "Mañana");
  right.setlists[0].items[0].cue = "Different cue";
  conflict(base, left, right, "setlists.s");
  right.setlists.shift();
  conflict(base, left, right, "setlists.s");
});
