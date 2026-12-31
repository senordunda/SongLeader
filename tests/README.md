# Phase 0 verification

Review the catalog repair first. This checkout adds the account and cloud changes on top of the v64 catalog client. All test users and libraries are disposable. Never point the browser harness or emulator tests at a live project.

## Run locally

Use Node 22 or 24, Python 3.10 or later, Playwright and Chromium. Run from the repository root. Set `CHROME` if using a local Chromium executable instead of Playwright’s download.

```sh
node --test tests/*.test.cjs
python -m pip install playwright
python -m playwright install chromium
python tests/catalog-recovery.py
python tests/catalog-worker.py
python tests/cloud-sync.py
python tests/confirmation.py
python tests/deletion.py
python tests/service-logging.py
python tests/storage-quota.py
```

For the upgrade test, supply a separate checkout for each starting version. Use the v64 catalog release and the v66, v67 and v68 drafts. The test only reads these snapshots.

```sh
for ref in 4058b62c8aba64dab5aa981fca92ee34e9de6be1 9e5db1a136681d3658fb4905b8e1e37f968c5736 b28c5e968b135586623534e323ca1f1b65421ef3 4b9326322cbc246f039d27bfa9735e27995120fe
do
  previous=$(mktemp -d)
  git archive "$ref" | tar -x -C "$previous"
  SL_PREVIOUS="$previous" python tests/offline-upgrade.py
done
```

Use SL_SYNTHETIC=1 for generated metadata in the worker upgrade test. Leave it unset for a full checkout. The optional flag applies only to offline-upgrade.py. The separate catalog-recovery.py suite needs all nine editions. The v68 fixture also checks a paused second account after a cold launch. The optional cloud backend test runs separately. Follow [the emulator instructions](../firebase/README.md) to install its isolated dependencies, load the proposed rules into a demo database and run both ownership and real SDK transaction tests.

## What each test proves

| Area | Evidence | Limit |
| --- | --- | --- |
| Catalog | Seven browser cases and five worker cases cover failed, delayed and mixed editions, retries, previously saved references and restart. | Identifiers and shape are checked. Unexpected changes to the content of a correctly numbered catalog require editorial review. |
| Storage | Ten Node tests cover guest transfer, quota rollback, stale tabs, account changes, immutable checkpoints and damaged profile storage. | Browser storage remains local to the browser profile. It provides no device-level access control. Concurrent tabs pause on detected changes. |
| Reconciliation | Merge and planner tests cover old exports, schema validation, conflicting edits, revisions, clock independence, deletion and re-enrollment. | A whole songlist is one conflict unit. Comparing slots by position could attach a cue to the wrong song. |
| Coordination | Twenty-five Chromium tests use the app and a simulated auth/transaction boundary. They cover A → B → empty → A, changed guest data, disjoint edits, conflicting notes, interrupted requests, reset, deletion, re-enrollment, offline guest switch undo during a service, failure between the two reads, a competing upgrade, and path or version mismatches. | The simulated boundary does not establish live Google login, redirect or token behavior. |
| Offline | A real service worker upgrades v64, v66, v67 or v68 to v71. All three earlier preview cases include a phone-width service in progress, an export, a local note, Spanish preference and recovery data. Two subsequent Chromium launches run with the local server shut down. Both the saved service and its independent sync checkpoint survive. The test preserves an unrelated cache and a sheet cache. | This does not certify every sheet image for offline use or cover iOS storage eviction. |
| Policy | Fifteen emulator test groups use the actual rules file and Firebase Web SDK. A forced collision verifies that the client recalculates the merge after reading the newer revision. | The emulator does not establish which rules are deployed. |

A pre-prompt v64 build at `8a3d7eac` also exercises manual reload. The worker tests use synthetic catalogs and the upgrade test substitutes empty optional lyrics and MIDI indexes.

See [the Web SDK browser trial](../firebase/isolation/README.md) for a second test with the integrated coordinator and isolated Auth and Firestore services. Run both strict and transition cases.

The cloud coordinator tests include refusal of migration, recovery after another failed read, a denied edit on a second device, a large multibyte note, and a synced language preference. The local fixture bypasses Firebase bootstrapping. The separate target-selection tests verify that unrelated preview hosts and mismatched registrations cannot start Firebase.

## Deletion and reset regression

Run tests/deletion.py and tests/confirmation.py with assertions enabled. Synthetic browser profiles cover both paths through a deletion. A returning device may have observed the marker or may have missed it entirely. The reviewed cloud copy can replace the device library after explicit approval. The reverse direction must remain unavailable across generations, including after a second cloud edit invalidates the first confirmation. Verify the prior local library remains exportable.

A failed deletion must stay visible past the normal four-second save timer. A failed local pause must not submit the delete or allow a queued upload in that tab. A durable pause must survive reload. An interrupted local reset must not leave mixed fields. A slow file import must not refill a reset profile. An unsupported backup must remain intact with a support route.

## Browser quota regression

The storage test fills a disposable Chromium profile to a real quota error. Before the repair, two imports reported success despite saving only the new favorite. With 2 KiB spare, the new note and language reverted on reload and the signed-in fixture advanced the mixed backup. Both guest and account tests now require an unchanged previous library, explicit failure feedback, a successful retry and no partial cloud update. The third case exports unsaved offline work before reload. Account restores use a single storage write. Legacy guests roll back completed writes on a synchronous error. A process kill during multiple guest writes remains outside this guarantee.

## Review and recovery

- Treat pre-upgrade libraries as unassigned. Only a confirmed move transfers a guest copy into a new local profile. If a cloud copy differs, compare the two JSON exports before choosing the whole-library replacement. One previous copy remains on that device until another choice or reset.
- The browser keeps the current account library for offline use. Sign-out returns to the guest view. The offline switch records a sign-out request for that account before returning to guest mode. Reopen online to finish. Anyone with control of the browser profile can access its stored data.
- A successful cloud commit has a monotonically increasing revision and a backup generation. A clean v3 check performs no write. A recognized v2 backup upgrades once. A read with an unknown schema stops. If a tab closes while committing, review the copies when the outcome is uncertain.
- A device reset pauses automatic sync. A confirmed cloud deletion removes the data field and leaves only the marker. If deletion fails, automatic backup remains paused. An old retry cannot remove a replacement generation without a fresh decision.
- Each active backup still occupies one Firestore document. The local snapshot, ancestor, and optional recovery copy consume browser storage. The client estimates the final Firestore document size using UTF-8 and nested field overhead. It warns at 512 KiB and stops a write at or above 1 MiB before changing the checkpoint. This is a client safeguard. Test real index limits, browser quotas and latency in staging. This work does not partition history or introduce background sync while the PWA is closed.
- The proposed policy explicitly enumerates the current export fields and hymnal IDs. The synced uiLanguage field accepts en or es and defaults to en for older libraries. The UI remains English pending translation review. Add new book IDs to validators and rules together. Keep the interface language independent of which book is selected.

## Release hold

Before approving the sync client, complete [the backend verification checklist](../firebase/README.md). Compare effective rules and indexes, domains and API restrictions. Verify the privacy wording and set the policy date at release. Exercise real Google authentication and two synthetic accounts in approved staging, including a cached v64 client. The updated worker can take control while an old tab still runs old JavaScript. Strict rules must protect v3 records during that overlap. Keep a v3-aware recovery client available. A v2-only rollback can misinterpret deletion markers and unsynced copies.


## Replacement and service checks

Run the confirmation and service suites with the same local dependencies as the cloud fixture. Check that a stale deletion confirmation cannot apply to another revision, a blocked transfer keeps its guest copy, and a failed choice leaves the last export intact. A pending replacement has an extra local export until the exact submitted version is confirmed or the user discards it. The fixtures exercise a lost acknowledgement, a competing edit, a service starting mid-choice and changed account identity. The service suite exhausts storage in disposable guest and account profiles and retries from the same open dialog.

When updating the worker version, update the HTML references, the target import in cloud-sync.js and the matching build comments in app.js, cloud-plan.js and library-store.js. Keep both manifest entry points and their MIME types valid. Verify successful installation, rejection of mixed assets and a clean retry before publishing any release.
