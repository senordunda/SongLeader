// Pure operations on version 2 export.data. The caller owns envelope/version checks,
// account boundaries, persistence and presenting unresolved copies to the user.
(() => {
  "use strict";

  const books = ["pftl", "sfp", "hfw", "ss", "phss", "sotc", "cgsh", "sc21", "sfwp"];
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const text = v => typeof v === "string";
  const label = v => text(v) && v.trim().length > 0;
  const timestamp = v => Number.isSafeInteger(v) && v >= 0 && v <= 8640000000000000;
  const tagKey = v => v.trim().replace(/\s+/g, " ").toLowerCase();

  function requireValid(condition, path) {
    if (!condition) throw new Error("Invalid or unsupported library data at " + path);
  }

  function object(value, path, keys) {
    requireValid(value && typeof value === "object" && !Array.isArray(value), path);
    const proto = Object.getPrototypeOf(value);
    requireValid(proto === null || Object.getPrototypeOf(proto) === null, path);
    if (keys) {
      for (const key of Object.keys(value)) {
        requireValid(keys.includes(key), path + "." + key);
      }
    }
  }

  // Compare JSON values without depending on Firestore's ordering of map keys.
  function equal(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a) && a.length !== b.length) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length &&
      keys.every(key => own(b, key) && equal(a[key], b[key]));
  }

  function list(value, path, convert, uniqueKey) {
    requireValid(Array.isArray(value), path);
    const seen = new Set();
    return Array.from(value, (item, index) => {
      const entryPath = path + "[" + index + "]";
      const entry = convert(item, entryPath);
      if (uniqueKey) {
        const key = uniqueKey(entry);
        requireValid(!seen.has(key), entryPath);
        seen.add(key);
      }
      return entry;
    });
  }

  function checked(predicate) {
    return (v, path) => {
      requireValid(predicate(v), path);
      return v;
    };
  }

  // IDs are checked structurally, without fetching an offline book. In particular,
  // zero, letter suffixes, and the letter-only SOTC entry are actual catalog IDs.
  function hymnId(value, path) {
    if (Number.isSafeInteger(value) && value >= 0) value = String(value);
    requireValid(text(value), path);
    const match = /^(?:([a-z0-9]+):)?(\d+[a-zA-Z]?|A)$/.exec(value);
    requireValid(match && (!match[1] || books.includes(match[1])) &&
      (match[2] !== "A" || match[1] === "sotc"), path);
    return match[1] === "pftl" ? match[2] : value;
  }

  function date(value, path) {
    requireValid(text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, path);
  }

  function recordId(value, path) {
    requireValid(label(value) && /^[a-zA-Z0-9_.:-]+$/.test(value), path + ".id");
  }

  function historyRow(value, path) {
    object(value, path, ["id", "hymnId", "date", "service", "createdAt"]);
    recordId(value.id, path);
    date(value.date, path + ".date");
    if (own(value, "service")) requireValid(text(value.service), path + ".service");
    if (own(value, "createdAt")) requireValid(timestamp(value.createdAt), path + ".createdAt");
    return { ...value, hymnId: hymnId(value.hymnId, path + ".hymnId") };
  }

  function item(value, path) {
    object(value, path);
    if (own(value, "cue")) requireValid(text(value.cue), path + ".cue");
    if (value.type === "element") {
      object(value, path, ["type", "element", "cue"]);
      requireValid(label(value.element), path + ".element");
      return { ...value };
    }
    object(value, path, ["type", "hymnId", "slot", "cue"]);
    if (own(value, "type")) requireValid(value.type === "song", path + ".type");
    if (own(value, "slot")) requireValid(text(value.slot), path + ".slot");
    return { ...value, hymnId: hymnId(value.hymnId, path + ".hymnId") };
  }

  function setlist(value, path) {
    object(value, path, ["id", "name", "date", "notes", "items", "loggedAt"]);
    recordId(value.id, path);
    // Both fields can be temporarily empty while the editor saves each change.
    requireValid(text(value.name), path + ".name");
    if (value.date !== "") date(value.date, path + ".date");
    if (own(value, "notes")) requireValid(text(value.notes), path + ".notes");
    if (own(value, "loggedAt") && value.loggedAt !== null) {
      const stamp = value.loggedAt;
      requireValid(text(stamp) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(stamp) &&
        Number.isFinite(Date.parse(stamp)), path + ".loggedAt");
      date(stamp.slice(0, 10), path + ".loggedAt");
    }
    return { ...value, items: list(value.items, path + ".items", item) };
  }

  const songMaps = {
    customTags: (v, path) => list(v, path, checked(label), tagKey),
    dontSing: (v, path) => {
      if (v === true) return { reason: "" };
      object(v, path, ["reason"]);
      requireValid(text(v.reason), path + ".reason");
      return { reason: v.reason };
    },
    notes: checked(text),
    transpositions: checked(v => Number.isInteger(v) && Math.abs(v) <= 2),
    manualKeys: checked(v => text(v) && /^[A-G][#b♭♯]?(?: (?:Major|Minor|Maj|Min))?$/.test(v)),
    startNotes: checked(v => text(v) && /^(?:low-[567]|[1-8])$/.test(v)),
  };
  const booleans = ["keepAwake", "showSupplement", "darkMode", "multiBookMode",
    "worshipElementsEnabled", "hideSearchFooter", "hideDontSing", "hideTopicFilters"];
  const fields = {
    favorites: (v, path) => list(v, path, hymnId, id => id),
    history: (v, path) => list(v, path, historyRow, row => row.id),
    setlists: (v, path) => list(v, path, setlist, row => row.id),
    startNoteDisplay: checked(v => v === "solfege" || v === "numbers"),
    readability: checked(v => v === "large" || v === "small"),
    uiLanguage: checked(v => v === "en" || v === "es"),
    bibleVersion: (v, path) => {
      requireValid(text(v), path);
      const key = v.trim().toUpperCase();
      requireValid(["KJV", "ASV", "NKJV", "ESV", "NASB", "NASV"].includes(key), path);
      return key === "NASV" ? "NASB" : key;
    },
    primaryHymnal: checked(v => books.includes(v)),
    enabledHymnals: (v, path) => {
      const ids = list(v, path, checked(id => books.includes(id)), id => id);
      requireValid(ids.length > 0, path);
      return ids;
    },
    customSongRoles: (v, path) => {
      const roles = list(v, path, checked(label), tagKey);
      requireValid(roles.length <= 6, path);
      return roles;
    },
    hiddenDefaultRoles: (v, path) => list(v, path, checked(label), tagKey),
    quickBuildTemplate: (v, path) => {
      const slots = list(v, path, checked(label));
      requireValid(slots.length > 0, path);
      return slots;
    },
  };
  for (const key of booleans) fields[key] = checked(v => typeof v === "boolean");
  for (const [key, convert] of Object.entries(songMaps)) {
    fields[key] = (value, path) => {
      object(value, path);
      const result = {};
      for (const [rawId, entry] of Object.entries(value)) {
        const id = hymnId(rawId, path);
        requireValid(!own(result, id), path + "." + id);
        result[id] = convert(entry, path + "." + id);
      }
      return result;
    };
  }
  const keys = Object.keys(fields);

  // Defaults fill only absent fields of an older snapshot. Never use a current
  // user's library as defaults for another identity.
  function normalize(raw, defaults = {}) {
    object(raw, "data", keys);
    object(defaults, "defaults", keys);
    // Early v3 backups and device checkpoints predate this preference.
    // Only an omitted field is eligible for a default. Reject invalid values.
    const fallback = { uiLanguage: "en", ...defaults };
    const data = {};
    for (const key of keys) {
      const source = own(raw, key) ? raw : fallback;
      requireValid(own(source, key), key);
      data[key] = fields[key](source[key], key);
    }
    return data;
  }

  // Keep original ordering where possible. Concurrent independent additions get
  // a deterministic order, regardless of which device performs reconciliation.
  function mergeSet(base, local, remote) {
    const before = new Set(base), left = new Set(local), right = new Set(remote);
    const additions = [...new Set([...local, ...remote])].filter(v => !before.has(v));
    return base.filter(v => left.has(v) && right.has(v)).concat(additions.sort());
  }

  function merge(base, local, remote) {
    const conflicts = [];
    try {
      base = normalize(base);
      local = normalize(local);
      remote = normalize(remote);
    } catch (err) {
      return { data: null, conflicts: [err.message] };
    }

    // Missing map keys and record IDs mean deletion. A concurrent edit to
    // that same entry cannot safely be resolved by comparing device clocks.
    function choose(path, before, left, right, combine) {
      if (equal(left, right) || equal(before, right)) return left;
      if (equal(before, left)) return right;
      if (combine && left !== undefined && right !== undefined) return combine();
      conflicts.push(path);
      return undefined;
    }

    function mergeRecords(key) {
      const [before, left, right] = [base, local, remote].map(data =>
        new Map(data[key].map(row => [row.id, row])));
      const ids = [...new Set([...left.keys(), ...right.keys()])];
      const added = ids.filter(id => !before.has(id)).sort().reverse();
      // Keep a service plan atomic. Slots have no persistent IDs, so combining
      // edits by position could attach a cue to a different song.
      const records = [];
      for (const id of [...added, ...before.keys()]) {
        const row = choose(key + "." + id, before.get(id), left.get(id), right.get(id));
        if (row) records.push(row);
      }
      if (key === "history") {
        records.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
      }
      return records;
    }

    function mergeMap(key) {
      const before = base[key], left = local[key], right = remote[key];
      const result = {};
      for (const id of new Set([...Object.keys(left), ...Object.keys(right)])) {
        const path = key + "." + id;
        const combineTags = () => {
          const tags = mergeSet(before[id] || [], left[id], right[id]);
          if (new Set(tags.map(tagKey)).size !== tags.length) conflicts.push(path);
          return tags;
        };
        const value = choose(path, before[id], left[id], right[id],
          key === "customTags" ? combineTags : null);
        if (value !== undefined) result[id] = value;
      }
      return result;
    }

    const data = {};
    for (const key of keys) {
      let combine;
      if (key === "favorites") combine = () => mergeSet(base[key], local[key], remote[key]);
      else if (key === "history" || key === "setlists") combine = () => mergeRecords(key);
      else if (own(songMaps, key)) combine = () => mergeMap(key);
      data[key] = choose(key, base[key], local[key], remote[key], combine);
    }
    return { data: conflicts.length ? null : data, conflicts };
  }

  globalThis.SongLeaderMerge = Object.freeze({ equal, normalize, merge });
})();
