// Firestore document estimate for a normalized backup, independent of the SDK.
// https://firebase.google.com/docs/firestore/storage-size
(() => {
  "use strict";

  const encoder = new TextEncoder();
  // Most field names and IDs are ASCII. Avoid allocating an array for each one.
  const stringBytes = text => 1 + (/[^\x00-\x7f]/.test(text) ? encoder.encode(text).length : text.length);

  function valueBytes(value, depth = 0) {
    if (value === null || typeof value === "boolean") return 1;
    if (typeof value === "number") return 8;
    if (typeof value === "string") return stringBytes(value);
    if (typeof value !== "object" || depth > 20) throw new TypeError("Invalid backup value");
    if (Array.isArray(value)) {
      let bytes = 0;
      for (const item of value) bytes += valueBytes(item, depth + 1);
      return bytes;
    }
    const proto = Object.getPrototypeOf(value);
    if (proto && Object.getPrototypeOf(proto) !== null) throw new TypeError("Invalid backup map");
    let bytes = 32; // Both the document and each nested map have overhead.
    for (const key of Object.keys(value)) {
      bytes += stringBytes(key) + valueBytes(value[key], depth + 1);
    }
    return bytes;
  }

  function measure(uid, planWrite) {
    if (typeof uid !== "string" || !uid || !planWrite || typeof planWrite !== "object" ||
        Array.isArray(planWrite)) throw new TypeError("Missing backup or account");
    const nameBytes = 16 + stringBytes("users") + stringBytes(uid) +
      stringBytes("backups") + stringBytes("main");
    // The adapter replaces updatedAt with a server timestamp. Both a timestamp
    // and a number cost eight bytes, regardless of the SDK sentinel's shape.
    const bytes = nameBytes + valueBytes({ ...planWrite, updatedAt: 0 });
    // Pause at the 1 MiB boundary itself as a precaution. Index limits are separate.
    return { bytes, warning: bytes >= 512 * 1024, blocked: bytes >= 1024 * 1024 };
  }

  window.SongLeaderSize = Object.freeze({ measure });
})();
