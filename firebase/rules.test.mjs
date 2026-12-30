// Local, disposable Firestore emulator only. See README.md for the test command.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDocFromServer, getDocsFromServer,
  runTransaction, serverTimestamp, setDoc, setLogLevel, Timestamp, updateDoc, writeBatch
} from 'firebase/firestore';

const projectId = 'demo-song-leader';
const host = '127.0.0.1';
const port = 18080;
if (process.env.FIRESTORE_EMULATOR_HOST !== host + ':' + port) {
  throw new Error('Run with the isolated Firestore emulator on 127.0.0.1:18080.');
}

const app = 'pftl-song-leader';
const first = '0123456789abcdef'.repeat(2);
const second = 'ab'.repeat(16);
const third = 'cd'.repeat(16);
const data = {
  favorites: ['7', 'ss:1'], customTags: { '7': ['opening'] }, dontSing: {},
  notes: { '7': 'Fixture' }, transpositions: {}, manualKeys: {}, startNotes: {},
  startNoteDisplay: 'solfege', keepAwake: true, setlists: [], history: [],
  showSupplement: false, darkMode: false, readability: 'large', bibleVersion: 'KJV', uiLanguage: 'en',
  primaryHymnal: 'pftl', multiBookMode: true, enabledHymnals: ['pftl', 'ss'],
  worshipElementsEnabled: true, customSongRoles: ['Welcome'], hiddenDefaultRoles: [],
  hideSearchFooter: false, hideDontSing: true, hideTopicFilters: false,
  quickBuildTemplate: ['Opening', 'Closing']
};
const deleted = (revision = 1, epoch = first) =>
  ({ app, version: 3, status: 'deleted', revision, epoch, updatedAt: serverTimestamp() });
const active = (revision = 1, epoch = first) =>
  ({ ...deleted(revision, epoch), status: 'active', data });
const legacy = { app, version: 2, data, updatedAt: '2026-01-01T00:00:00.000Z' };
const without = (obj, key) => {
  const result = { ...obj };
  delete result[key];
  return result;
};
const denied = promise => assert.rejects(promise, { code: 'permission-denied' });
const path = (uid, name = 'v3') => 'users/' + uid + '/backups/' + name;
const previous = ref => doc(ref.parent, 'main');
const migrate = (ref, value) => writeBatch(ref.firestore)
  .set(ref, value).delete(previous(ref)).commit();
const run = 'rules-' + Date.now() + '-';
let env, guest, outsider;
let sequence = 0;
before(async () => {
  setLogLevel('silent'); // The intentionally denied writes would flood the test log.
  env = await initializeTestEnvironment({
    projectId,
    firestore: { host, port, rules: await readFile(new URL('./firestore.rules', import.meta.url), 'utf8') }
  });
  guest = env.unauthenticatedContext().firestore();
  outsider = env.authenticatedContext(run + 'other').firestore();
});
after(async () => { await env?.cleanup(); });

function owner() {
  const uid = run + sequence++;
  const db = env.authenticatedContext(uid).firestore();
  return { uid, db, ref: doc(db, path(uid)) };
}
// Seed or inspect arbitrary predecessor states only in the disposable emulator.
async function seed(record, name = 'v3') {
  const { uid, ref } = owner();
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path(uid, name)), record));
  return ref;
}
async function inventory(ref) {
  let pair;
  await env.withSecurityRulesDisabled(async ctx => {
    const current = doc(ctx.firestore(), ref.path);
    pair = await Promise.all([previous(current), current].map(async entry =>
      (await getDocFromServer(entry)).data()));
  });
  return pair;
}

test('only the owner can get, create and update v3', async () => {
  const { uid, ref } = owner();
  const others = [guest, outsider].map(db => doc(db, path(uid)));
  assert.equal((await getDocFromServer(ref)).exists(), false);
  for (const foreign of others) {
    await denied(getDocFromServer(foreign));
    await denied(setDoc(foreign, active()));
    await denied(setDoc(foreign, deleted()));
  }
  assert.equal((await getDocFromServer(previous(ref))).exists(), false);
  await denied(setDoc(previous(ref), legacy));
  await denied(setDoc(previous(ref), active()));
  await setDoc(ref, active());
  await denied(getDocFromServer(previous(ref)));
  await denied(setDoc(previous(ref), legacy));
  const current = (await getDocFromServer(ref)).data();
  assert.deepEqual(current.data, data);
  assert.ok(current.updatedAt instanceof Timestamp);
  for (const foreign of others) {
    await denied(getDocFromServer(foreign));
    await denied(setDoc(foreign, active(2)));
    await denied(setDoc(foreign, deleted(2, second)));
    await denied(deleteDoc(foreign));
  }
  await denied(deleteDoc(ref));
  await setDoc(ref, active(2));
});

test('listing, sibling documents, parent records and subcollections stay closed', async () => {
  const { db, uid, ref } = owner();
  await setDoc(ref, active());
  for (const actor of [db, guest, outsider]) {
    await denied(getDocsFromServer(collection(actor, 'users/' + uid + '/backups')));
  }
  for (const name of ['users/' + uid, 'users/' + uid + '/backups/other',
    path(uid) + '/sub/doc', path(uid, 'main') + '/sub/doc', 'other/doc']) {
    await denied(getDocFromServer(doc(db, name)));
    await denied(setDoc(doc(db, name), active()));
  }
});

test('first writes require revision 1, a server timestamp and the exact v3 envelope', async () => {
  const { ref } = owner();
  for (const invalid of [
    legacy, active(0), active(2), active(1.5), active('1'), deleted(2),
    { ...active(), app: 'other' }, { ...active(), version: 4 },
    { ...active(), status: 'obsolete' }, { ...active(), extra: true },
    { ...active(), updatedAt: legacy.updatedAt }, { ...active(), updatedAt: Timestamp.fromMillis(1) },
    { ...deleted(), data }, { ...deleted(), data: null }, { ...deleted(), uid: 'extra' },
    active(1, 'a'.repeat(31)), active(1, first.toUpperCase()), active(1, 'z'.repeat(32)),
    active(1, 1), active(1, first + '0'), active(1, first + '\n')
  ]) await denied(setDoc(ref, invalid));
  for (const record of [active(), deleted()]) {
    for (const key of Object.keys(record)) await denied(setDoc(ref, without(record, key)));
  }
  await setDoc(ref, deleted());
  assert.equal((await getDocFromServer(ref)).data().status, 'deleted');
});

test('the active payload requires all exported fields, types and settings', async () => {
  const { ref } = owner();
  const invalid = d => denied(setDoc(ref, { ...active(), data: d }));
  await invalid(null);
  await invalid([]);
  await invalid({ ...data, unrecognized: 'field' });
  for (const [key, value] of Object.entries(data)) {
    await invalid(without(data, key));
    const wrongType = Array.isArray(value) ? {} : typeof value === 'object' ? [] : 1;
    await invalid({ ...data, [key]: wrongType });
  }
  for (const change of [
    { readability: 'invalid' }, { startNoteDisplay: 'invalid' }, { primaryHymnal: '' },
    { uiLanguage: 'fr' }, { uiLanguage: 'es-MX' }, { uiLanguage: null },
    { bibleVersion: '' }, { enabledHymnals: [] }, { quickBuildTemplate: [] },
    { bibleVersion: 'invalid' }, { primaryHymnal: 'invalid' },
    { enabledHymnals: ['pftl', 'invalid'] }, { enabledHymnals: ['ss', 'ss'] },
    { customSongRoles: Array(7).fill('opening') }
  ]) await invalid({ ...data, ...change });
  await setDoc(ref, { ...active(), data: {
    ...data, readability: 'small', startNoteDisplay: 'numbers', customSongRoles: [],
    favorites: [], notes: {}, customTags: {}, multiBookMode: false
  }});
});

test('old v3 records can gain a language and a previous client cannot drop it', async () => {
  const old = { ...active(), data: without(data, 'uiLanguage') };
  const ref = await seed(old);
  await setDoc(ref, { ...active(2), data: { ...data, uiLanguage: 'es' } });
  await denied(setDoc(ref, { ...active(3), data: old.data }));
  assert.equal((await getDocFromServer(ref)).data().data.uiLanguage, 'es');
  await setDoc(ref, active(3));
  await setDoc(await seed(old), deleted(2, second));
  for (const invalid of [{ ...old.data, uiLanguage: 'future' }, { ...old.data, unknown: 1 }]) {
    await denied(setDoc(await seed({ ...old, data: invalid }), active(2)));
  }
});

test('only an owner can retire a valid v2 document with a paired revision 1', async () => {
  const ref = await seed(legacy, 'main');
  const old = previous(ref);
  assert.deepEqual((await getDocFromServer(old)).data(), legacy);
  assert.equal((await getDocFromServer(ref)).exists(), false);
  for (const db of [guest, outsider]) {
    const foreign = doc(db, ref.path);
    await denied(getDocFromServer(previous(foreign)));
    await denied(getDocFromServer(foreign));
    await denied(deleteDoc(previous(foreign)));
    await denied(migrate(foreign, active()));
  }
  await denied(setDoc(old, legacy));
  await denied(deleteDoc(old));
  await denied(setDoc(ref, active()));
  await denied(setDoc(ref, deleted()));
  for (const bad of [legacy, active(2), deleted(2), { ...active(), data: {} }]) {
    await denied(migrate(ref, bad));
  }
  assert.deepEqual(await inventory(ref), [legacy, undefined]);
  await migrate(ref, active());
  await denied(getDocFromServer(old));
  await denied(setDoc(old, legacy));
  await denied(setDoc(ref, legacy));
  const current = (await getDocFromServer(ref)).data();
  assert.equal(current.revision, 1);
  assert.deepEqual(current.data, data);
  assert.deepEqual(await inventory(ref), [undefined, current]);
});

test('v2 with older settings can migrate and deletion retains only a v3 marker', async () => {
  const partial = await seed({ ...legacy, data: { favorites: ['7'] } }, 'main');
  const expanded = { ...active(), data: { ...data, favorites: ['7'] } };
  await migrate(partial, expanded);
  assert.deepEqual((await getDocFromServer(partial)).data().data, expanded.data);
  await denied(getDocFromServer(previous(partial)));
  const ref = await seed(legacy, 'main');
  await migrate(ref, deleted());
  const marker = (await getDocFromServer(ref)).data();
  assert.equal(marker.status, 'deleted');
  assert.equal(marker.revision, 1);
  assert.equal('data' in marker, false);
  await denied(getDocFromServer(previous(ref)));
  await denied(deleteDoc(ref));
  assert.deepEqual(await inventory(ref), [undefined, marker]);
});

test('unsupported main records and same-path v3 libraries or markers stay locked', async () => {
  for (const old of [
    { ...legacy, app: 'other' }, { ...legacy, data: null }, { ...legacy, data: [] },
    { ...legacy, updatedAt: 1 }, { ...legacy, extra: true }, without(legacy, 'version'),
    { ...legacy, version: '2' }, { ...legacy, version: 4 }, active(12), deleted(13, second)
  ]) {
    const ref = await seed(old, 'main');
    const original = await inventory(ref);
    assert.equal((await getDocFromServer(ref)).exists(), false);
    await denied(getDocFromServer(previous(ref)));
    await denied(deleteDoc(previous(ref)));
    await denied(setDoc(ref, active()));
    await denied(setDoc(previous(ref), active(13)));
    await denied(migrate(ref, active()));
    await denied(migrate(ref, deleted()));
    assert.deepEqual(await inventory(ref), original);
  }
});

test('duplicate paths block restoration, retirement and changes to either record', async () => {
  for (const current of [active(), deleted()]) {
    const ref = await seed(current);
    await env.withSecurityRulesDisabled(ctx =>
      setDoc(doc(ctx.firestore(), previous(ref).path), legacy));
    const original = await inventory(ref);
    await denied(getDocFromServer(previous(ref)));
    await denied(getDocFromServer(ref));
    await denied(setDoc(previous(ref), legacy));
    await denied(deleteDoc(previous(ref)));
    await denied(setDoc(ref, current.status === 'active' ? active(2) : active(2, second)));
    await denied(deleteDoc(ref));
    await denied(migrate(ref, active(2)));
    assert.deepEqual(await inventory(ref), original);
  }
});

test('unknown or ambiguous predecessor versions stay untouched', async () => {
  for (const old of [
    { ...legacy, app: 'other' }, { ...legacy, version: 1 }, { ...legacy, version: '2' },
    { ...legacy, version: 4 }, { ...legacy, extra: true }, without(legacy, 'version'),
    { ...active(), status: 'unknown' }, { ...active(), extra: true },
    { ...deleted(), data }, { ...active(), revision: 0 }
  ]) {
    const ref = await seed(old);
    await denied(setDoc(ref, active()));
    await denied(setDoc(ref, deleted()));
    await denied(setDoc(ref, active(2)));
    await denied(setDoc(ref, deleted(2, second)));
  }
});

test('correctly versioned v3 data can be removed even if it cannot be restored', async () => {
  const ref = await seed({ ...active(), data: null });
  await denied(setDoc(ref, active(2)));
  await denied(setDoc(ref, deleted(2, first)));
  await setDoc(ref, deleted(2, second));
  assert.equal('data' in (await getDocFromServer(ref)).data(), false);
});

test('stale or skipped revisions and changed active epochs are rejected', async () => {
  const { ref } = owner();
  await setDoc(ref, active());
  await denied(setDoc(ref, active(1)));
  await denied(setDoc(ref, active(3)));
  await denied(setDoc(ref, active(2, second)));
  await denied(setDoc(ref, { ...active(2), updatedAt: Timestamp.fromMillis(0) }));
  await denied(updateDoc(ref, { 'data.darkMode': true, updatedAt: serverTimestamp() }));
  await denied(setDoc(ref, { ...active(2), data: without(data, 'favorites') }));
  await setDoc(ref, active(2));
  await denied(setDoc(ref, deleted(2, second)));
  assert.equal((await getDocFromServer(ref)).data().revision, 2);
});

test('deletion removes data and changes epoch, re-enrollment changes it again', async () => {
  const { ref } = owner();
  await setDoc(ref, active());
  await denied(setDoc(ref, deleted(2, first)));
  await denied(setDoc(ref, deleted(2, second), { merge: true }));
  await setDoc(ref, deleted(2, second));
  const marker = (await getDocFromServer(ref)).data();
  assert.equal(marker.status, 'deleted');
  assert.equal('data' in marker, false);
  await denied(deleteDoc(ref));
  await denied(setDoc(ref, legacy));
  await denied(setDoc(ref, active(2, first)));
  await denied(setDoc(ref, active(3, second)));
  await denied(setDoc(ref, deleted(3, third)));
  await setDoc(ref, active(3, third));
  await denied(setDoc(ref, active(4, first)));
  assert.equal((await getDocFromServer(ref)).data().epoch, third);
});

test('two independent clients submitting the same next revision yield one winner', async () => {
  const { ref, uid } = owner();
  const other = doc(env.authenticatedContext(uid).firestore(), path(uid));
  await setDoc(ref, active());
  const writes = [ref, other].map((target, i) =>
    setDoc(target, { ...active(2), data: { ...data, favorites: [String(i)] } }));
  const results = await Promise.allSettled(writes);
  const winner = results.findIndex(r => r.status === 'fulfilled');
  assert.ok(winner >= 0);
  assert.equal(results[1 - winner].reason?.code, 'permission-denied');
  const final = (await getDocFromServer(ref)).data();
  assert.equal(final.revision, 2);
  assert.deepEqual(final.data.favorites, [String(winner)]);
});

test('app planner and real SDK transactions migrate, merge, pause and re-enroll', {
  timeout: 30000
}, async t => {
  // Load the actual browser modules without loading the live Firebase config.
  globalThis.window = globalThis;
  try {
    await import('../library-merge.js');
    await import('../cloud-plan.js');
  } finally {
    delete globalThis.window;
  }
  const { decide, defaults, runWithRetry } = globalThis.SongLeaderPlan;
  const phone = await seed({ ...legacy, data: { favorites: [7] } }, 'main');
  const tablet = doc(env.authenticatedContext(phone.path.split('/')[1]).firestore(), phone.path);
  const read = async () => (await getDocFromServer(phone)).data();
  const checkpoint = raw => ({ base: raw.data, revision: raw.revision, epoch: raw.epoch });
  function sync(ref, input, afterRead) {
    return runWithRetry(markWriting => runTransaction(ref.firestore, async tx => {
      const snap = await tx.get(ref);
      const source = snap.exists() ? null : await tx.get(previous(ref));
      const raw = snap.exists() ? snap.data() : source.exists() ? source.data() : null;
      if (raw) assert.equal(raw.version, snap.exists() ? 3 : 2);
      if (afterRead) await afterRead(raw);
      const plan = decide({ action: 'sync', local: defaults, freshEpoch: first, ...input, raw });
      if (plan.write) {
        markWriting();
        tx.set(ref, { ...plan.write, updatedAt: serverTimestamp() });
        if (source?.exists()) tx.delete(previous(ref));
      }
      return plan;
    }));
  }

  await sync(phone, {});
  const initial = await read();
  assert.deepEqual(await inventory(phone), [undefined, initial]);
  await denied(getDocFromServer(previous(tablet)));
  assert.equal(initial.version, 3);
  assert.equal(initial.revision, 1);
  assert.equal(initial.epoch, first);
  assert.deepEqual(initial.data, { ...defaults, favorites: ['7'] });

  // Hold each first attempt until both clients have read revision 1. On retry
  // the application must read the new revision and recompute its merge.
  let release;
  const bothRead = new Promise(resolve => { release = resolve; });
  const reads = [];
  const waitForBoth = async raw => {
    reads.push(raw.revision);
    if (reads.length === 2) release();
    await bothRead;
  };
  const shared = checkpoint(initial);
  await Promise.all([
    sync(phone, {
      checkpoint: shared, local: { ...shared.base, favorites: ['7', '8'], darkMode: true, uiLanguage: 'es' }
    }, waitForBoth),
    sync(tablet, {
      checkpoint: shared, local: { ...shared.base, favorites: ['7', 'ss:1'], notes: { '7': 'Tablet' } }
    }, waitForBoth)
  ]);
  t.diagnostic('Concurrent transaction reads by revision: ' + reads.join(', '));
  assert.deepEqual(reads.slice(0, 2), [1, 1]);
  assert.ok(reads.includes(2));
  const merged = await read();
  assert.equal(merged.revision, 3);
  assert.equal(merged.epoch, first);
  assert.deepEqual(merged.data, {
    ...initial.data, darkMode: true, uiLanguage: 'es', notes: { '7': 'Tablet' }, favorites: ['7', '8', 'ss:1']
  });

  const current = { checkpoint: checkpoint(merged), local: merged.data };
  const clean = await sync(phone, current);
  assert.equal(clean.write, undefined);
  assert.deepEqual(await read(), merged);

  const stale = { checkpoint: shared, local: { ...initial.data, notes: { '7': 'Old phone' } } };
  const conflict = await sync(phone, stale);
  assert.equal(conflict.review.reason, 'conflict');
  assert.equal(conflict.write, undefined);
  assert.deepEqual(await read(), merged);

  await sync(phone, { ...current, action: 'delete', freshEpoch: second });
  const marker = await read();
  assert.equal(marker.revision, 4);
  assert.equal(marker.epoch, second);
  assert.equal(marker.status, 'deleted');
  assert.equal('data' in marker, false);
  const paused = await sync(tablet, stale);
  assert.equal(paused.review.reason, 'deleted');
  assert.equal(paused.write, undefined);
  assert.deepEqual(await read(), marker);

  const replacement = { ...defaults, favorites: ['42'] };
  await sync(phone, {
    action: 'resume', expected: paused.review.remote, freshEpoch: third, local: replacement
  });
  const resumed = await read();
  assert.equal(resumed.revision, 5);
  assert.equal(resumed.epoch, third);
  assert.equal(resumed.status, 'active');
  assert.deepEqual(resumed.data, replacement);
  const oldDevice = await sync(tablet, stale);
  assert.equal(oldDevice.review.reason, 'generation');
  assert.equal(oldDevice.write, undefined);
  assert.deepEqual(await read(), resumed);

  // A permanent policy denial must remain visible. Only writes get a single
  // additional transaction attempt, never authorization failures on read.
  let attempts = 0;
  await denied(runWithRetry(markWriting => {
    attempts++;
    return runTransaction(phone.firestore, async tx => {
      await tx.get(phone);
      markWriting();
      tx.set(phone, active(6, first)); // Revision is current, epoch is obsolete.
    });
  }));
  assert.equal(attempts, 2);
  attempts = 0;
  await denied(runWithRetry(() => {
    attempts++;
    return getDocFromServer(doc(outsider, phone.path));
  }));
  assert.equal(attempts, 1);
  assert.deepEqual(await read(), resumed);
});
