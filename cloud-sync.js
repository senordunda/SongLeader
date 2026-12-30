import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  runTransaction,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { stagingConfig } from "./cloud-target.js?v=67";

// A failed or unapproved registration must leave the client local-only.
const firebaseConfig = await stagingConfig(location, fetch).catch(() => null);
const app = firebaseConfig && initializeApp(firebaseConfig);
const auth = app && getAuth(app);
const db = app && getFirestore(app);
const provider = app && new GoogleAuthProvider();

// Account session and sync coordinator
const profiles = window.SongLeaderStore;
const bridge = window.SongLeaderCloudBridge;
const { normalize, equal, merge } = window.SongLeaderMerge;
const { decide, defaults, runWithRetry } = window.SongLeaderPlan;
const byId = id => document.getElementById(id);
const show = (id, visible) => byId(id).classList.toggle("hidden", !visible);
function status(message, summary) {
  byId("cloudSyncStatus").textContent = message;
  if (summary !== undefined) bridge.showSyncNotice(summary);
}

function showSize(size) {
  show("backupSize", Boolean(size));
  if (!size) return;
  byId("backupSize").textContent = "Estimated backup size · " +
    Math.ceil(size.bytes / 1024) + " KiB of 1,024 KiB." +
    (size.warning ? " Keep a separate export before making changes." : "");
}
const snapshot = () => normalize(bridge.getBackupPayload().data);
const newEpoch = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  n => n.toString(16).padStart(2, "0")).join("");
let session = null;
let authEvent = 0;

function notice(message) {
  byId("cloudAvailability").textContent = message;
  show("cloudAvailability", Boolean(message));
}

// Temporary bridge for the earlier staging preview, which stored v3 on main.
// No production policy grants access to that shape on the legacy path.
function displayMove(s, raw) {
  if (s) {
    s.pendingMove = raw;
    s.legacy = raw?.data || null;
  }
  show("upgradeStagingBtn", Boolean(raw));
  show("cloudDeleteBtn", !raw);
  show("exportLegacyBtn", Boolean(raw?.data));
  if (raw) {
    const kind = raw.status === "deleted" ? "deletion marker" : "backup";
    status("Found a test " + kind + " at revision " + raw.revision +
      ". Automatic sync is paused. Choose Upgrade test backup to move it without changing its contents.",
      "Test backup upgrade available in Settings.");
  }
}

function startSession(uid) {
  clearTimeout(session?.timer);
  session = uid ? { uid, busy: false, pending: false, review: null } : null;
  show("cloudReview", false);
  displayMove(session, null);
  showSize(null);
  bridge.showSyncNotice("");
  show("previousCopyBtn", Boolean(uid && profiles.recovery()));
  byId("cloudSyncNowBtn").disabled = false;
  byId("upgradeStagingBtn").disabled = false;
  return session;
}

function live(s) {
  return s && s === session && profiles.uid === s.uid &&
    auth.currentUser?.uid === s.uid && profiles.current();
}

function summarize(data) {
  const count = (n, label, plural = label + "s") => n + " " + (n === 1 ? label : plural);
  return [count(data.favorites.length, "favorite"), count(data.setlists.length, "songlist"),
    count(data.history.length, "history entry", "history entries"),
    count(Object.keys(data.notes).length, "note")].join(", ");
}

function compareCopies(device, cloud) {
  const groups = { favorites: "favorites", setlists: "songlists", notes: "notes",
    history: "history", customTags: "tags", dontSing: "Don’t Sing flags",
    transpositions: "transpositions", manualKeys: "keys", startNotes: "start notes" };
  const changed = new Set(Object.keys(device)
    .filter(field => !equal(device[field], cloud[field]))
    .map(field => groups[field] || "settings"));
  const summary = changed.size ? "Differences in " + [...changed].join(", ") + ". " : "";
  return "Device · " + summarize(device) + "\nCloud · " + summarize(cloud) +
    "\n\n" + summary + "Export both to compare details. Choosing one replaces the whole library.";
}

function download(data, label) {
  const file = { app: "pftl-song-leader", version: 2, exportedAt: new Date().toISOString(), data };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: "application/json" }));
  link.download = "song-leader-" + label + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function reviewCopies(s, review) {
  const { remote, reason } = review;
  const hasCloud = Boolean(remote.data);
  if (remote.status === "deleted" && profiles.checkpoint()?.paused !== "deleted") {
    profiles.saveCheckpoint({ paused: "deleted" });
  }
  const descriptions = {
    conflict: "Both copies changed the same record.",
    first: "These libraries have no shared sync history.",
    changed: "The cloud changed again. Review the new copy before choosing.",
    deleted: "Cloud data was deleted. Your device copy remains here.",
    missing: "The previous cloud copy is missing.",
    generation: "The cloud library was replaced or restarted.",
    reset: "This device was reset.",
    deleting: "Deletion was not confirmed. Retry Delete Cloud Data or restore the cloud copy.",
    interrupted: "Sync was interrupted. Check both copies before choosing.",
  };
  s.review = review;
  status((descriptions[reason] || "Review both libraries.") + " Automatic sync is paused.",
    reason === "deleted" ? "Cloud backup is off." : "Sync paused. Review your copies.");
  byId("cloudComparison").textContent = hasCloud ?
    compareCopies(bridge.getBackupPayload().data, remote.data) :
    "Enable backup again only if you want to upload this device’s library.";
  show("exportRemoteBtn", hasCloud);
  show("useRemoteBtn", hasCloud);
  show("useDeviceBtn", hasCloud &&
    (!profiles.checkpoint()?.paused || reason === "interrupted") && reason !== "generation");
  show("resumeCloudBtn", !hasCloud);
  show("cloudReview", true);
}

function schedule(s, delay = 4000) {
  if (!live(s) || profiles.checkpoint()?.paused || s.review || s.pendingMove) return;
  clearTimeout(s.timer);
  if (s.busy) {
    s.pending = true;
    return;
  }
  s.timer = setTimeout(() => synchronize(s), delay);
}

async function synchronize(s, action = "sync") {
  if (!live(s)) return;
  if (s.busy) {
    if (action === "sync") s.pending = true;
    return;
  }
  if (bridge.inService() && action !== "delete") {
    s.deferred = true;
    status("Sync will check again after the service.", "Sync pending until the service ends.");
    return;
  }

  clearTimeout(s.timer);
  s.busy = true;
  s.pending = false;
  byId("cloudSyncNowBtn").disabled = true;
  byId("upgradeStagingBtn").disabled = true;
  show("cloudReview", false);
  status(action === "delete" ? "Deleting the cloud library…" : "Checking the cloud library…");
  let checkpoint, marked = false;
  try {
    checkpoint = profiles.checkpoint();
    const local = action === "delete" ? null : snapshot();
    const expected = action === "sync" ? null : s.review?.remote;
    if (action === "cloud" || action === "local") {
      if (!expected?.data) throw new Error("Refresh required");
      // Keep the displaced library before replacing either copy.
      profiles.saveRecovery(action === "cloud" ? local : expected.data);
      show("previousCopyBtn", true);
    }
    const freshEpoch = newEpoch();
    const ref = doc(db, "users", s.uid, "backups", "v3");
    const previous = doc(db, "users", s.uid, "backups", "main");
    let deletionTarget = checkpoint?.target;

    const result = await runWithRetry(markWriting => runTransaction(db, async tx => {
      if (!live(s)) throw new Error("Account changed");
      const snap = await tx.get(ref);
      if (!live(s)) throw new Error("Account changed");
      // Re-evaluate both the read source and retirement on each SDK replay.
      // Never fall back after an error or when v3 holds a deletion marker.
      let raw = snap.exists() ? snap.data() : null;
      let retireLegacy = false;
      if (raw && raw.version !== 3) throw new Error("Unsupported backup on the new path");
      if (!snap.exists()) {
        const legacy = await tx.get(previous);
        if (!live(s)) throw new Error("Account changed");
        if (legacy.exists()) {
          raw = legacy.data();
          if (raw.version === 3 && typeof firebaseConfig !== "undefined" &&
              ["song-leader-staging", "demo-song-leader"].includes(firebaseConfig?.projectId)) {
            window.SongLeaderPlan.read(raw, false);
            if (typeof raw.updatedAt?.isEqual !== "function") throw new Error("Unsupported backup time");
            if (action !== "move" || !s.pendingMove || !raw.updatedAt.isEqual(s.pendingMove.updatedAt)
                || !equal(raw, s.pendingMove)) return { pendingMove: raw };
            // Preserve the exact reviewed envelope, including the server time.
            // Re-read both documents on every retry. Never merge in this write.
            markWriting();
            tx.set(ref, raw);
            tx.delete(previous);
            return { moved: true };
          }
          if (raw.version !== 2) throw new Error("Unsupported backup on the old path");
          retireLegacy = true;
        }
      }
      if (action === "move") return { changed: true };
      if (action === "delete") {
        // A replay must never delete a library re-enabled on another device.
        const target = raw?.epoch || (raw ? "legacy" : "absent");
        if (!deletionTarget) {
          deletionTarget = target;
          profiles.saveCheckpoint({ paused: "deleting", target });
        }
        if (deletionTarget !== target && raw?.status !== "deleted") {
          throw new Error("Library changed during deletion");
        }
      }
      s.legacy = null;
      show("exportLegacyBtn", false);
      const plan = decide({ raw, checkpoint, local, action, expected, freshEpoch });
      // Only offer a validated, same-account snapshot on a failed upgrade.
      if (raw?.version === 2 && plan.write?.status === "active") {
        s.legacy = normalize(raw.data, defaults);
      }
      if (plan.write) {
        const size = window.SongLeaderSize.measure(s.uid, plan.write);
        if (size.blocked) throw Object.assign(new Error("Backup too large"), { size });
        // Persist an idempotent fence before a possible server write. If the
        // tab closes before acknowledgement, never assume which copy won.
        if (action !== "delete" && !marked) {
          profiles.saveCheckpoint({ paused: "interrupted", epoch: plan.write.epoch });
          marked = true;
        }
        markWriting();
        tx.set(ref, { ...plan.write, updatedAt: serverTimestamp() });
        if (retireLegacy) tx.delete(previous);
      }
      return plan;
    }));
    if (!live(s)) return;
    s.review = null;
    showSize(null);
    displayMove(s, result.pendingMove || null);
    if (result.pendingMove) return;
    if (result.changed) {
      status("The test backup changed on another device. Use Sync Now to check the latest copy.",
        "Check the latest test backup.");
      return;
    }
    if (result.moved) {
      status("Test backup upgraded. Checking the new location…");
      queueMicrotask(() => synchronize(s));
      return;
    }
    if (marked && !result.write) profiles.saveCheckpoint(checkpoint);
    if (result.deleted) {
      profiles.saveCheckpoint({ paused: "deleted" });
      status("Cloud library deleted. Automatic backup is off. Sync Now lets you review re-enrollment.", "Cloud backup is off.");
      return;
    }
    if (result.review) return reviewCopies(s, result.review);
    if (result.empty) {
      status("Ready. Your first change will start a cloud backup.", "");
      return;
    }

    const { epoch, revision } = result.write || result;
    const next = { epoch, revision, base: result.data };
    const current = snapshot();
    const edited = !equal(local, current);
    const rebased = edited ? merge(local, current, result.data) : { data: result.data };
    if (!rebased.data) {
      profiles.saveCheckpoint({ ...next, deferred: local });
      return reviewCopies(s, { reason: "conflict",
        remote: { status: "active", epoch, revision, data: result.data } });
    }
    // Preserve live changes made while waiting for the network, including
    // changes to nested records. Never rerender a service in progress.
    if (!equal(current, rebased.data)) {
      if (bridge.inService()) {
        profiles.saveCheckpoint({ ...next, deferred: local });
        s.deferred = true;
        status("Cloud checked. Finish the service to refresh this device.", "Cloud changes waiting.");
        return;
      }
      await bridge.applyCloudData(rebased.data, next);
    } else if (!equal(next, checkpoint)) {
      profiles.saveCheckpoint(next);
    }
    if (!live(s)) return;
    if (edited && !equal(rebased.data, result.data)) s.pending = true;
    const size = window.SongLeaderSize.measure(s.uid, {
      app: "pftl-song-leader", version: 3, epoch, revision, status: "active", data: result.data,
    });
    showSize(size);
    status(s.pending ? "New changes waiting to sync." : "Up to date. Cloud revision " + revision + ".",
      s.pending ? "Changes waiting to sync." : size.warning ? "Large backup. Keep an export." : "");
  } catch (err) {
    if (!live(s)) return;
    if (s.review) show("cloudReview", true);
    if (s.legacy) show("exportLegacyBtn", true);
    // A definitive refusal differs from a lost acknowledgment. Preserve the
    // original ancestor on refusal, keep the interrupted fence on uncertainty.
    if (marked && (err.code === "permission-denied" || err.size?.blocked)) {
      try { profiles.saveCheckpoint(checkpoint); }
      catch { /* Leave the durable interrupted marker in place. */ }
    }
    if (action === "delete") {
      status(err.message === "Library changed during deletion" ?
        "Deletion canceled. The cloud library was replaced. Use Sync Now to review it." :
        "Deletion not confirmed. Automatic backup is paused. Reconnect and retry Delete Cloud Data.",
        "Cloud deletion unconfirmed.");
    } else if (err.size?.blocked) {
      showSize(err.size);
      status("Backup is too large to sync. Export your library before shortening notes or history. The cloud copy is unchanged.",
        "Backup too large. Export your edits.");
    } else if (err.code === "permission-denied") {
      status("Sync was refused. Export your device copy. Reopen the latest version online, check the signed-in account and try Sync Now." +
        (s.legacy ? " You can also export the original cloud backup below." : ""),
        "Sync refused. Check for an update.");
    } else if (/^Invalid or unsupported library|^Unsupported backup/.test(err.message)) {
      status("Unrecognized backup data. Sync stopped. Export your device copy before seeking help.", "Unrecognized backup. Sync stopped.");
    } else {
      status("Sync incomplete. Your device copy is still here. Check storage and connectivity, then use Sync Now.", "Sync incomplete. Your edits are local.");
    }
  } finally {
    if (s === session) {
      s.busy = false;
      byId("cloudSyncNowBtn").disabled = false;
      byId("upgradeStagingBtn").disabled = false;
      if (s.pending) schedule(s);
    }
  }
}

function choose(action, prompt) {
  const s = session;
  if (live(s) && !s.busy && s.review && confirm(prompt)) synchronize(s, action);
}
byId("useRemoteBtn").onclick = () => choose("cloud", "Replace this device’s library with the reviewed cloud copy? The previous copy will be available for export until your next choice or local reset.");
byId("useDeviceBtn").onclick = () => choose("local", "Replace the reviewed cloud library with this device’s entire copy? The previous cloud copy will be saved on this device until your next choice or local reset.");
byId("resumeCloudBtn").onclick = () => choose("resume", "Turn on cloud backup again and upload this device’s library?");
byId("exportRemoteBtn").onclick = () => {
  if (live(session) && session.review?.remote.data) download(session.review.remote.data, "cloud");
};
byId("exportLegacyBtn").onclick = () => {
  if (live(session) && session.legacy) download(session.legacy, "before-upgrade");
};
byId("previousCopyBtn").onclick = () => {
  if (live(session) && profiles.recovery()) download(profiles.recovery(), "previous");
};
byId("cloudSyncNowBtn").onclick = () => synchronize(session);
byId("upgradeStagingBtn").onclick = () => {
  const s = session;
  if (!live(s) || s.busy || !s.pendingMove) return;
  const kind = s.pendingMove.status === "deleted" ? "deletion marker" : "backup";
  if (confirm("Move the test " + kind + " at revision " + s.pendingMove.revision +
      " to the new location? Older app versions will lose cloud access. Updated devices can sync again.")) {
    synchronize(s, "move");
  }
};
byId("cloudDeleteBtn").onclick = () => {
  if (!live(session) || session.pendingMove) return;
  const previous = profiles.checkpoint();
  const reviewed = session.review?.remote;
  let target = previous?.target || previous?.epoch;
  const replacement = target && reviewed?.epoch && target !== reviewed.epoch;
  if (!confirm(replacement ?
      "This is a replacement cloud library. Delete this new library too? Device copies stay intact." :
      "Delete your cloud library and stop automatic backup? Copies on devices stay intact. A deletion marker prevents stale uploads.")) return;
  if (reviewed) target = reviewed.epoch || reviewed.status;
  const s = startSession(profiles.uid);
  try {
    profiles.saveCheckpoint({ paused: "deleting", target });
    synchronize(s, "delete");
  } catch {
    status("Could not save the pause. No deletion was requested. Check device storage and retry.", "Cloud deletion unconfirmed.");
  }
};

window.SongLeaderCloud = {
  notifyDataChanged() {
    if (live(session) && !session.review && !session.pendingMove && !profiles.checkpoint()?.paused) {
      bridge.showSyncNotice(navigator.onLine ? "Changes waiting to sync." : "Offline. Changes on this device only.");
    }
    schedule(session);
  },
  afterService() {
    const s = session;
    if (live(s) && s.deferred && !bridge.inService()) {
      s.deferred = false;
      synchronize(s);
    }
  },
  onLocalReset() {
    if (!profiles.uid) return;
    startSession(profiles.uid);
    status("Automatic sync paused after reset. Use Sync Now to review your cloud library.", "Cloud sync paused after reset.");
  },
};
window.addEventListener("online", () => schedule(session, 0));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) schedule(session, 500);
});

const dialog = byId("guestLibraryDialog");
byId("guestExportBtn").onclick = () => byId("exportBackupBtn").click();
function askAboutGuest(user, guest) {
  byId("guestLibrarySummary").textContent = "Signing in as " + (user.email || "a Google user") +
    ". Guest library on this device · " + summarize(guest) + ".";
  dialog.returnValue = "cancel";
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), { once: true });
    dialog.showModal();
  });
}

async function leaveAccount() {
  startSession(null);
  try {
    await signOut(auth);
  } catch {
    notice("Sign-out failed. Reopen online and retry before sharing this device.");
    show("leaveOfflineBtn", Boolean(profiles.uid));
  }
}
byId("cloudSignOutBtn").onclick = leaveAccount;
byId("cloudSignInBtn").onclick = async () => {
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (err.code === "auth/popup-closed-by-user") return;
    if (err.code === "auth/popup-blocked" && document.documentElement.dataset.review) {
      notice("Open the test link directly in Chrome or Safari and allow pop-ups for this site. Then try Sign in with Google again.");
      return;
    }
    if (err.code === "auth/popup-blocked") {
      try {
        await signInWithRedirect(auth, provider);
        return;
      } catch { /* Offer recovery in the same place as a failed popup. */ }
    }
    notice("Sign-in failed. Reconnect and retry, or allow the Google sign-in window.");
  }
};

if (!auth) {
  notice(document.documentElement.dataset.review
    ? "Open your original phone test link online in this browser to enable staging sign-in."
    : "Cloud sync is disabled in this review build. Local libraries and file export are available.");
  if (profiles.uid) bridge.showSyncNotice("Local copy only. Sync disabled.");
} else onAuthStateChanged(auth, async user => {
  const event = ++authEvent;
  startSession(null);
  if (dialog.open) dialog.close("cancel");
  const uid = user?.uid || null;
  try {
    const pending = profiles.pendingSignOut();
    if (pending && pending === uid) {
      notice("Finishing sign-out…");
      return leaveAccount();
    }
    if (pending) profiles.clearSignOut();
    if (uid !== profiles.uid) {
      let move = false, reviewed;
      if (uid && !profiles.uid && !profiles.hasProfile(uid)) {
        const guest = bridge.getBackupPayload().data;
        if (!equal(guest, defaults)) {
          reviewed = profiles.guestSnapshot(bridge.guestKeys);
          const choice = await askAboutGuest(user, guest);
          if (event !== authEvent || auth.currentUser?.uid !== uid) return;
          if (!["move", "separate"].includes(choice)) return leaveAccount();
          move = choice === "move";
        }
      }
      profiles.activate(uid, move ? bridge.guestKeys : [], move ? reviewed : undefined);
      return;
    }
    show("leaveOfflineBtn", false);
    show("cloudIntro", !uid);
    show("cloudSignedInBox", Boolean(uid));
    show("cloudSignedOutBox", !uid);
    notice("");
    if (!uid) return;
    byId("cloudAccountLabel").textContent = "Signed in as " + (user.email || "a Google user");
    if (!profiles.current()) {
      status("Sync is unavailable until this device’s storage is ready.", "Sync paused. Check storage.");
      return;
    }
    synchronize(startSession(uid));
  } catch (err) {
    if (err.message === "Guest library changed") {
      location.reload();
      return;
    }
    if (profiles.uid && profiles.uid !== uid) {
      try { profiles.activate(null); return; } catch { /* Keep the warning visible. */ }
    }
    notice("Account change could not finish. Sync stopped. Check browser storage and reload.");
  }
}, () => {
  startSession(null);
  show("leaveOfflineBtn", Boolean(profiles.uid));
  notice("Cannot verify your account. Reopen online to retry.");
  bridge.showSyncNotice("Account unavailable. Reopen online.");
});
