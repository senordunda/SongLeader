// Local-only Firestore release drill. See ROLLOUT.md for setup and limitations.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const { resolve, stageWrite } = require('./isolation/paths.cjs');

const projectId = 'demo-song-leader-freeze';
const host = '127.0.0.1';
const port = 18089;
if (process.env.FIRESTORE_EMULATOR_HOST !== host + ':' + port) {
  throw Error('Use only the isolated Firestore emulator on 127.0.0.1:18089.');
}
if (process.argv.length !== 4) throw Error('Pass checkout roots for candidate and v64.');
const root = path.resolve(process.argv[2]);
const old = path.resolve(process.argv[3]);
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
// In the disposable emulator only, keep the candidate's exact read predicate
// during a write pause. A simple owner-only grant could expose a v3 backup
// on main or silently return a missing main to a legacy client.
const readOnly = strict.replace(/allow (?:create|update|delete): if [^;]+;/g, '');
assert.deepEqual(readOnly.match(/\ballow\s+[^:]+:/g), ['allow get:']);
const frozen = readFileSync(path.join(__dirname, 'isolation', 'frozen.rules'), 'utf8');
const base = { ...defaults, favorites: ['12'], notes: { '12': 'Fixture' } };
const legacy = { version: 2, app: 'pftl-song-leader', data: { favorites: ['12'] },
  updatedAt: '2026-01-01T00:00:00Z' };
const epochOne = 'a'.repeat(32);
const epochTwo = 'b'.repeat(32);
const active = revision => ({ app: legacy.app, version: 3, status: 'active',
  epoch: epochOne, revision, updatedAt: serverTimestamp(), data: base });
const deny = promise => assert.rejects(promise, { code: 'permission-denied' });
const read = async ref => (await getDocFromServer(ref)).data();
const backup = (uid, name) => 'users/' + uid + '/backups/' + name;

// Check of the v64 sign-in coordinator. Exclude the old Firebase
// initialization, inject the emulator, a clean browser and an observing UI.
// The app bridge receives the chosen payload without writing browser storage.
async function checkLegacyRead(db, owner, expected) {
  const source = readFileSync(path.join(old, 'cloud-sync.js'), 'utf8');
  const start = source.indexOf('const LAST_SYNC_KEY =');
  const end = source.indexOf('function scheduleDebouncedSync()');
  assert.ok(start > 0 && end > start);
  const coordinator = source.slice(start, end);
  assert.doesNotMatch(coordinator, /initializeApp|firebaseConfig|https?:/);
  const restores = [], errors = [];
  const status = { classList: { toggle() {} } };
  const sandbox = {
    db, doc, getDoc: getDocFromServer, owner,
    document: { getElementById: () => status },
    localStorage: { getItem: () => null, setItem() {} },
    window: { SongLeaderCloudBridge: {
      getBackupPayload: () => ({ app: legacy.app, version: 2, data: {} }),
      hasMeaningfulLocalData: () => false,
      applyBackupData: value => { restores.push(value); }
    } },
    console: { error: (message, err) => errors.push(err.code) }
  };
  const run = require('node:vm').runInNewContext;
  await run(coordinator + '\npullOrReconcileOnSignIn({uid: owner})', sandbox);
  if (expected === undefined) {
    assert.deepEqual(errors, ['permission-denied']);
    assert.deepEqual(restores, []);
    assert.match(status.textContent, /^Sync error/);
  } else {
    assert.deepEqual(errors, []);
    assert.deepEqual(restores, [expected]);
    assert.match(status.textContent, /^Restored from cloud/);
  }
}

// Exercise the production planner and bounded refusal retry inside a real
// SDK transaction. This isolates the backend contract from UI and storage.
async function sync(db, uid, local, checkpoint, action, freshEpoch, attempts) {
  return runWithRetry(markWriting => runTransaction(db, async tx => {
    attempts.count++;
    const target = await resolve(tx, doc, db, uid);
    const plan = decide({ raw: target.raw, local, checkpoint, action, freshEpoch });
    if (plan.write) markWriting();
    stageWrite(tx, target, plan, serverTimestamp);
    return plan;
  }, { maxAttempts: 1 }));
}

test('pause, migrate, freeze in an incident, restore and protect deletion', async () => {
  setLogLevel('silent');
  const prefix = 'synthetic-' + Date.now();
  const owner = prefix + '-owner';
  const other = prefix + '-other';
  let env, db, main, v3;
  async function load(rules) {
    if (env) await env.cleanup();
    env = await initializeTestEnvironment({ projectId, firestore: { host, port, rules } });
    db = env.authenticatedContext(owner).firestore();
    main = doc(db, backup(owner, 'main'));
    v3 = doc(db, backup(owner, 'v3'));
    const outsider = env.authenticatedContext(other).firestore();
    for (const client of [env.unauthenticatedContext().firestore(), outsider]) {
      for (const name of ['main', 'v3']) {
        const wrong = doc(client, backup(owner, name));
        await deny(read(wrong));
        await deny(setDoc(wrong, name === 'main' ? legacy : active(1)));
        await deny(deleteDoc(wrong));
      }
    }
    await deny(getDocsFromServer(collection(db, 'users/' + owner + '/backups')));
  }
  // Test both paths even when the owner can't read either one.
  async function verifyStored(record) {
    await env.withSecurityRulesDisabled(async ctx => {
      const admin = ctx.firestore();
      const stored = name => read(doc(admin, backup(owner, name)));
      assert.deepEqual(await stored('main'), record.version === 2 ? record : undefined);
      assert.deepEqual(await stored('v3'), record.version === 3 ? record : undefined);
    });
  }
  async function verifyFreeze(record, allowRead) {
    const empty = env.authenticatedContext(other).firestore();
    await deny(setDoc(doc(empty, backup(other, 'v3')), active(1)));
    if (allowRead && record.version === 2) assert.deepEqual(await read(main), record);
    else await deny(read(main));
    if (allowRead) assert.deepEqual(await read(v3), record.version === 3 ? record : undefined);
    else await deny(read(v3));
    await checkLegacyRead(db, owner, allowRead && record.version === 2 ? record.data : undefined);
    for (const ref of [main, v3]) {
      await deny(setDoc(ref, legacy));
      await deny(setDoc(ref, active((record.revision || 0) + 1)));
      await deny(deleteDoc(ref));
    }
    await verifyStored(record);
  }
  try {
    await load(readOnly);
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), main.path), legacy));
    for (const allowRead of [true, false]) {
      if (!allowRead) await load(frozen);
      await verifyFreeze(legacy, allowRead);
      const attempts = { count: 0 };
      await deny(sync(db, owner, defaults, null, 'sync', epochOne, attempts));
      assert.equal(attempts.count, allowRead ? 2 : 1);
      await verifyStored(legacy);
    }
    console.log('Both pauses blocked migration. Only the read-only pause let v64 restore v2.');

    await load(strict);
    const upgraded = await sync(db, owner, defaults, null, 'sync', epochOne, { count: 0 });
    const record = await read(v3);
    assert.equal(record.version, 3);
    assert.equal(record.revision, 1);
    assert.equal(record.epoch, epochOne);
    assert.deepEqual(record.data, { ...defaults, favorites: ['12'] });
    assert.deepEqual(record.data, upgraded.data);
    await verifyStored(record);
    await checkLegacyRead(db, owner, undefined);
    await deny(setDoc(main, legacy));
    await deny(deleteDoc(main));
    console.log('Strict rules migrated v2 to revision 1 and rejected legacy reads and writes.');

    const checkpoint = { base: record.data, revision: 1, epoch: epochOne };
    for (const allowRead of [true, false]) {
      await load(allowRead ? readOnly : frozen);
      await verifyFreeze(record, allowRead);
      const attempts = { count: 0 };
      await deny(sync(db, owner, base, checkpoint, 'sync', epochOne, attempts));
      assert.equal(attempts.count, allowRead ? 2 : 1);
      await verifyStored(record);
      console.log(allowRead ? 'One fresh retry after a refused write.' : 'Full freeze blocked owner reads without retry.');
    }

    await load(strict);
    assert.deepEqual(await read(v3), record);
    await sync(db, owner, base, checkpoint, 'sync', epochOne, { count: 0 });
    const resumed = await read(v3);
    assert.equal(resumed.revision, 2);
    assert.equal(resumed.epoch, epochOne);
    assert.deepEqual(resumed.data, base);
    console.log('Resuming strict rules preserved the original epoch and accepted the pending edit once.');

    const beforeDelete = { base, revision: 2, epoch: epochOne };
    await sync(db, owner, null, beforeDelete, 'delete', epochTwo, { count: 0 });
    const marker = await read(v3);
    assert.equal(marker.status, 'deleted');
    assert.equal(marker.revision, 3);
    assert.equal(marker.epoch, epochTwo);
    assert.ok(!Object.hasOwn(marker, 'data'));
    await checkLegacyRead(db, owner, undefined);
    for (const allowRead of [true, false]) {
      await load(allowRead ? readOnly : frozen);
      await verifyFreeze(marker, allowRead);
    }
    await load(strict);
    const stale = await sync(db, owner, base, beforeDelete, 'sync', epochOne, { count: 0 });
    assert.equal(stale.review.reason, 'deleted');
    assert.ok(!stale.write);
    assert.deepEqual(await read(v3), marker);
    await deny(setDoc(main, legacy));
    await deny(deleteDoc(v3));
    await verifyStored(marker);
    console.log('The revision 3 marker survived both pauses without a legacy restore or stale republication.');
  } finally {
    if (env) await env.cleanup();
  }
});
