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
| Unknown source envelope or both documents present | Stop migration and preserve both records for review. | An invalid source cannot be retired by this policy. With duplicate paths, main reads and updates to either document fail. A v3-only read cannot detect a hidden duplicate. |

The policy pairs `!existsAfter(legacy())` on v3 writes with a main deletion check requiring an absent v3 before the transaction and a new v3 revision 1 afterward. The v3 create rule independently validates the full record envelope, allowed fields and settings, and server timestamp. Only the authenticated owner can use either path. Collection listing is denied. The rules cannot prove that an owner chose the right copy, confirm a user gesture or validate all nested data. The app remains responsible for approval, normalization and preserving the displaced copy.

## Reproduce

Use disposable local checkouts of the [tested draft](https://github.com/senordunda/SongLeader/commit/fab85b6d62b909c00fc957eac0091643ae5085d8) and the [v64 baseline](https://github.com/senordunda/SongLeader/commit/4058b62c8aba64dab5aa981fca92ee34e9de6be1). Set `CANDIDATE`, `V64`, `ISOLATION` and `FIRESTORE_JAR` to the absolute paths of those two roots, this directory and the official Firestore emulator 1.19.8 JAR. The rehearsal used Node 24, JDK 21 and Web SDK 10.14.1. It requires no Firebase login.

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

## Recorded result

All **nine test groups passed** on December 29, 2026. See [results.txt](results.txt) for the policy digest and checks. The old coordinator received a permission error and called no restore callback for an active, deleted or restarted v3 library. The test also held one first sync until a second client completed migration. The delayed transaction read v2, then v3 on retry. Both clients converged on the winner’s single revision. Standalone retirement, invalid successors, a failed companion write, an interrupted transaction and an emergency freeze all preserved the original records.

## Before adopting the proposal

- Integrate the path selection inside the existing Firestore transaction. Keep the live-session checks before and after each await, the interrupted-write checkpoint, legacy export on refusal, size guard, review and deletion protection. This demonstration omits the browser coordinator.
- Check for prior same-path v3 records, including markers from earlier staging runs, before changing any environment. This design deliberately refuses to migrate them. Use a separately reviewed migration or a clean disposable fixture. Never drop a marker to make migration pass.
- On a first sync, allow for a second document read, two writes during migration and additional rule-dependent lookups. Measure cost and latency in staging. If another client migrates between the two initial reads, the old read may be denied. Keep device data and retry with Sync Now starting at v3.
- Test updated and cached clients together, including offline cold starts and shared-device sign-out. The old app can still read v2 before migration. After migration it reports a sync error and needs an update. Existing offline or cached copies remain on the device. A server rule cannot erase those copies.
- Preserve unrelated live rules and account for privileged writers. Rehearse the emergency freeze across **both paths**. Resume the isolation policy and a compatible client after fixing any failure. Restoring the v64 writer could create a second conflicting backup. Never reverse a successful migration by copying a stale v2 export over live records.
