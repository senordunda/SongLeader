# Song Leader · PR 46 release and recovery plan

**Hold for owner approval.** This plan authorizes no merge, deployment, production account, data access or configuration change. Keep [PR 46](https://github.com/senordunda/SongLeader/pull/46) in draft. Agree on the exact release commit, database rules, maintenance window, operator and emergency actions with the owner before proceeding.

## What can go wrong

The [v64 baseline](https://github.com/senordunda/SongLeader/commit/4058b62c8aba64dab5aa981fca92ee34e9de6be1) and [tested v65 draft](https://github.com/senordunda/SongLeader/commit/fab85b6d62b909c00fc957eac0091643ae5085d8) share the Firestore path `users/{uid}/backups/main`.

- **Publishing the draft unchanged would disable public sync.** The v66 draft permits the pinned staging registration only on loopback and the exact PR 46 phone preview. Production needs a separate reviewed configuration. Every preview must stay isolated from production.
- **Old clients can outlive a deployment.** The v64 `cloud-sync.js` sends whole v2 documents with `setDoc`, uses a shared local sync timestamp and physically deletes backups. Permissive rules could let those requests replace a v3 library or remove its deletion marker. The new service worker can take control while the old page is still running.
- **Write protection alone leaves a legacy read hazard.** In a local Firestore emulator the v64 sign-in coordinator sent active v3 data to the old restore bridge. Under an owner-read freeze it also reported a restore for a deletion marker and passed an empty object. The old app stores personal data in unscoped browser keys. That creates shared-device risk even when the server correctly checks ownership. This test used a simulated empty browser and observed the bridge call. It did not establish cross-owner server access.

Before release, demonstrate how cached v64 installations will handle these reads safely. One option is a distinct v3 document path with a one-time migration, guarded reads of the legacy path, and a tested deletion policy for both copies. An ordinary owner check cannot distinguish old and new clients signed into the same account. Rehearse the chosen design before opening production access.

The [separate-path rehearsal](isolation/README.md) passed ten emulator groups, five preservation groups and a browser trial against local Firebase emulators. It now refuses duplicate paths on reads as well as writes. It is a proposed migration design. The phone app still exercises the staging policy on the existing path. Keep the release on hold until the chosen isolation approach is integrated into a staging build, tested with installed devices and approved separately. Do not enable the experimental rules against the current draft.

## Phone rehearsal on the v66 preview

Use the owner’s private setup link on each test browser, outside an embedded mail or chat browser. Only the exact HTTPS Deploy Preview for this PR can activate the hosted registration. Look for the gold staging label, choose Praise for the Lord and dismiss the welcome guide. Open Settings → Data & Backup → Sign in with Google. Choose a dedicated test account. Do not import any real library. Installation on Android should show **SL Test** or **Song Leader Test**. If the installed app opens in a different browser profile, verify the staging label and account before editing.

1. Mark #12 as a favorite on the phone. Choose **Sync Now** and record the revision. Use the same account on the second device, sync, and verify #12. Add #18 on the second device, sync, then sync the phone. Verify #12 and #18 and the same revision on both devices. Keep the guest library separate.
2. On the phone, save a practice service with #778 and #501. Sync and wait for the status to settle. Close the installed app, enable airplane mode, then launch from the installed icon. Check the service and navigate forward and back. Mark #15 on the phone while disconnected. Add #21 online on the second device and sync.
3. Disable airplane mode. If the app was opened offline and cannot load Firebase, close and reopen online after the service. Check **Sync Now** on each screen. Both devices should show #12, #15, #18 and #21, retain the original songlist and agree on the revision.
4. Start online outside Lead Service. Leave the installed phone app open, turn off all connectivity and favorite #24. Reconnect without closing, reloading or manually syncing the phone. Wait 30 seconds, then sync only the other device. Check for all five favorites, the intact service and matching revisions. If the edit is delayed, record the exact status before retrying. If a conflict appears, leave both copies unchanged.
5. Report the device and browser, installation result, revisions, and any unexpected message. Never share credentials or a full backup. Sign out on both devices. Remove the isolated preview origin from the staging authorization list after testing. Retire only designated test records with approval.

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

The December 29 drill passed against rules SHA-256 `d72d4216ce8283a063a85af58208857239fbfb036a312b2c5659bf6b7206da61`. It checked an owner-read pause, v2 migration at revision 1, one bounded retry after write refusal, full denial without read retries, resumption at revision 2 and preservation of the revision 3 deletion marker across another pause. It also reproduced the legacy warning above. The drill does not test live rules propagation, Google authentication, browser persistence or privileged server writes.
