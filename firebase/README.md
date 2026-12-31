# Song Leader backup policy and emulator tests

**Proposed policy for review.** The tested file is `firestore.rules`. The local test project has no production configuration. Merging these files does not publish a Firestore ruleset. The live rules, indexes, authorized domains, API restrictions and administrative permissions require separate verification.

## Isolated staging

This draft deliberately contains no production Firebase configuration. The review build keeps local library features and file export available. The sync module accepts only the pinned staging registration on loopback and on the specific PR 46 HTTPS review origin. Releasing this exact draft would disable cloud sync on the public site.

1. [Song Leader Staging](https://console.firebase.google.com/project/song-leader-staging/overview) is on Spark. On December 29, 2026 the Standard (default) Firestore database was created in us-east1, with Google sign-in as the sole provider. The initial authorized domains were localhost and the project's firebaseapp.com and web.app domains. The staging-only loader pins project ID `song-leader-staging` and the exact Song Leader Staging Web app ID. No production fallback, hosting deployment or billing change is needed.
2. The [staging rules](https://console.firebase.google.com/project/song-leader-staging/firestore/databases/-default-/security/rules) originally used main only. The v67 [staging transition](isolation/README.md) is a separate temporary policy. The Firebase Rules Playground allowed a simulated owner to read its own backup path and denied anonymous and different-account reads. This did not exercise a real Google sign-in, real device, client write or restore. Confirm the project, current revision and target registration again before each staging run.
3. Put only the staging web registration's `projectId`, `authDomain`, `apiKey` and `appId` in a local ignored file named `firebase/staging.local.json`. Use values from a single web app. Never paste an admin credential or service account key. The loader checks the staging key fingerprint. A different or rotated key requires an independent check.
4. Serve the static app locally in a separate browser profile with a fresh origin, e.g. `python -m http.server 48965 --bind 127.0.0.1` from the checkout root, then open `http://localhost:48965/`. Use synthetic accounts. The JavaScript client skips the production marketing pixel on loopback and preview hosts. Inspect the staging project and the persisted account after every switch. Never reuse a production app's browser storage for this test. Do not deploy the local registration.
5. Before any approved production cutover, review the remaining checklist below, replace the staging-only gate in a separate reviewed commit, and bump the worker and asset versions. A staging test alone does not authorize release.

## Phone preview and recovery plan

See [the release and recovery plan](ROLLOUT.md) before testing. The hosted exception is `https://deploy-preview-46--songleader-z8gz.netlify.app` only. The setup link unwraps one pinned public Firebase web identifier on the phone. The link fragment is removed before ordinary navigation. The browser retains a verified public identifier for the next launch. The provider, app, project and registration fingerprint are fixed by the draft. Firebase Authentication and database rules still enforce access. The setup link is for testers, and the URL without it remains local-only in a fresh browser. Never enter a service account or Google password in the app.

Remove the preview authorization in staging at the end of the phone trial. Replace the draft adapter, remove the review manifest and setup handling and increase asset versions again before any approved public release. The existing database rules and older clients require a separately reviewed compatibility plan.

## Reproduce locally

Run from this directory inside the checkout. The integration test imports the sibling application modules `../cloud-plan.js` and `../library-merge.js`. Use Node.js 22 or 24, npm, and a JDK compatible with the selected Firestore emulator. The recorded run used Node.js 24, JDK 21 and the official Firestore emulator 1.19.8 from the Firebase CLI 14.27.0 distribution manifest. Newer emulators may require a newer JDK. The pinned Web SDK matches the app under review. The test dependencies are separate from the PWA.

```sh
npm ci --ignore-scripts
npx --yes firebase-tools@14.27.0 emulators:exec --config firebase.demo.json --only firestore --project demo-song-leader "npm test"
```

The CLI downloads any missing emulator files. No Firebase login, production project, service account, export or live user data is needed. Use an empty, disposable emulator. Tests load the local rules into its default database, create synthetic users and documents and leave cleanup to emulator shutdown. The runner refuses any `FIRESTORE_EMULATOR_HOST` other than `127.0.0.1:18080`. Authentication is simulated by the test SDK. If that port is occupied, stop the other emulator first.

To reproduce the direct JAR launch used for verification, run the following in one terminal with the official JAR path in `FIRESTORE_JAR`. Stop the process after the test.

```sh
java -jar "$FIRESTORE_JAR" --host 127.0.0.1 --port 18080 --project_id demo-song-leader --single_project_mode --single_project_mode_error --rules firestore.rules
```

In another terminal in this directory, run the test against the same disposable emulator.

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:18080 npm test
```

### Recorded local verification

- All 15 test groups passed with zero skipped after a clean dependency install. The cases include authenticated and anonymous access, cross-account isolation, disallowed paths, all 26 exported fields, settings, migration, damaged payload removal, stale writes, deletion and re-enrollment. When two independent clients submitted the next revision, one succeeded and one received `permission-denied`.
- The integration test calls the app's planner and merge code through Web SDK transactions. After a v2 migration, two clients read revision 1 together. Both edits survived at revision 3, including independent favorites, a setting and a note. A clean sync and a conflicting edit left the document untouched. Deleting at revision 4 and resuming at revision 5 prevented the old device from republishing its copy. This test uses synthetic authentication and local inputs. It does not exercise Google sign-in or browser storage.
- In the emulator, a competing write sometimes receives `permission-denied` before the Web SDK can retry the transaction. The app can rerun a denied write once with a fresh read and a new merge decision. The test confirms that a lasting denial surfaces after that attempt and a denied read is never retried.
- The SHA-256 of the tested rules was `7b8e75639616bbe6b77127fb024f1f0ade073c7e3929d7b745516bde806e8541`.
- The emulator JAR matched the official CLI manifest SHA-256 of `9d43599ed6151199e8d604dc87fac51218e49e5f3a48519b1ae560bbe5e3382d`.

## Contract

The strict candidate permits only owner access to `users/{uid}/backups/v3`. If v3 is absent, the owner may also read a recognized v2 source at `users/{uid}/backups/main` or verify that main is absent. A v2 source can only be retired in the same atomic operation as a successful v3 creation. All clients are denied main writes, except for this paired removal. Duplicates block both reads and writes. Listing, physical v3 deletion, unrelated documents and subcollections have no grants.

The earlier phone preview used v3 at main. The strict policy keeps such records inaccessible. A separate [preview-only exception](isolation/staging.py) permits only an unchanged move to v3 in the staging or demo project. Keep this exception out of production.

A successful write uses the app ID `pftl-song-leader`, version 3, a positive safe integer revision, a 32-character lowercase hexadecimal epoch, a status and a server timestamp equal to the request time. Active records also require the complete backup data map. A deletion marker retains metadata only.

| Current document | Accepted write | Revision | Epoch |
| --- | --- | --- | --- |
| Absent | Active or deleted | 1 | New |
| Recognized v2 | Active or deleted | 1 | New |
| Active v3 | Active | Previous + 1 | Unchanged |
| Active v3 | Deleted | Previous + 1 | Changed |
| Deleted v3 | Active | Previous + 1 | Changed |
| Deleted v3 | Deleted | Denied | No change |
| Unknown envelope | Any | Denied | No change |

V2 must have exactly `app`, `version`, `updatedAt` as a string, and `data`. The legacy source must contain a data map even for paired removal. Older v2 data can lack newer settings, so the client fills and validates them before writing. The owner can remove damaged data under a recognized envelope even when restoring the payload would fail.

Rules check the final document, including field names, container types, settings and the allowed revision transition. Client code still validates nested entries, generates fresh random epochs, detects conflicts and asks for explicit re-enrollment. Rules can compare consecutive epochs but cannot prove randomness, a user gesture or a correct merge. Never remove the deletion marker as routine cleanup. Its presence distinguishes deletion from a first sign-in.

## Verification before any approved release

1. Capture the effective rules and index configuration for the intended project and database. Record the active release ID, date and recovery plan. Compare with this candidate. Inventory other consumers and overlapping grants. Replacing an entire ruleset can block unrelated apps, and an existing broader grant can bypass this document policy.
2. Review IAM for servers and administrators, Authentication providers, authorized domains, API restrictions and App Check settings. Review any index exemptions for backup data against actual query requirements. These items need the deployed project configuration.
3. Test in a separate, approved staging project with synthetic accounts on two devices. Confirm a v2 upgrade, settings-only round trip, concurrent edits, stale-session recovery, offline reconnect, account switch, deletion and deliberate re-enrollment. Inspect the stored marker for absence of the data field. Verify old clients cannot overwrite or remove v3 records.
4. Coordinate the app and policy rollout. Strict v3 rules reject legacy writes and physical deletes, including from cached PWAs. Before enforcement, verify that affected users have a local export or recovery route. While waiting for matching rules, avoid enabling v3 writes against a permissive backend where old clients could still replace them. If validation fails, pause cloud writes and preserve both copies. Keep a recovery build that understands v3 and its markers.
5. Record the approved rules hash, deployed release ID and post-release checks. Revisit the exact data keys and supported book and translation identifiers before adding Spanish catalogs or a synced interface language. Plan compatibility for older clients that cannot read new fields.

## Firebase references

- [Local emulator projects and configuration](https://firebase.google.com/docs/emulator-suite/connect_firestore)
- [Security Rules unit testing](https://firebase.google.com/docs/rules/unit-tests)
- [Field validation and server client limitations](https://firebase.google.com/docs/firestore/security/rules-fields)
- [Request time and server timestamps](https://firebase.google.com/docs/reference/rules/rules.firestore.Request)
