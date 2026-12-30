// Local-only Firestore release drill. See ROLLOUT.md for setup and limitations.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');

const projectId = 'demo-song-leader-freeze';
const host = '127.0.0.1';
const port = 18089;
if (process.env.FIRESTORE_EMULATOR_HOST !== host + ':' + port) {
  throw Error('Use only the isolated Firestore emulator on 127.0.0.1:18089.');
}
const root = path.resolve(process.argv[2] || process.cwd());
const old = process.argv[3] && path.resolve(process.argv[3]);
const dependencies = createRequire(path.join(root, 'firebase', 'package.json'));
const { initializeTestEnvironment } = dependencies('@firebase/rules-unit-testing');
const { doc, getDocFromServer, setDoc, deleteDoc, runTransaction, serverTimestamp,
  collection, getDocsFromServer, setLogLevel } = dependencies('firebase/firestore');
global.window = global;
require(path.join(root, 'library-merge.js'));
require(path.join(root, 'cloud-plan.js'));
const { decide, runWithRetry, defaults } = global.SongLeaderPlan;

const strict = readFileSync(path.join(root, 'firebase', 'firestore.rules'), 'utf8');
const digest = createHash('sha256').update(strict).digest('hex');
console.log('Strict rules SHA-256', digest);
// Minimal rules in this disposable emulator only. Replacing a live database
// policy wholesale could disable unrelated application paths.
const pause = ownerReads => `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/backups/main {
      allow get: if ${ownerReads ? 'request.auth != null && request.auth.uid == uid' : 'false'};
    }
  }
}`;
const base = { ...defaults, favorites: ['12'], notes: { '12': 'Fixture' } };
const legacy = { version: 2, app: 'pftl-song-leader', data: { favorites: ['12'] },
  updatedAt: '2026-01-01T00:00:00Z' };
const epochOne = 'a'.repeat(32);
const epochTwo = 'b'.repeat(32);
const active = revision => ({ app: legacy.app, version: 3, status: 'active',
  epoch: epochOne, revision, updatedAt: serverTimestamp(), data: base });
const deny = promise => assert.rejects(promise, { code: 'permission-denied' });
const read = async ref => (await getDocFromServer(ref)).data();
const backup = uid => 'users/' + uid + '/backups/main';

// Optional check of the v64 sign-in coordinator. Exclude the old Firebase
// initialization, inject the emulator, a clean browser and an observing UI.
// The app bridge receives the chosen payload without writing browser storage.
async function checkLegacyRead(db, owner, expected) {
  if (!old) return;
  const source = readFileSync(path.join(old, 'cloud-sync.js'), 'utf8');
  const start = source.indexOf('const LAST_SYNC_KEY =');
  const end = source.indexOf('function scheduleDebouncedSync()');
  assert.ok(start > 0 && end > start);
  const coordinator = source.slice(start, end);
  assert.doesNotMatch(coordinator, /initializeApp|firebaseConfig|https?:/);
  let applied; const status = { classList: { toggle() {} } };
  const sandbox = {
    db, doc, getDoc: getDocFromServer, owner,
    document: { getElementById: () => status },
    localStorage: { getItem: () => null, setItem() {} },
    window: { SongLeaderCloudBridge: {
      getBackupPayload: () => ({ app: legacy.app, version: 2, data: {} }),
      hasMeaningfulLocalData: () => false,
      applyBackupData: value => { applied = value; }
    } },
    console: { error() {} }
  };
  const run = require('node:vm').runInNewContext;
  await run(coordinator + '\npullOrReconcileOnSignIn({uid: owner})', sandbox);
  if (expected === undefined) {
    assert.equal(applied, undefined);
    assert.match(status.textContent, /^Sync error/);
    console.log('Full freeze kept the legacy coordinator from restoring the cloud payload.');
  } else {
    assert.deepEqual(JSON.parse(JSON.stringify(applied)), expected);
    assert.match(status.textContent, /^Restored from cloud/);
    console.log('Legacy coordinator reported a restore on',
      Object.keys(expected).length ? 'active v3 data.' : 'an empty deletion marker.');
  }
}

// Exercise the production planner and bounded refusal retry inside a real
// SDK transaction. This isolates the backend contract from UI and storage.
async function sync(db, ref, local, checkpoint, action, freshEpoch, attempts) {
  return runWithRetry(markWriting => runTransaction(db, async tx => {
    attempts.count++;
    const raw = (await tx.get(ref)).data() ?? null;
    const plan = decide({ raw, local, checkpoint, action, freshEpoch });
    if (plan.write) {
      markWriting();
      tx.set(ref, { ...plan.write, updatedAt: serverTimestamp() });
    }
    return plan;
  }, { maxAttempts: 1 }));
}

test('pause, migrate, freeze in an incident, restore and protect deletion', async () => {
  setLogLevel('silent');
  const prefix = 'synthetic-' + Date.now();
  const owner = prefix + '-owner';
  const other = prefix + '-other';
  let env, db, ref;
  async function load(rules) {
    if (env) await env.cleanup();
    env = await initializeTestEnvironment({ projectId, firestore: { host, port, rules } });
    db = env.authenticatedContext(owner).firestore();
    ref = doc(db, backup(owner));
    const outsider = env.authenticatedContext(other).firestore();
    for (const client of [env.unauthenticatedContext().firestore(), outsider]) {
      const wrong = doc(client, backup(owner));
      await deny(getDocFromServer(wrong));
      await deny(setDoc(wrong, active(1)));
      await deny(deleteDoc(wrong));
    }
    await deny(getDocsFromServer(collection(db, 'users/' + owner + '/backups')));
  }
  async function verifyFreeze(record, allowRead) {
    const empty = env.authenticatedContext(other).firestore();
    await deny(setDoc(doc(empty, backup(other)), active(1)));
    if (allowRead) assert.deepEqual(await read(ref), record);
    else await deny(getDocFromServer(ref));
    await deny(setDoc(ref, legacy));
    await deny(setDoc(ref, active((record.revision || 0) + 1)));
    await deny(deleteDoc(ref));
    if (allowRead) assert.deepEqual(await read(ref), record);
  }
  try {
    await load(pause(true));
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), backup(owner)), legacy));
    await verifyFreeze(legacy, true);
    console.log('Owner-read freeze retained the legacy record and blocked new backups.');

    await load(strict);
    const upgraded = await sync(db, ref, defaults, null, 'sync', epochOne, { count: 0 });
    const record = await read(ref);
    assert.equal(record.version, 3);
    assert.equal(record.revision, 1);
    assert.equal(record.epoch, epochOne);
    assert.deepEqual(record.data, { ...defaults, favorites: ['12'] });
    assert.deepEqual(record.data, upgraded.data);
    await checkLegacyRead(db, owner, record.data);
    await deny(setDoc(ref, legacy));
    await deny(deleteDoc(ref));
    console.log('Strict rules migrated v2 to revision 1 and rejected legacy mutations.');

    const checkpoint = { base: record.data, revision: 1, epoch: epochOne };
    for (const allowRead of [true, false]) {
      await load(pause(allowRead));
      await verifyFreeze(record, allowRead);
      await checkLegacyRead(db, owner, allowRead ? record.data : undefined);
      const attempts = { count: 0 };
      await deny(sync(db, ref, base, checkpoint, 'sync', epochOne, attempts));
      assert.equal(attempts.count, allowRead ? 2 : 1);
      console.log(allowRead ? 'One fresh retry after a refused write.' : 'Full freeze blocked owner reads without retry.');
    }

    await load(strict);
    assert.deepEqual(await read(ref), record);
    await sync(db, ref, base, checkpoint, 'sync', epochOne, { count: 0 });
    const resumed = await read(ref);
    assert.equal(resumed.revision, 2);
    assert.equal(resumed.epoch, epochOne);
    assert.deepEqual(resumed.data, base);
    console.log('Resuming strict rules preserved the original version and accepted the pending edit once.');

    const beforeDelete = { base, revision: 2, epoch: epochOne };
    await sync(db, ref, null, beforeDelete, 'delete', epochTwo, { count: 0 });
    const marker = await read(ref);
    assert.equal(marker.status, 'deleted');
    assert.equal(marker.revision, 3);
    assert.equal(marker.epoch, epochTwo);
    assert.ok(!Object.hasOwn(marker, 'data'));
    await load(pause(true));
    await verifyFreeze(marker, true);
    await checkLegacyRead(db, owner, {});
    await load(strict);
    const stale = await sync(db, ref, base, beforeDelete, 'sync', epochOne, { count: 0 });
    assert.equal(stale.review.reason, 'deleted');
    assert.ok(!stale.write);
    assert.deepEqual(await read(ref), marker);
    await deny(setDoc(ref, legacy));
    await deny(deleteDoc(ref));
    console.log('The revision 3 marker survived the freeze and a stale client did not republish.');
  } finally {
    if (env) await env.cleanup();
  }
});
