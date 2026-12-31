# Song Leader · PR 46 release and recovery plan

**Hold for owner approval.** This plan authorizes no merge, deployment, production account, data access or configuration change. Keep [PR 46](https://github.com/senordunda/SongLeader/pull/46) in draft. Agree on the exact release commit, database rules, maintenance window, operator and emergency actions with the owner before proceeding.

## What can go wrong

The [v64 baseline](https://github.com/senordunda/SongLeader/commit/4058b62c8aba64dab5aa981fca92ee34e9de6be1) and [tested v65 draft](https://github.com/senordunda/SongLeader/commit/fab85b6d62b909c00fc957eac0091643ae5085d8) share the Firestore path `users/{uid}/backups/main`.

- **Publishing the draft unchanged would disable public sync.** The v71 draft permits the pinned staging registration only on loopback and the exact PR 46 phone preview. Production needs a separate reviewed configuration. Every preview must stay isolated from production.
- **Old clients can outlive a deployment.** The v64 `cloud-sync.js` sends whole v2 documents with `setDoc`, uses a shared local sync timestamp and physically deletes backups. Permissive rules could let those requests replace a v3 library or remove its deletion marker. The new service worker can take control while the old page is still running.
- **Write protection alone leaves a legacy read hazard.** In a local Firestore emulator the v64 sign-in coordinator sent active v3 data to the old restore bridge. Under an owner-read freeze it also reported a restore for a deletion marker and passed an empty object. The old app stores personal data in unscoped browser keys. That creates shared-device risk even when the server correctly checks ownership. This test used a simulated empty browser and observed the bridge call. It did not establish cross-owner server access.

The [integrated v67 transaction](isolation/README.md) reads v3 first and checks main only after a confirmed miss. The strict policy rejects a legacy read after migration and preserves any unexpected pair of records. Earlier devices can still hold local data and read v2 before conversion. This design does not undo prior exposure or assign ownership of an unscoped local library.

## Verifying the v71 candidate

Treat the earlier v66, v67 and v68 instructions and test records below as historical. Check the active staging policy and exact authorized origins before a new phone trial. An already migrated account uses the strict policy. Do not reopen the one-time transition for a normal update. The draft’s test-only registration must never be used for the public release.

Use a dedicated test account. Confirm the version, saved library and revision before changing anything. Repeat cold offline startup and Lead Service on the installed app. After reconnecting, compare both copies before editing. Use isolated disposable accounts for tests of deletion and re-enrollment. Run the [local tests](../tests/README.md) on the exact candidate before requesting a release decision.

### v71 acceptance and release decision

This is a staging build. Do not promote the deploy preview or merge this branch as configured. Build numbers v69 and v70 were reserved for private interim checks. If preparing a release, select a number higher than any installed worker, and a still higher one for recovery.

1. Check the current registration, explicit origins and strict policy. The SHA-256 of the candidate rules is `7b8e75639616bbe6b77127fb024f1f0ade073c7e3929d7b745516bde806e8541`. Verify the deployed policy separately. No staging-only transition belongs in a public release.
2. On two existing preview devices export before updating. Check both v71 banners, account, original service, favorites and actual starting revisions. With no pending changes verify clean checks add no writes. If a number differs, preserve both copies and investigate. Never infer a write from an assumed initial number.
3. Test the installed phone offline. Navigate the practice service in both directions and exit without logging. Add one new test favorite, reconnect, and wait for automatic sync. Refresh the other device and confirm the same edit, existing service and final revision on both. Preserve the original five favorites. Never delete or reset the phone library during this check.
4. On disposable identities verify cancel, deletion, stale edits, explicit re-enrollment and restoration by an observer and a device that missed the marker. Verify a second intervening edit forces fresh review. Reject legacy writes, standalone deletes and wrong-owner reads. Close temporary credentials after the trial. Keep deletion markers intact.
5. Remove preview registration, transition handling and test UI from the separately reviewed public build. Bind cloud operations to the approved HTTPS origin and production app registration only. Repeat the host matrix, offline updates, marker and freeze drills on that exact candidate before approval. Verify the effective policy, operator, indexes, available recovery point and support process. Record the tested commit and artifact fingerprints in the approval request.

### Cloud deletion and support

- The public v64 client can report a refused delete and then replace the error with a queued sync result. A successful sync is not evidence of removal. Do not solve this by enabling an unrestricted delete or manually erasing a document. A stale device could recreate it.
- The v71 client cancels queued saves, saves a local pause and checks the confirmed active revision and generation on every transaction attempt. If pause storage fails, no deletion is sent. The tab stops uploading until a retry or session change. A valid marker contains exactly six metadata fields, without data. A confirmed deletion leaves device copies and the authentication account intact.
- Unexpected formats, duplicated records and unclear ownership require review. Keep both paths intact until a controlled operation is separately approved. Confirm the support inbox works. Establish identity through the approved account process. Distinguish library, local device, authentication and retained backup requests. Never request a password, code, token or library export by email.
- Before confirming removal, verify the intended owner's active payload is gone, the marker survives, the old path is inaccessible, and a stale client cannot recreate it. Reconcile any retained backups and privileged jobs. Record only sanitized evidence. Deleting the sign-in identity alone does not establish any of these outcomes.

### Recovery boundary

A local reset pauses sync for this profile and clears the previous and interrupted exports. Save those separately first. If a file picker is slow, an older read must not undo a successful reset. Guest keys support rollback on synchronous errors, with no guarantee for process termination. Do not clear browser storage during incident response.

## Earlier instructions for the v67 staging upgrade

1. Use only the protected PR 46 staging preview and synthetic account. Export the on-device copy before reloading. Keep app storage intact. Close other app windows and launch online. Confirm the gold **Staging · PR 46 · v67 · Test data only** label on both devices.
2. In Settings → Data & Backup, verify the same account and the expected five favorites and original practice service. If the test backup is still on main, record its revision and export the original cloud backup. Stop on a discrepancy. Choose **Upgrade test backup** once on one device only. The server moves the entire stored record unchanged. The app then runs normal sync, which may reconcile pending edits.
3. Check **Sync Now** on the second updated device. Without pending edits expect the same revision and library on both. A stale upgrade prompt must never authorize a second move. If a conflict appears, keep both copies for review.
4. After confirming the upgrade, verify an offline restart and Lead Service navigation from #778 to #501 and back. Reconnect and check the revision again. Do not delete, clear storage or test against production.
5. Close the staging trial by removing preview authorization, verifying Google-only sign-in, and reviewing any remaining old-path fixtures before retiring the temporary staging rule. Do not roll back to the old main-only policy after a successful migration.

## Original v66 phone rehearsal

Use the owner’s private setup link on each test browser, outside an embedded mail or chat browser. Only the exact HTTPS Deploy Preview for this PR can activate the hosted registration. Look for the gold staging label, choose Praise for the Lord and dismiss the welcome guide. Open Settings → Data & Backup → Sign in with Google. Choose a dedicated test account. Do not import any real library. Installation on Android should show **SL Test** or **Song Leader Test**. If the installed app opens in a different browser profile, verify the staging label and account before editing.

1. Mark #12 as a favorite on the phone. Choose **Sync Now** and record the revision. Use the same account on the second device, sync, and verify #12. Add #18 on the second device, sync, then sync the phone. Verify #12 and #18 and the same revision on both devices. Keep the guest library separate.
2. On the phone, save a practice service with #778 and #501. Sync and wait for the status to settle. Close the installed app, enable airplane mode, then launch from the installed icon. Check the service and navigate forward and back. Mark #15 on the phone while disconnected. Add #21 online on the second device and sync.
3. Disable airplane mode. If the app was opened offline and cannot load Firebase, close and reopen online after the service. Check **Sync Now** on each screen. Both devices should show #12, #15, #18 and #21, retain the original songlist and agree on the revision.
4. Start online outside Lead Service. Leave the installed phone app open, turn off all connectivity and favorite #24. Reconnect without closing, reloading or manually syncing the phone. Wait 30 seconds, then sync only the other device. Check for all five favorites, the intact service and matching revisions. If the edit is delayed, record the exact status before retrying. If a conflict appears, leave both copies unchanged.
5. Report the device and browser, installation result, revisions, and any unexpected message. Never share credentials or a full backup. Sign out on both devices. Remove the isolated preview origin from the staging authorization list after testing. Retire only designated test records with approval.

## Verified on v67 in staging

Two disposable identities used the original v66 client to create one active library and one deletion marker on main, each at revision 2. The v67 trial used unmodified app files served locally in isolated Chromium profiles with the Firebase Web SDK, live staging authentication and Firestore. The transition policy was checked against the generated file before and after publishing in staging.

Both atomic moves preserved the original timestamp, revision, epoch, status and payload where present. A clean profile restored five favorites, a practice songlist and the Spanish preference. A clean sync did not add a revision. Legacy reads failed and both v2 write attempts received HTTP 403. Deleting the disposable library through the app paused the second browser. Only the two payload-free markers at revisions 3 and 2 remain from this test. Both temporary identities were removed, the credential journal was cleared and the console showed Google enabled and Email/Password disabled again.

During that trial the temporary staging policy allowed the one-time owner move and the preview origin was authorized. No phone account was used in these tests. The [test record](isolation/results.txt) separates live results from local worker, emulator and simulated tests.

## Required evidence

| Check | Evidence or acceptance criterion |
|---|---|
| Live staging baseline | At `fab85b6`, two temporary accounts passed migration, account separation, merges, conflict review, size safeguards, deletion and re-enrollment. A stale commit at revision 8 received HTTP 403 and both edits survived at revision 10. The test used Chromium profiles and Firebase password authentication. |
| Final candidate | Record the exact Git SHA and rules digest. Repeat the affected tests after changes. Verify the official web registration, Auth project number, authorized origins and allowed sign-in providers. Test that an unrelated origin and a mismatched registration cannot start sync. |
| Google on real devices | On the designated staging origin only, use a dedicated Google test account on an installed phone PWA and a second device. Verify Google returns to the correct account after sign-in and relaunch. Check popup cancellation and browser guidance. The phone preview requests a popup and gives instructions if it is blocked. A production redirect fallback requires separate validation. Investigate any failure returning from Google, including the prior staging request for `/__/firebase/init.json` that returned 404. |
| Offline and concurrency | Save a synthetic service and wait for its revision on both devices. Close the phone app, disable connectivity and reopen. Navigate forward and back in Lead Service. Add a favorite on each device. Reconnect, reopen online if prompted, and check both edits survive. Edit the same note differently and verify manual review protects both copies. Never test during worship. |
| Storage and recovery | Use disposable profiles. Exhaust local storage during guest and account imports. Require an intact prior library after reload, no false success and no partial cloud update. Verify an export can be restored into a clean profile. Test local storage independently of Firestore's size warning and write cutoff. |
| Legacy and deletion | With synthetic staging data, test the final migration, a cached v64 page, blocked old writes and deletion, sign-out on a shared browser, a stale offline client after re-enrollment, and an update during an active service. Export before choosing a whole-library replacement. |
| Production review | Read configuration only. Record live rules and release ID, relevant indexes, overlapping grants, other clients and privileged writers, IAM, App Check, key restrictions, authorized domains, quota headroom and privacy wording. Confirm a tested recovery path and approval for any production snapshot or restore. |

## Proposed cutover sequence after approval

1. **Prepare.** Schedule away from services. Have users export each edited device through Settings → Data & Backup → Export Backup. Keep the exports private and distinguish devices. Treat pre-upgrade data as guest data until ownership is clear. Keep the old release for comparison. Prepare a tested v3 recovery build that preserves account-local access and JSON export while cloud writes are paused.
2. **Contain.** After approval, apply a narrowly scoped maintenance policy for the backup path and verify its effect. Block both reads and writes when legacy reads could expose or misapply data. Keep unrelated grants intact and check for overlapping allows. Pause privileged writers separately. Establish the recovery point before migrations. Do not proceed if verification fails.
3. **Protect before writing.** Apply the reviewed strict v3 policy only once the legacy read risk is resolved. Verify the effective policy with approved disposable probes. Require anonymous and wrong-owner denial, v2 overwrite and physical delete denial, valid owner migration, and a clean read without a revision increment. No v3 write should reach a permissive policy.
4. **Release.** A merge may trigger hosting immediately. Coordinate it with the rules change. Use one fresh, increasing build number across `sw.js`, HTML asset URLs, cached modules and imports. Verify the public root, app, worker and cloud adapter against the approved artifacts. Verify the update prompt lets a running service continue and preserves an export before manual reload.
5. **Observe.** Compare aggregate read/write usage, denials, repeated retries, sync failures and quota changes with the recorded baseline at launch, after one hour and after the first service cycle. Use only approved test records to check migration, new edits and marker behavior. Never collect song notes, tokens or other users' backups in release logs.

## Stop and recover

Stop immediately on a wrong-account view, unexpected overwrite, lost local edits, marker resurrection, failure to export or an inability to verify the active policy. Pause expansion and record the time, client build, rules ID and sanitized symptom.

| Situation | Response within approved emergency scope |
|---|---|
| Before any v3 write | Hold access. Confirm no v3 records or markers exist and no new browser profiles need recovery before considering an older release. If uncertain, use the next row. |
| A v3 record may exist | Suspend backup writes, or all backup access if reads are suspect. Recheck denials and privileged writers. Keep v3 records, revisions and markers intact. Never restore the old writable adapter or broad legacy grants. Publish the reviewed recovery build with a higher worker version if needed. |
| Device copies diverge | Keep browser storage intact. Export the device and cloud copies where available. Resolve the conflict with the verified owner. A whole-library choice replaces the other copy. Export the previous copy before another decision or reset. A v2 JSON export omits the server revision history. |
| Resume | Repair forward. Rehearse the original failure, policy transitions, cold restart and stale-device behavior. Recheck approved artifacts and obtain owner approval for resumption. Restore only verified records with explicit authorization. Never restore deleted content from a snapshot without reconciling markers. |

## Repeat the local recovery drill

The companion `rehearse-freeze.cjs` changes only the disposable emulator policy. Its reduced freeze policies omit unrelated paths and must never be published to a live database. It rejects other hosts and uses a demo project. Use Node 24, JDK 21 and Firestore emulator 1.19.8. Set `CANDIDATE` and `V64` to separate checkout roots, `DRILL` to this file's directory and `FIRESTORE_JAR` to the verified emulator JAR.

In the first terminal run the following commands.

```sh
cd "$CANDIDATE/firebase"
npm ci --ignore-scripts
java -jar "$FIRESTORE_JAR" --host 127.0.0.1 --port 18089 --project_id demo-song-leader-freeze --single_project_mode --single_project_mode_error --rules firestore.rules
```

When the emulator reports ready, run this command in the second terminal with the same paths set. Stop the emulator after the test.

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:18089 node "$DRILL/rehearse-freeze.cjs" "$CANDIDATE" "$V64"
```

The December 30 v67 drill passed against the strict candidate. The read-only pause allowed v64 to restore v2 before migration. The strict policy migrated at revision 1 and denied the legacy read. A write refusal received one bounded retry. A full pause denied reads immediately. Resumption committed the pending edit once at revision 2. A revision 3 marker survived both pauses without a legacy restore or stale upload. This drill does not test live rules propagation, Google authentication, browser persistence or privileged server writes.
