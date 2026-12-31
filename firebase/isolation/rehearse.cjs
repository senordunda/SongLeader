// Firestore emulator only. No prod or staging configuration is loaded.
'use strict';
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { resolve, stageWrite } = require('./paths.cjs');

const projectId = 'demo-song-leader-isolation';
const host = '127.0.0.1';
const port = 18091;
if (process.env.FIRESTORE_EMULATOR_HOST !== host + ':' + port) {
  throw Error('Use only the dedicated emulator on 127.0.0.1:18091.');
}
if (process.argv.length !== 4) throw Error('Pass checkout roots for candidate and v64.');
const root = path.resolve(process.argv[2]);
const old = path.resolve(process.argv[3]);
const dependencies = createRequire(path.join(root, 'firebase', 'package.json'));
const { initializeTestEnvironment } = dependencies('@firebase/rules-unit-testing');
const { doc, getDocFromServer, setDoc, deleteDoc, runTransaction, serverTimestamp,
  collection, getDocsFromServer, setLogLevel, writeBatch } = dependencies('firebase/firestore');
global.window = global;
require(path.join(root, 'library-merge.js'));
require(path.join(root, 'cloud-plan.js'));
const { decide, runWithRetry, defaults } = global.SongLeaderPlan;
const rules = readFileSync(path.join(root, 'firebase', 'firestore.rules'), 'utf8');
console.log('Isolation policy SHA-256', createHash('sha256').update(rules).digest('hex'));
const frozen = readFileSync(path.join(__dirname, 'frozen.rules'), 'utf8');
let env;
async function policy(value) {
  if (env) await env.cleanup();
  env = await initializeTestEnvironment({ projectId, firestore: { host, port, rules: value } });
}
before(async () => { setLogLevel('silent'); await policy(rules); });
after(async () => env?.cleanup());

const base = { ...defaults, favorites: ['12'], notes: { '12': 'Fixture' } };
const legacy = { version: 2, app: 'pftl-song-leader', data: { favorites: ['12'] },
  updatedAt: '2026-01-01T00:00:00Z' };
const epochOne = 'a'.repeat(32);
const epochTwo = 'b'.repeat(32);
const epochThree = 'c'.repeat(32);
const active = revision => ({ app: legacy.app, version: 3, status: 'active',
  epoch: epochOne, revision, updatedAt: serverTimestamp(), data: base });
const deny = promise => assert.rejects(promise, { code: 'permission-denied' });
const read = async ref => (await getDocFromServer(ref)).data();
function refs(db, uid) {
  const child = id => doc(db, 'users', uid, 'backups', id);
  return { db, uid, main: child('main'), v3: child('v3'), extra: child('extra') };
}
function owner(uid = randomUUID()) {
  return refs(env.authenticatedContext(uid).firestore(), uid);
}
// Privileged fixture access only in the isolated local emulator.
const inspect = async uid => {
  let values;
  await env.withSecurityRulesDisabled(async ctx => {
    const r = refs(ctx.firestore(), uid);
    values = { main: await read(r.main), v3: await read(r.v3) };
  });
  return values;
};
const seed = async (uid, data = legacy) =>
  env.withSecurityRulesDisabled(ctx => setDoc(refs(ctx.firestore(), uid).main, data));
function pair(r, value, target = r.v3) {
  const batch = writeBatch(r.db);
  return batch.set(target, value).delete(r.main).commit();
}
async function sync(r, { local = defaults, checkpoint = null, action = 'sync', expected,
                         freshEpoch = epochOne, onRead = () => {} } = {}) {
  return runWithRetry(mark => runTransaction(r.db, async tx => {
    const target = await resolve(tx, doc, r.db, r.uid);
    await onRead(target.raw);
    const plan = decide({ raw: target.raw, local, checkpoint, action, expected, freshEpoch });
    if (plan.write) mark();
    stageWrite(tx, target, plan, serverTimestamp);
    return plan;
  }));
}
const checkpoint = x => ({ revision: x.revision, epoch: x.epoch, base: x.data });

// Extract only the historical sign-in coordinator. Use server reads, synthetic
// local state and a recording restore callback. Never boot the old Firebase app.
async function oldSignIn(r) {
  const source = readFileSync(path.join(old, 'cloud-sync.js'), 'utf8');
  const start = source.indexOf('const LAST_SYNC_KEY =');
  const end = source.indexOf('function scheduleDebouncedSync()');
  assert.ok(start > 0 && end > start);
  const coordinator = source.slice(start, end);
  assert.doesNotMatch(coordinator, /initializeApp|firebaseConfig|https?:/);
  const restores = [], errors = [];
  const status = { classList: { toggle() {} } };
  const context = {
    db: r.db, doc, getDoc: getDocFromServer, owner: r.uid,
    document: { getElementById: () => status },
    localStorage: { getItem: () => null, setItem() {} },
    window: { SongLeaderCloudBridge: {
      getBackupPayload: () => ({ app: legacy.app, version: 2, data: {} }),
      hasMeaningfulLocalData: () => false,
      applyBackupData: value => { restores.push(value); }
    } },
    console: { error: (message, err) => errors.push(err.code) }
  };
  await require('node:vm').runInNewContext(coordinator + '\npullOrReconcileOnSignIn({uid: owner})', context);
  return { restores, errors, status: status.textContent };
}
async function isolated(r) {
  await deny(read(r.main));
  const result = await oldSignIn(r);
  assert.deepEqual(result.errors, ['permission-denied']);
  assert.deepEqual(result.restores, []);
  assert.match(result.status, /^Sync error/);
  await deny(setDoc(r.main, legacy));
  await deny(deleteDoc(r.main));
  await deny(setDoc(r.v3, legacy));
  await deny(deleteDoc(r.v3));
}

test('v64 reads only v2 before migration and receives no restore after atomic cutover', async () => {
  const r = owner();
  await seed(r.uid);
  assert.deepEqual((await oldSignIn(r)).restores, [legacy.data]);
  await deny(setDoc(r.main, legacy));
  await deny(deleteDoc(r.main));
  const migrated = await sync(r);
  const now = await read(r.v3);
  assert.equal(now.revision, 1);
  assert.deepEqual(now.data, { ...defaults, ...legacy.data });
  assert.deepEqual(now.data, migrated.data);
  assert.deepEqual(await inspect(r.uid), { main: undefined, v3: now });
  await isolated(r);
  const clean = await sync(r, { checkpoint: checkpoint(now), local: now.data });
  assert.ok(!clean.write);
  assert.deepEqual(await read(r.v3), now);
});

test('standalone changes, malformed successors and failure in a third write roll back the whole batch', async () => {
  const r = owner();
  await seed(r.uid);
  await deny(setDoc(r.v3, active(1)));
  await deny(deleteDoc(r.main));
  for (const bad of [legacy, active(2), { ...active(1), data: {} }, { ...active(1), status: 'deleted' }]) {
    await deny(pair(r, bad));
  }
  await deny(writeBatch(r.db).delete(r.main).set(r.v3, active(1)).set(r.extra, { fail: true }).commit());
  await assert.rejects(runTransaction(r.db, async tx => {
    await tx.get(r.main);
    tx.set(r.v3, active(1)); tx.delete(r.main);
    throw Error('Cancelled before commit');
  }), /Cancelled before commit/);
  assert.deepEqual(await inspect(r.uid), { main: legacy, v3: undefined });
});

test('anonymous, wrong owner and cross-account migration cannot write either path', async () => {
  const r = owner();
  await seed(r.uid);
  const other = owner();
  for (const db of [env.unauthenticatedContext().firestore(), other.db]) {
    const wrong = refs(db, r.uid);
    await deny(read(wrong.main));
    await deny(read(wrong.v3));
    await deny(pair(wrong, active(1)));
    await deny(setDoc(wrong.v3, active(1)));
    await deny(deleteDoc(wrong.main));
  }
  await deny(pair(r, active(1), refs(r.db, other.uid).v3));
  await deny(getDocsFromServer(collection(r.db, 'users/' + r.uid + '/backups')));
  await deny(read(r.extra));
  assert.deepEqual(await inspect(r.uid), { main: legacy, v3: undefined });
  assert.deepEqual(await inspect(other.uid), { main: undefined, v3: undefined });
  await sync(r);
  const wrong = refs(other.db, r.uid);
  await deny(read(wrong.v3));
  await deny(setDoc(wrong.v3, active(2)));
  await deny(deleteDoc(wrong.v3));
});

test('fresh accounts stay empty until edited and then write v3 only', async () => {
  const r = owner();
  assert.equal((await sync(r)).empty, true);
  assert.deepEqual(await inspect(r.uid), { main: undefined, v3: undefined });
  await deny(setDoc(r.main, legacy));
  await deny(setDoc(r.v3, active(2)));
  await sync(r, { local: base });
  const now = await read(r.v3);
  assert.equal(now.revision, 1);
  assert.deepEqual(now.data, base);
  await isolated(r);
  const changed = { ...base, uiLanguage: 'es' };
  await sync(r, { checkpoint: checkpoint(now), local: changed });
  const latest = await read(r.v3);
  assert.deepEqual(latest.data, changed);
  assert.equal(latest.revision, 2);
  assert.equal(latest.epoch, now.epoch);
  await deny(setDoc(r.v3, active(2)));
  assert.deepEqual(await inspect(r.uid), { main: undefined, v3: latest });
});

test('deleting v2 directly, deleting v3 and opting out before first backup retain isolated markers', async () => {
  for (const kind of ['legacy', 'active', 'empty']) {
    const r = owner();
    if (kind === 'legacy') await seed(r.uid);
    if (kind === 'active') await sync(r, { local: base });
    const stale = await read(r.v3);
    await sync(r, { action: 'delete', local: null, freshEpoch: epochTwo });
    const marker = await read(r.v3);
    assert.equal(marker.status, 'deleted');
    assert.equal(marker.revision, stale ? 2 : 1);
    assert.equal(marker.epoch, epochTwo);
    assert.ok(!Object.hasOwn(marker, 'data'));
    assert.deepEqual(await inspect(r.uid), { main: undefined, v3: marker });
    await isolated(r);
    const pending = await sync(r, { local: base, checkpoint: stale && checkpoint(stale) });
    assert.equal(pending.review.reason, 'deleted');
    assert.deepEqual(await read(r.v3), marker);
    await deny(setDoc(r.v3, { ...active(marker.revision + 1), epoch: epochTwo }));
    await sync(r, { action: 'resume', local: base, expected: pending.review.remote, freshEpoch: epochThree });
    const resumed = await read(r.v3);
    assert.equal(resumed.epoch, epochThree);
    assert.equal(resumed.revision, marker.revision + 1);
    await isolated(r);
    if (stale) {
      const late = await sync(r, { local: base, checkpoint: checkpoint(stale) });
      assert.equal(late.review.reason, 'generation');
      assert.deepEqual(await read(r.v3), resumed);
    }
  }
});

test('ambiguous first sync and unreadable legacy records stay untouched', async () => {
  const r = owner();
  await seed(r.uid);
  assert.equal((await sync(r, { local: base })).review.reason, 'first');
  assert.deepEqual(await inspect(r.uid), { main: legacy, v3: undefined });
  for (const invalid of [{ ...legacy, data: 5 }, { ...legacy, version: 4 }, { ...legacy, extra: true }]) {
    const x = owner();
    await seed(x.uid, invalid);
    await deny(sync(x));
    await deny(pair(x, active(1)));
    assert.deepEqual(await inspect(x.uid), { main: invalid, v3: undefined });
  }
  const x = owner(), bad = { ...legacy, data: { favorites: ['invalid'] } };
  await seed(x.uid, bad);
  await assert.rejects(sync(x), /Invalid or unsupported library/);
  assert.deepEqual(await inspect(x.uid), { main: bad, v3: undefined });
});

test('overlapping first syncs converge on the single committed revision', async () => {
  const first = owner(), second = owner(first.uid);
  await seed(first.uid);
  let release, signal;
  const hold = new Promise(ok => { release = ok; });
  const reached = new Promise(ok => { signal = ok; });
  const seen = [];
  const waitAtFirstRead = async raw => {
    seen.push(raw.version);
    if (seen.length === 1) { signal(); await hold; }
  };
  const delayed = sync(first, { onRead: waitAtFirstRead });
  await Promise.race([reached, delayed]);
  try {
    const winner = await sync(second, { freshEpoch: epochTwo });
    assert.equal(winner.write.revision, 1);
  } finally { release(); }
  const late = await delayed;
  assert.ok(!late.write);
  assert.deepEqual(seen, [2, 3]);
  const saved = await read(first.v3);
  assert.equal(saved.epoch, epochTwo);
  assert.equal(saved.revision, 1);
  assert.deepEqual(late.data, saved.data);
  assert.deepEqual(await inspect(first.uid), { main: undefined, v3: saved });
});

test('unexpected same-path v3 or a duplicate legacy copy requires operator review', async () => {
  const marker = { ...active(3), status: 'deleted', epoch: epochTwo };
  delete marker.data;
  for (const record of [active(1), marker]) {
    const x = owner();
    await seed(x.uid, record);
    const saved = await inspect(x.uid);
    await deny(sync(x));
    await deny(pair(x, active(1)));
    await isolated(x);
    assert.deepEqual(await inspect(x.uid), saved);
  }
  const r = owner();
  await sync(r, { local: base });
  await seed(r.uid);
  const original = await inspect(r.uid);
  await deny(read(r.main));
  await deny(read(r.v3));
  await deny(sync(r));
  await deny(setDoc(r.v3, active(2)));
  await deny(pair(r, active(2)));
  await deny(deleteDoc(r.main));
  assert.deepEqual(await inspect(r.uid), original);
});

test('a duplicate cannot silently replace the device or mask a deletion marker', async () => {
  for (const kind of ['active', 'deleted']) {
    const r = owner();
    await sync(r, { local: base });
    if (kind === 'deleted') await sync(r, { action: 'delete', local: null, freshEpoch: epochTwo });
    await seed(r.uid, { ...legacy, data: { favorites: ['18'] } });
    const original = await inspect(r.uid);
    assert.equal(original.v3.status, kind);
    await deny(read(r.v3));
    await isolated(r);
    await deny(sync(r));
    await deny(sync(r, { action: 'delete', local: null, freshEpoch: epochThree }));
    await deny(pair(r, active(2)));
    assert.deepEqual(await inspect(r.uid), original);
  }
});

test('maintenance freeze preserves both migrated and pending accounts, then resumes forward', async () => {
  const pending = owner(), migrated = owner();
  await seed(pending.uid); await seed(migrated.uid);
  await sync(migrated);
  const saved = await inspect(migrated.uid);
  try {
    await policy(frozen);
    for (const uid of [pending.uid, migrated.uid]) {
      const r = owner(uid);
      await deny(sync(r));
      await deny(pair(r, active(1)));
      await deny(read(r.main));
      await deny(read(r.v3));
    }
  } finally { await policy(rules); }
  assert.deepEqual(await inspect(pending.uid), { main: legacy, v3: undefined });
  assert.deepEqual(await inspect(migrated.uid), saved);
  await sync(owner(pending.uid));
  const r = owner(migrated.uid);
  await sync(r, { local: base, checkpoint: checkpoint(saved.v3) });
  assert.equal((await read(r.v3)).revision, 2);
  await isolated(r);
});
