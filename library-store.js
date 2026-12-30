// Pin all personal writes in this page to one identity, including before Firebase
// is available. The old unscoped keys are a guest library of unknown ownership.
(() => {
  "use strict";
  const OWNER = "songleader.active-account.v1";
  const SIGN_OUT = "songleader.pending-signout.v1";
  const accountKey = uid => "songleader.library.v1." + encodeURIComponent(uid);
  let disk, uid = null, serialized = null;
  let record = { values: {}, checkpoint: null };
  let blocked = false, switching = false, staging = null;

  function block(message) {
    blocked = true;
    const warning = document.getElementById("libraryWarning");
    warning.hidden = false;
    warning.textContent = message;
  }

  try {
    disk = window.localStorage;
    uid = disk.getItem(OWNER);
    if (uid) {
      serialized = disk.getItem(accountKey(uid));
      if (serialized === null) throw new Error("Missing account");
      const saved = JSON.parse(serialized);
      if (!saved?.values || typeof saved.values !== "object" || Array.isArray(saved.values) ||
          !Object.hasOwn(saved, "checkpoint")) throw new Error("Invalid library");
      record = saved;
    }
  } catch {
    block("Cannot read this device’s library. Changes are temporary and cloud sync is off. Check browser storage before continuing.");
  }

  function current() {
    if (switching || blocked) return false;
    try {
      if (disk.getItem(OWNER) !== uid) return false;
      if (!uid || disk.getItem(accountKey(uid)) === serialized) return true;
      block("This library changed in another tab. Saving and sync are paused here. Export any unsaved edits, then reload.");
    } catch {
      block("Cannot access browser storage. Export your changes before leaving.");
    }
    return false;
  }

  function commit(next) {
    if (!uid || !current()) throw new Error("This profile is unavailable.");
    const value = JSON.stringify(next);
    disk.setItem(accountKey(uid), value);
    // App editors mutate arrays and maps in place. The saved ancestor and
    // recovery snapshot must never alias those live objects.
    record = JSON.parse(value);
    serialized = value;
  }

  const storage = {
    getItem(key) {
      if (staging && Object.hasOwn(staging.values, key)) return staging.values[key];
      if (uid) return record.values[key] ?? null;
      try { return disk?.getItem(key) ?? null; }
      catch { return null; }
    },
    setItem(key, value) {
      if (staging) {
        staging.values[key] = String(value);
        return;
      }
      if (!current()) return;
      try {
        if (uid) commit({ ...record, values: { ...record.values, [key]: String(value) } });
        else disk.setItem(key, value);
      } catch {
        block("Saving failed. Cloud sync is paused. Export a backup now and check available storage.");
      }
    },
    get length() {
      return uid ? Object.keys(record.values).length : blocked ? 0 : disk.length;
    },
    key(index) {
      return uid ? Object.keys(record.values)[index] : disk.key(index);
    },
  };

  // Legacy guests use separate keys. A synchronous failure must unwind every
  // successful write in reverse order, restoring the space each write used.
  function commitGuest(values) {
    const applied = [];
    try {
      for (const [key, value] of Object.entries(values)) {
        if (!current()) throw new Error("Guest library changed");
        const prior = disk.getItem(key);
        if (prior === value) continue;
        disk.setItem(key, value);
        applied.push([key, prior]);
      }
    } catch (error) {
      for (const [key, prior] of applied.reverse()) {
        try {
          if (disk.getItem(key) !== values[key]) throw new Error("Guest library changed");
          if (prior === null) disk.removeItem(key);
          else disk.setItem(key, prior);
        } catch {
          block("Guest restore interrupted. Export your original library now before reloading.");
        }
      }
      throw error;
    }
  }

  // Commit restored fields and their common ancestor in the same storage write.
  // Roll back the in-memory view as well if the replacement cannot be saved.
  function batch(checkpoint, apply, rollback) {
    if (!current() || staging) throw new Error("Saving is paused. Export your library before reloading.");
    staging = { ...record, values: { ...record.values }, checkpoint };
    try {
      apply();
      if (uid) commit(staging);
      else commitGuest(staging.values);
    } catch (err) {
      rollback();
      throw err;
    } finally {
      staging = null;
    }
  }

  function reload() {
    switching = true;
    document.documentElement.style.visibility = "hidden";
    location.reload();
  }

  // Never replace a live in-memory library with another account's records.
  // A fresh document clears editors, cached selections and outstanding handlers.
  const guestSnapshot = keys => keys.map(key => disk.getItem(key));

  function activate(next, moveKeys = [], reviewed) {
    if (switching || !disk || disk.getItem(OWNER) !== uid) return;
    if (next) {
      if (!current()) throw new Error("Storage unavailable");
      const key = accountKey(next);
      const exists = disk.getItem(key) !== null;
      if (moveKeys.length && (uid || exists)) throw new Error("Account library already exists");
      if (reviewed && guestSnapshot(moveKeys).some((value, i) => value !== reviewed[i])) {
        throw new Error("Guest library changed");
      }
      if (!exists) {
        const values = {};
        for (const k of moveKeys) {
          const value = disk.getItem(k);
          if (value !== null) values[k] = value;
        }
        values.pftl_onboarded_v1 = "true";
        disk.setItem(key, JSON.stringify({ values, checkpoint: null }));
      }
      disk.setItem(OWNER, next);
      // A failed write above always leaves the guest's original keys intact.
      for (const k of moveKeys) disk.removeItem(k);
      disk.removeItem("pftl_last_cloud_sync_v1");
    } else {
      disk.removeItem(OWNER);
    }
    reload();
  }

  function checkOwner() {
    try {
      if (!switching && disk && disk.getItem(OWNER) !== uid) reload();
    } catch {
      block("Storage is unavailable. Sign out before sharing this device.");
    }
  }
  window.addEventListener("storage", event => {
    if (event.key === OWNER || event.key === null) checkOwner();
    if (uid && event.key === accountKey(uid)) current();
  });
  window.addEventListener("pageshow", checkOwner);
  window.SongLeaderStore = Object.freeze({
    uid, storage, current, activate, batch, guestSnapshot,
    damaged() {
      block("Some saved data could not be read. Saving and cloud sync are paused to protect your original library. Keep this browser’s data and contact support.");
    },
    leaveOffline() {
      if (!uid || disk.getItem(OWNER) !== uid) return;
      disk.setItem(SIGN_OUT, uid);
      activate(null);
    },
    pendingSignOut() {
      try { return disk?.getItem(SIGN_OUT); }
      catch { return null; }
    },
    clearSignOut: () => disk.removeItem(SIGN_OUT),
    hasProfile: id => disk.getItem(accountKey(id)) !== null,
    checkpoint: () => record.checkpoint,
    saveCheckpoint: checkpoint => commit({ ...record, checkpoint }),
    saveRecovery: data => commit({ ...record, recovery: data }),
    recovery: () => record.recovery,
    pauseForReset() {
      if (uid) commit({ values: record.values, checkpoint: { paused: "reset" } });
    },
  });
})();
