# PR 46 · separating the old and new cloud paths

**Staging only.** The v67 coordinator and [strict candidate](../firestore.rules) use distinct paths. A second policy supports the earlier phone preview. Neither is a production deployment. Keep PR 46 in draft until the owner approves release.

## Why change the path

The v64 sign-in adapter requests `users/{uid}/backups/main`. A same-path v3 release lets that adapter pass an active library to an unscoped restore bridge or report a successful restore for an empty deletion marker. The current draft checks ownership correctly but clients signed into the same account have the same owner privileges.

## Integrated transaction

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
java -jar "$FIRESTORE_JAR" --host 127.0.0.1 --port 18091 --project_id demo-song-leader-isolation --single_project_mode --single_project_mode_error --rules "$CANDIDATE/firebase/firestore.rules"
```

After startup run the following command in another terminal with the same paths set.

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:18091 node "$ISOLATION/rehearse.cjs" "$CANDIDATE" "$V64"
```

The script replaces only this disposable emulator's policy during the freeze test. Stop the emulator afterward. The script uses the draft planner, merger and SDK, synthetic test identities and an extracted copy of the old sign-in coordinator. It omits the v64 Firebase initializer. It supplies server reads, an empty browser fixture and a recording restore callback.

## Test the browser client locally

The test copies the current application without altering its coordinator. It supplies a demo-only target through the local browser harness. The runner verifies pinned Firebase SDK and emulator downloads, blocks external browser requests, ignores live configuration and starts disposable emulators on loopback ports 19099 and 18080. Use Node 24, Java 21, Python 3.10+ and Playwright. Run from a clean checkout with a virtual environment. Set CHROME to a local Chromium executable to use it instead of the Playwright download.

```sh
cd "$ISOLATION"
npm install --prefix "$ISOLATION" --no-save --package-lock=false --ignore-scripts firebase-tools@14.27.0
python -m pip install playwright==1.62.0
python -m playwright install chromium
python run.py "$CANDIDATE"
python run.py "$CANDIDATE" --transition
```

The Web SDK uses the Auth emulator to create four disposable identities per run. The test migrates a v2 fixture, denies the old read and restores the new library on a second browser. It simulates a duplicate left by a privileged process. Both a new browser and an existing one must refuse that state without applying data or advancing the checkpoint. The test then removes only its injected duplicate with a last-update precondition. It exercises synchronization, note conflicts, stale choices, deletion, re-enrollment, account switching and cleanup. Service workers are disabled in this test. Physical Google sign-in and installed app checks are separate.

## Temporary phone preview transition

Earlier staging builds wrote v3 documents to main. The strict test verifies that these libraries and markers stay inaccessible. For the second run, [staging.py](staging.py) adds a limited exception for the staging and demo token audiences. Inspect the generated policy with `python staging.py`. It contains no deployment command.

- An owner may read a valid v3 library or marker at main only while the separate v3 document is absent. As before, an old client signed in to the same staging account may also read it until the move. No older app can update main under this policy.
- The app shows the revision and asks for an explicit upgrade. An active cloud copy can be exported first. A fresh transaction checks the reviewed contents again. The paired create and delete must preserve every stored field including the original timestamp, epoch and revision. The new document has its own Firestore creation and update times.
- Tests reject cross-owner reads, unpaired operations, time, epoch, revision and payload changes. They also verify the app requires a fresh decision after a change, skips a second device’s stale request and keeps a moved deletion marker paused. Rules enforce ownership and equality. Only the client can request consent.
- Keep the exception temporary. Before retiring it, account for every remaining old-path staging library and marker. Unknown, malformed or duplicated records must stay untouched until reviewed. Do not apply the staging exception to production.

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

See [the v67 test record](results.txt) for fingerprints, independent SDK runs, policy checks and preservation results. The integration replaces the earlier client patch and proposal rules. Their [historical copy](https://github.com/senordunda/SongLeader/tree/9e5db1a136681d3658fb4905b8e1e37f968c5736/firebase/isolation) remains in Git history.

The observed client read one v3 document and then one legacy document during first migration. It staged one creation and one removal together. A clean sync requested only v3 and left its contents and update time unchanged. These are SDK requests. Existing v3 reads now include a rule check for a surviving legacy document. That lookup, the other rule checks, retries and any applicable billing must be measured separately in staging. The size estimator uses the shorter v3 path.

## Before release

- Review how to move any existing same-path v3 library or marker before granting access on the new path. Stop on ambiguity. Verify an independent recovery point, preserve all original fields, compare both paths after any approved move and keep both inaccessible while reconciling an unexpected state. Do not discard markers.
- Verify the matching browser build and effective rules. Preserve the session checks, review, recovery and size protections. If another device migrates between the first two reads, the second read may be denied. Preserve the local copy and restart the check at v3.
- Exercise cached and updated clients together, including offline cold starts and shared-device sign-out. The old app can still read v2 before migration. Afterward it reports a sync error and needs an update. Existing offline copies remain on the device.
- Preserve unrelated rules and account for privileged writers. Rehearse a freeze of both paths and recovery with a compatible client. Never restore the old writable adapter. Production remains subject to owner approval.
