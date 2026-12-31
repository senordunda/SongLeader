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

import { stagingConfig } from "./cloud-target.js?v=71";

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
  refreshActions(s);
  show("exportLegacyBtn", Boolean(raw?.data));
  if (raw) {
    const kind = raw.status === "deleted" ? "deletion marker" : "backup";
    status("Found a test " + kind + " at revision " + raw.revision +
      ". Automatic sync is paused. Choose Upgrade test backup to move it without changing its contents.",
      "Test backup upgrade available in Settings.");
  }
}

function refreshActions(s) {
  const active = Boolean(s && s === session && s.uid === profiles.uid);
  const pending = active && profiles.pendingRecovery();
  show("previousCopyBtn", Boolean(active && profiles.recovery()));
  show("pendingCopyBtn", Boolean(pending));
  show("clearPendingBtn", Boolean(pending));
  byId("clearPendingBtn").disabled = Boolean(s?.busy);
  show("cloudDeleteBtn", Boolean(active && !s.pendingMove &&
    window.SongLeaderPlan.deletionTarget(profiles.checkpoint(), s.review?.remote)));
}

function startSession(uid) {
  clearTimeout(session?.timer);
  session = uid ? { uid, busy: false, pending: false, review: null } : null;
  show("cloudReview", false);
  displayMove(session, null);
  showSize(null);
  bridge.showSyncNotice("");
  byId("cloudSyncNowBtn").disabled = false;
  byId("cloudDeleteBtn").disabled = false;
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
    service: "Service started. Review both copies again after the service.",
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
  refreshActions(s);
  status((descriptions[reason] || "Review both libraries.") + " Automatic sync is paused.",
    reason === "deleted" ? "Cloud backup is off." : "Sync paused. Review your copies.");
  byId("cloudComparison").textContent = hasCloud ?
    compareCopies(bridge.getBackupPayload().data, remote.data) :
    "Enable backup again only if you want to upload this device’s library.";
  show("exportRemoteBtn", hasCloud);
  show("useRemoteBtn", hasCloud);
  const checkpoint = profiles.checkpoint();
  show("useDeviceBtn", hasCloud && reason !== "generation" &&
    (!checkpoint || reason === "interrupted" ||
      (!checkpoint.paused && window.SongLeaderPlan.sameGeneration(checkpoint, remote))));
  show("resumeCloudBtn", !hasCloud);
  show("cloudReview", true);
}

function schedule(s, delay = 4000) {
  if (!live(s) || s.pauseFailed || profiles.checkpoint()?.paused || s.review || s.pendingMove) return;
  clearTimeout(s.timer);
  if (s.busy) {
    s.pending = true;
    return;
  }
  s.timer = setTimeout(() => synchronize(s), delay);
}

async function synchronize(s, action = "sync") {
  if (!live(s)) return;
  if (s.pauseFailed) {
    status("No deletion was requested. Fix device storage and retry Delete Cloud Data. This tab won’t upload while you wait.",
      "Deletion did not start. Check storage.");
    return;
  }
  if (s.busy) {
    if (action === "sync") s.pending = true;
    return;
  }
  if (bridge.inService() && action !== "delete") {
    if (s.review) {
      status("Finish the service, then review both copies again.", "Sync paused for review.");
      return;
    }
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
  let checkpoint, marked = false, staged = false;
  try {
    checkpoint = profiles.checkpoint();
    const local = action === "delete" ? null : snapshot();
    const expected = action === "sync" ? null : s.review?.remote;
    if ((action === "cloud" || action === "local") && !expected?.data) {
      throw new Error("Refresh required");
    }
    const pending = profiles.pendingRecovery();
    let confirmed = false;
    const freshEpoch = newEpoch();
    const ref = doc(db, "users", s.uid, "backups", "v3");
    const previous = doc(db, "users", s.uid, "backups", "main");
    const deletionTarget = checkpoint?.target;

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
        // Bind every replay to the copy identified before confirmation.
        // Never infer permission from the transaction's newer read.
        if (raw?.status !== "deleted" && (!deletionTarget || raw?.status !== "active" ||
            deletionTarget.epoch !== raw.epoch || deletionTarget.revision !== raw.revision)) {
          throw new Error("Library changed during deletion");
        }
      }
      s.legacy = null;
      show("exportLegacyBtn", false);
      const plan = decide({ raw, checkpoint, local, action, expected, freshEpoch });
      // Lost acknowledgement: only the same generation, exact revision and
      // submitted contents establish success. Otherwise keep both exports.
      confirmed = pending && checkpoint?.paused === "interrupted" && checkpoint.replacing &&
        action === "sync" && raw?.status === "active" &&
        raw.epoch === pending.epoch && raw.revision === pending.revision &&
        equal(raw.data, pending.after);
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
          const fence = { paused: "interrupted", epoch: plan.write.epoch };
          if (action === "local") {
            profiles.prepareReplacement({ ...fence, replacing: true }, {
              before: expected.data, after: plan.write.data,
              epoch: plan.write.epoch, revision: plan.write.revision,
            });
            staged = true;
          } else {
            profiles.saveCheckpoint(fence);
          }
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
    if (confirmed || (staged && result.write)) {
      profiles.completeReplacement();
      staged = false;
    }
    if (marked && !result.write) {
      if (staged) profiles.cancelReplacement(checkpoint);
      else profiles.saveCheckpoint(checkpoint);
    }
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
    // A choice is not permission to silently apply the cloud copy later.
    // Retain the old ancestor and recovery file until a new explicit choice.
    if (action === "cloud" && (bridge.inService() || !rebased.data)) {
      s.deferred = false;
      return reviewCopies(s, { reason: bridge.inService() ? "service" : "conflict",
        remote: { status: "active", epoch, revision, data: result.data } });
    }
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
      // Save the displaced local copy in the SAME storage commit as the
      // chosen cloud copy. Read failures, aborted choices and quota errors
      // must leave the previous recovery export untouched.
      await bridge.applyCloudData(rebased.data, next, action === "cloud" ? current : undefined);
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
      try {
        if (staged) profiles.cancelReplacement(checkpoint);
        else profiles.saveCheckpoint(checkpoint);
      }
      catch { /* Leave the durable interrupted marker in place. */ }
    }
    if (action === "delete") {
      status(err.message === "Library changed during deletion" ?
        "Deletion canceled. The cloud library changed. Backup is paused. Use Sync Now to review it." :
        "Deletion not confirmed. Automatic backup is paused. Reconnect and retry Delete Cloud Data.",
        "Cloud deletion unconfirmed.");
    } else if (err.message === "Unresolved replacement") {
      status("Export the interrupted copy before discarding it. Then review your copies again.", "Interrupted copy needs review.");
    } else if (err.name === "QuotaExceededError") {
      status("Device storage is full. Export your library, free storage and use Sync Now before retrying.", "Device storage is full.");
    } else if (err.size?.blocked) {
      showSize(err.size);
      status("Backup is too large to sync. Export your library before shortening notes or history. The cloud copy is unchanged.",
        "Backup too large. Export your edits.");
    } else if (err.code === "permission-denied") {
      status("Sync was refused. Export your device copy. Reopen the latest version online, check the signed-in account and try Sync Now." +
        (s.legacy ? " You can also export the original cloud backup below." : ""),
        "Sync refused. Check for an update.");
    } else if (/^Invalid or unsupported library|^Unsupported backup/.test(err.message)) {
      status("Unrecognized backup data. Sync stopped. Export your device copy. Open Cloud deletion help below if you need to remove an unreadable backup.", "Unrecognized backup. Sync stopped.");
    } else {
      status("Sync incomplete. Your device copy is still here. Check storage and connectivity, then use Sync Now.", "Sync incomplete. Your edits are local.");
    }
  } finally {
    if (s === session) {
      s.busy = false;
      refreshActions(s);
      byId("cloudSyncNowBtn").disabled = false;
      byId("upgradeStagingBtn").disabled = false;
      if (s.pending) schedule(s);
    }
  }
}

function choose(action, prompt) {
  const s = session;
  if (live(s) && !s.busy && !s.pauseFailed && s.review && confirm(prompt)) synchronize(s, action);
}
byId("useRemoteBtn").onclick = () => choose("cloud", "Replace this device’s library with the reviewed cloud copy? The previous copy will be available for export until your next successful replacement or local reset.");
byId("useDeviceBtn").onclick = () => choose("local", "Replace the reviewed cloud library with this device’s entire copy? The previous cloud copy will be saved on this device until your next successful replacement or local reset.");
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
byId("pendingCopyBtn").onclick = () => {
  if (live(session) && profiles.pendingRecovery()) download(profiles.pendingRecovery().before, "interrupted");
};
byId("clearPendingBtn").onclick = () => {
  const s = session;
  if (!live(s) || s.busy || !profiles.pendingRecovery()) return;
  if (!confirm("Discard the interrupted recovery copy from this device? Export it first. Your current library and previous copy will stay intact.")) return;
  try {
    profiles.cancelReplacement(profiles.checkpoint());
    refreshActions(s);
  } catch {
    status("Could not discard the interrupted copy. Check browser storage.");
  }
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
  const before = session;
  if (!live(before) || before.pendingMove || before.deleting) return;
  const previous = profiles.checkpoint();
  const reviewed = session.review?.remote;
  const target = window.SongLeaderPlan.deletionTarget(previous, reviewed);
  if (!target) return;
  const replacement = reviewed && (previous?.paused || previous?.epoch !== target.epoch);
  const prompt = (replacement ? "This is a replacement cloud library. " : "") +
    "Delete cloud revision " + target.revision + " and stop automatic backup? Device copies stay intact. A deletion marker prevents stale uploads.";
  if (!confirm(prompt) || !live(before)) return;
  // Stop queued uploads even if there is no room to persist the pause. Keep
  // the reviewed target available for a retry. Never retry a deletion on a timer.
  const s = startSession(profiles.uid);
  try {
    profiles.saveCheckpoint({ paused: "deleting", target });
  } catch {
    s.pauseFailed = true;
    s.review = before.review;
    refreshActions(s);
    status("Could not save the pause. No deletion was requested. This tab has stopped uploads. Check device storage and retry before reloading.", "Cloud deletion unconfirmed.");
    return;
  }
  s.deleting = true;
  byId("cloudDeleteBtn").disabled = true;
  synchronize(s, "delete").finally(() => {
    if (s === session) {
      s.deleting = false;
      byId("cloudDeleteBtn").disabled = false;
    }
  });
};

window.SongLeaderCloud = {
  notifyDataChanged() {
    if (live(session) && !session.pauseFailed && !session.review &&
        !session.pendingMove && !profiles.checkpoint()?.paused) {
      bridge.showSyncNotice(navigator.onLine ? "Changes waiting to sync." : "Offline. Changes on this device only.");
    }
    schedule(session);
  },
  afterService() {
    const s = session;
    if (live(s) && s.deferred && !s.review && !bridge.inService()) {
      s.deferred = false;
      synchronize(s);
    }
  },
  syncInProgress() {
    return Boolean(session?.busy);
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
let guestReview = null;
function askAboutGuest(user, guest) {
  byId("guestExportBtn").onclick = () => download(guest, "guest");
  byId("guestLibrarySummary").textContent = "Signing in as " + (user.email || "a Google user") +
    ". Guest library on this device · " + summarize(guest) + ".";
  dialog.returnValue = "cancel";
  dialog.showModal();
  guestReview = new Promise(resolve => {
    dialog.addEventListener("close", () => {
      byId("guestExportBtn").onclick = null;
      guestReview = null;
      resolve(dialog.returnValue);
    }, { once: true });
  });
  return guestReview;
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
  // A dialog's close event is queued. Do not attach a new account's
  // consent handler until the previous account's close has been consumed.
  if (guestReview) {
    if (dialog.open) dialog.close("cancel");
    await guestReview;
    if (event !== authEvent) return;
  }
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
        const guest = snapshot();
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
  ++authEvent;
  if (dialog.open) dialog.close("cancel");
  startSession(null);
  show("leaveOfflineBtn", Boolean(profiles.uid));
  notice("Cannot verify your account. Reopen online to retry.");
  bridge.showSyncNotice("Account unavailable. Reopen online.");
});
