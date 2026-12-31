// Song Leader build 72
// Pure transaction decisions. Firestore can replay a transaction after a
// concurrent edit. This calculation never mutates storage or UI.
(() => {
  "use strict";
  const { normalize, equal, merge } = window.SongLeaderMerge;
  const app = "pftl-song-leader";
  const defaults = {
    favorites: [], customTags: {}, dontSing: {}, notes: {}, transpositions: {},
    manualKeys: {}, startNotes: {}, startNoteDisplay: "solfege", keepAwake: true,
    setlists: [], history: [], showSupplement: false, darkMode: false, readability: "small", uiLanguage: "en",
    bibleVersion: "KJV", primaryHymnal: "pftl", multiBookMode: false, enabledHymnals: ["pftl"],
    worshipElementsEnabled: false, customSongRoles: [], hiddenDefaultRoles: [],
    hideSearchFooter: false, hideDontSing: false, hideTopicFilters: false,
    quickBuildTemplate: ["Opening", "Lord's Supper", "Before Sermon", "Invitation", "Closing"],
  };

  function read(raw, deleting) {
    if (raw === null) return { revision: 0, epoch: null, status: "absent" };
    const legacy = raw.version === 2;
    const meta = ["app", "version", "updatedAt"];
    if (!legacy) meta.push("status", "epoch", "revision");
    if (legacy || raw.status !== "deleted") meta.push("data");
    if (raw.app !== app || !equal(meta.sort(), Object.keys(raw).sort()) ||
        (legacy ? typeof raw.updatedAt !== "string" :
          raw.version !== 3 || !["deleted", "active"].includes(raw.status) ||
          !Number.isSafeInteger(raw.revision) || raw.revision < 1 ||
          typeof raw.epoch !== "string" || !/^[a-f0-9]{32}$/.test(raw.epoch))) {
      throw new Error("Unsupported backup format. Both copies were left unchanged.");
    }
    const remote = legacy ? { revision: 0, epoch: null, status: "legacy" } :
      { revision: raw.revision, epoch: raw.epoch, status: raw.status };
    if (raw.status !== "deleted" && !deleting) {
      remote.data = normalize(raw.data, legacy ? defaults : {});
    }
    return remote;
  }

  // A newer review can change the displayed reason from "generation" to
  // "changed". Check lineage independently before offering or honoring a
  // whole-device replacement, just as we do for automatic reconciliation.
  function sameGeneration(checkpoint, remote) {
    return remote.status === "active" && remote.epoch === checkpoint.epoch &&
      Number.isSafeInteger(checkpoint.revision) && checkpoint.revision >= 1 &&
      (remote.revision > checkpoint.revision ||
        (remote.revision === checkpoint.revision &&
          equal(remote.data, { uiLanguage: defaults.uiLanguage, ...checkpoint.base })));
  }

  function decide({ raw, checkpoint, local, action, expected, freshEpoch }) {
    const remote = read(raw, action === "delete");
    const { revision, epoch, status } = remote;
    const review = reason => ({ review: { reason, remote } });
    if (expected && action !== "delete" && !equal(remote, expected)) return review("changed");
    const write = (next, data) => ({
      app, version: 3, status: next, revision: revision + 1,
      epoch: next === "active" && status === "active" ? epoch : freshEpoch,
      ...(data ? { data } : {}),
    });

    if (action === "delete") {
      if (status === "deleted") return { deleted: true };
      return { deleted: true, write: write("deleted") };
    }

    local = normalize(local);

    // A deletion marker always wins over background work, even if this
    // device was offline for both deletion and subsequent re-enrollment.
    if (action === "resume") {
      if (!expected || !["absent", "deleted"].includes(status)) return review("changed");
      return { data: local, write: write("active", local) };
    }
    if (status === "deleted") return review("deleted");
    // If the device saw a deletion, never publish its old library into a
    // replacement generation. Accept only an explicit restore that passed
    // the exact reviewed-record check above, including epoch and revision.
    if (status === "active" && checkpoint?.paused === "deleted" &&
        !(action === "cloud" && expected)) return review("generation");
    if (status === "absent") {
      if (checkpoint) return review("missing");
      if (equal(local, defaults)) return { empty: true };
      return { data: local, write: write("active", local) };
    }
    let data;
    if (action === "cloud" && expected) data = remote.data;
    else if (checkpoint?.paused === "interrupted") {
      if (epoch !== checkpoint.epoch) return review("generation");
      if (!equal(local, remote.data) && !(action === "local" && expected)) return review("interrupted");
      data = local;
    }
    else if (checkpoint?.paused) return review(checkpoint.paused);
    else if (checkpoint && !sameGeneration(checkpoint, remote)) return review("generation");
    else if (action === "local" && expected) data = local;
    else if (!checkpoint) {
      // No common ancestor. The user must explicitly approve a divergent
      // import, even if the two copies have plausible device timestamps.
      if (!equal(local, defaults) && !equal(local, remote.data)) return review("first");
      data = remote.data;
    } else {
      // The server committed while a service was in progress. The displayed
      // library still descends from the submitted snapshot until we rebase it.
      const result = merge(checkpoint.deferred ?? checkpoint.base, local, remote.data);
      if (result.conflicts.length) return review("conflict");
      data = result.data;
    }
    if (status === "legacy" || !equal(data, remote.data)) {
      return { data, write: write("active", data) };
    }
    return { data, revision, epoch };
  }

  // The UI can authorize only an identified, active generation. A marker,
  // missing copy or an old unversioned pending delete requires a fresh read.
  function deletionTarget(checkpoint, reviewed) {
    if (reviewed && reviewed.status !== "active") return null;
    const source = reviewed || (checkpoint?.paused === "deleting" ? checkpoint.target :
      checkpoint?.paused ? null : checkpoint);
    if (!/^[a-f0-9]{32}$/.test(source?.epoch) ||
        !Number.isSafeInteger(source.revision) || source.revision < 1) return null;
    return { epoch: source.epoch, revision: source.revision };
  }

  // Rules may reject a stale revision before Firestore reports a transaction
  // precondition failure. Retry a denied write once from a new server read.
  // A rejected read or a second denial must surface to the user.
  async function runWithRetry(runOnce) {
    let writing = false;
    try {
      return await runOnce(() => { writing = true; });
    } catch (err) {
      if (!writing || err.code !== "permission-denied") throw err;
      return runOnce(() => {});
    }
  }

  window.SongLeaderPlan = Object.freeze({ read, decide, defaults, runWithRetry, deletionTarget, sameGeneration });
})();
