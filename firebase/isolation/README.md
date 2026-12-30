# PR 46 · separating the old and new cloud paths

**Emulator-only design.** This directory provides an alternate policy and transaction helpers for review. It does not change the deployed service, the draft app or the active staging policy. Do not publish these files as a standalone production ruleset. Production changes and a merge require owner approval.

## Why change the path

The v64 sign-in adapter requests `users/{uid}/backups/main`. A same-path v3 release lets that adapter pass an active library to an unscoped restore bridge or report a successful restore for an empty deletion marker. The current draft checks ownership correctly but clients signed into the same account have the same owner privileges.

## Proposed transaction

Read `users/{uid}/backups/v3` first. When it exists, use the v3 planner directly. Only a confirmed missing document permits a read of `main`. Never fall back after an error, a deletion marker or a rejected transaction.

| Starting state | Client decision | Server invariant |
|---|---|---|
| Neither document exists | A clean sync leaves both absent. An edit starts revision 1. | New writes target v3 only. |
| Only main holds a recognized v2 record | Validate and normalize. Review conflicting device data before any replacement. Create revision 1 and retire main in one transaction. | The owner must create a valid v3 record and delete main in the same commit. Failure preserves the old record. |
| v2 owner explicitly deletes | Create a metadata-only v3 marker at revision 1 and retire main atomically. | A standalone legacy delete is denied. |
| Only v3 exists | Read only v3. Retain revision, generation, conflict and deletion checks. | Old main reads and every legacy write fail. Physical deletion of v3 is denied. |
| Unknown source envelope or both documents present | Stop migration and preserve both records for review. | An invalid source cannot be retired by this policy. If both paths exist, the policy denies both reads and prevents changes to either document. An existing v3 read checks that main is absent. |

The policy pairs `!existsAfter(legacy())` on v3 writes with a main deletion check requiring an absent v3 before the transaction and a new v3 revision 1 afterward. The v3 create rule independently validates the full record envelope, allowed fields and settings, and server timestamp. Only the authenticated owner can use either path. Collection listing is denied. The rules cannot prove that an owner chose the right copy, confirm a user gesture or validate all nested data. The app remains responsible for approval, normalization and preserving the displaced copy.

## Reproduce

Use the PR checkout containing these tests and a separate copy of the [v64 baseline](https://github.com/senordunda/SongLeader/commit/4058b62c8aba64dab5aa981fca92ee34e9de6be1). Set `CANDIDATE`, `V64`, `ISOLATION` and `FIRESTORE_JAR` to the absolute paths of those two roots, this directory and the official Firestore emulator 1.19.8 JAR. The rehearsal used Node 24, JDK 21 and Web SDK 10.14.1. It requires no Firebase login.

Start the emulator in a dedicated terminal.

```sh
cd "$CANDIDATE/firebase"
npm ci --ignore-scripts
java -jar "$FIRESTORE_JAR" --host 127.0.0.1 --port 18091 --project_id demo-song-leader-isolation --single_project_mode --single_project_mode_error --rules "$ISOLATION/isolation.rules"
```

After startup run the following command in another terminal with the same paths set.

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:18091 node "$ISOLATION/rehearse.cjs" "$CANDIDATE" "$V64"
```

The script replaces only this disposable emulator's policy during the freeze test. Stop the emulator afterward. The script uses the draft planner, merger and SDK, synthetic test identities and an extracted copy of the old sign-in coordinator. It omits the v64 Firebase initializer. It supplies server reads, an empty browser fixture and a recording restore callback.

## Test the browser client locally

[client.patch](client.patch) applies the proposed transaction to the browser coordinator in a temporary copy of the draft. A guard restricts this copy to the demo project and both local emulators. The ordinary phone preview still uses main. The runner verifies pinned Firebase SDK and emulator downloads, blocks external browser requests, ignores live configuration and starts disposable emulators on loopback ports 19099 and 18080. It requires Git, Node 24, Java 21, Python 3.10+ and Playwright. Run from a clean checkout with a virtual environment. Set CHROME to a local Chromium executable to use it instead of the Playwright download.

```sh
cd "$ISOLATION"
npm install --prefix "$ISOLATION" --no-save --package-lock=false --ignore-scripts firebase-tools@14.27.0
python -m pip install playwright==1.62.0
python -m playwright install chromium
python run.py "$CANDIDATE"
```

The Web SDK uses the Auth emulator to create two disposable identities. The test migrates a v2 fixture, denies the old read and restores the new library on a second browser. It simulates a duplicate left by a privileged process. Both a new browser and an existing one must refuse that state without applying data or advancing the checkpoint. The test then removes only its injected duplicate with a last-update precondition. It exercises synchronization, note conflicts, stale choices, deletion, re-enrollment, account switching and cleanup. Service workers are disabled in this test. A physical Google sign-in and installed app remain separate checks.

## Preserve v3 records created on the old path

[preserve-fixtures.cjs](preserve-fixtures.cjs) uses generated accounts, synthetic backups and an isolated deny-all policy. It accepts no live project, source path or user ID. Start another disposable emulator with the pinned JAR, for example the file in `.cache` after the browser test.

```sh
java -jar "$FIRESTORE_JAR" --host 127.0.0.1 --port 18092 --project_id demo-song-leader-preservation --single_project_mode --single_project_mode_error --rules "$ISOLATION/frozen.rules"
```

Run the following in a second terminal, then stop this emulator.

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:18092 node "$ISOLATION/preserve-fixtures.cjs" "$CANDIDATE"
```

The test confirms that clients cannot read, write or delete either path before the synthetic move. A test-only privileged transaction compares both paths with a known inventory. It copies the original fields and retires the source together. The test verifies the entire result including the revision, epoch, original timestamp, library and absence of payload on deletion markers. A retry after a lost acknowledgement checks exact equality. Missing, duplicated, changed or invalid inputs stop the move. The test covers preservation of stored fields, not server-assigned document creation or update times. It provides no live migration command.

## Results and cost

The December 30, 2026 run used the [v66 application source](https://github.com/senordunda/SongLeader/commit/657d0277babe3f739f397f396f88f6b94f565a32). [Results](results.txt) include the tested rule and coordinator digests. All ten policy groups and five preservation groups passed, as did the independent browser exercise with the Web SDK. The first trial stopped during cleanup of the injected duplicate. The corrected harness uses the emulator commit endpoint with an update-time precondition and passed from a fresh start.

The observed client read one v3 document and then one legacy document during first migration. It staged one creation and one removal together. A clean sync requested only v3 and left its contents and update time unchanged. These are SDK requests. Existing v3 reads now include a rule check for a surviving legacy document. That lookup, the other rule checks, retries and any applicable billing must be measured separately in staging. The draft size estimator still uses the two-byte longer main path, so it errs slightly high for this experiment.

## Before adopting the proposal

- Review how to move any existing same-path v3 library or marker before granting access on the new path. Stop on ambiguity. Verify an independent recovery point, preserve all original fields, compare both paths after any approved move and keep both inaccessible while reconciling an unexpected state. Do not discard markers.
- Review and integrate the browser change and rules together in a separate staging trial. Preserve the session checks, review, recovery and size protections. If another device migrates between the first two reads, the second read may be denied. Preserve the local copy and restart the check at v3.
- Exercise cached and updated clients together, including offline cold starts and shared-device sign-out. The old app can still read v2 before migration. Afterward it reports a sync error and needs an update. Existing offline copies remain on the device.
- Preserve unrelated rules and account for privileged writers. Rehearse a freeze of both paths and recovery with a compatible client. Never restore the old writable adapter. Production remains subject to owner approval.
