// Synthetic regression only. No supplied project, account, source path or record.
// FIRESTORE_EMULATOR_HOST=127.0.0.1:18092 node preserve-fixtures.cjs /path/to/checkout
'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { test, before, after } = require('node:test');
const { isDeepStrictEqual: exact } = require('node:util');
const host = '127.0.0.1', port = 18092, projectId = 'demo-song-leader-preservation';
if (process.env.FIRESTORE_EMULATOR_HOST !== host + ':' + port || process.argv.length !== 3)
  throw Error('Requires the local preservation emulator and a checkout root.');
const root = resolve(process.argv[2]);
const deps = createRequire(resolve(root, 'firebase/package.json'));
const { initializeTestEnvironment } = deps('@firebase/rules-unit-testing');
const { doc, getDocFromServer, setDoc, deleteDoc, runTransaction, Timestamp, setLogLevel } = deps('firebase/firestore');
global.window = global;
require(resolve(root, 'library-merge.js'));
require(resolve(root, 'cloud-plan.js'));
const { defaults, decide } = global.SongLeaderPlan;
const freeze = require('node:fs').readFileSync(resolve(__dirname, 'frozen.rules'), 'utf8');
let env;
before(async () => {
  setLogLevel('silent');
  env = await initializeTestEnvironment({ projectId, firestore: { host, port, rules: freeze } });
});
after(async () => env?.cleanup());

const active = {
  app: 'pftl-song-leader', version: 3, status: 'active', revision: 12, epoch: 'a'.repeat(32),
  updatedAt: new Timestamp(1750000100, 123456000),
  data: { ...defaults, favorites: ['12', '15'], uiLanguage: 'es', notes: { '12': 'Prueba ñ' },
    setlists: [{ id: 'test', name: 'Fixture', date: '', items: [{ hymnId: '778' }, { hymnId: '501' }] }] }
};
const marker = { app: active.app, version: 3, status: 'deleted', revision: 13,
  epoch: 'b'.repeat(32), updatedAt: new Timestamp(1750000200, 999999000) };
function check(raw) {
  if (raw?.version !== 3 || !(raw.updatedAt instanceof Timestamp)) throw Error('invalid source');
  // Reuse the actual envelope and nested record validators. Never write normalized data.
  decide({ raw, local: defaults, checkpoint: null, action: 'sync', freshEpoch: 'c'.repeat(32) });
}

async function fixture(source, target, expected, probe) {
  const uid = 'preservation-' + randomUUID();
  const refs = db => ['main', 'v3'].map(name => doc(db, 'users', uid, 'backups', name));
  const denied = promise => assert.rejects(promise, { code: 'permission-denied' });
  const owner = env.authenticatedContext(uid).firestore();
  async function verifyFreeze() {
    for (const ref of refs(owner)) {
      await denied(getDocFromServer(ref));
      await denied(setDoc(ref, active));
      await denied(deleteDoc(ref));
    }
  }
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore(), [old, dest] = refs(db);
    const readBoth = async () => Promise.all([old, dest].map(async r => (await getDocFromServer(r)).data()));
    assert.deepEqual(await readBoth(), [undefined, undefined]);
    if (source) await setDoc(old, source);
    if (target) await setDoc(dest, target);
    await verifyFreeze();
    assert.deepEqual(await readBoth(), [source, target]);

    const attempt = interrupt => runTransaction(db, async tx => {
      const from = (await tx.get(old)).data(), to = (await tx.get(dest)).data();
      if (from && to) throw Error('duplicate');
      if (!from && !to) throw Error('missing');
      check(from || to);
      // A retry may acknowledge the destination only against the original test inventory.
      if (!exact(from || to, expected)) throw Error('inventory mismatch');
      if (!from) return 'already preserved';
      tx.set(dest, from);
      tx.delete(old);
      if (interrupt) throw Error('interrupted');
      return 'committed';
    }, { maxAttempts: 1 });
    await probe(attempt, readBoth);
    await verifyFreeze();
  });
}

for (const raw of [active, marker]) {
  test(raw.status + ' survives abort, commit, lost acknowledgement and repeat under freeze', async () => {
    await fixture(raw, undefined, raw, async (attempt, read) => {
      await assert.rejects(attempt(true), /interrupted/);
      assert.deepEqual(await read(), [raw, undefined]);
      await attempt(false); // Ignore acknowledgement. Recovery relies on the independent read.
      assert.deepEqual(await read(), [undefined, raw]);
      assert.equal(await attempt(false), 'already preserved');
      const [old, dest] = await read();
      assert.equal(old, undefined);
      assert.deepEqual(dest, raw);
      assert.ok(dest.updatedAt.isEqual(raw.updatedAt));
      assert.equal(Object.hasOwn(dest, 'data'), raw.status === 'active');
    });
  });
}

async function refused(source, target, reason) {
  await fixture(source, target, active, async (attempt, read) => {
    await assert.rejects(attempt(false), reason);
    assert.deepEqual(await read(), [source, target]);
  });
}
test('duplicate paths are never overwritten, even if identical', async () => {
  await refused(active, marker, /duplicate/);
  await refused(active, active, /duplicate/);
});
test('missing records and unexpected source or destination require review', async () => {
  await refused(undefined, undefined, /missing/);
  await refused({ ...active, revision: 14 }, undefined, /inventory mismatch/);
  await refused(undefined, { ...active, updatedAt: new Timestamp(1750000100, 123457000) }, /inventory mismatch/);
});
test('malformed metadata, nested content, v2 and contaminated markers stay untouched', async () => {
  for (const bad of [{ ...active, version: 2 }, { ...active, updatedAt: 'not a timestamp' },
    { ...active, epoch: 'short' }, { ...active, revision: 0 }, { ...marker, data: {} },
    { ...active, data: { ...active.data, favorites: ['invalid'] } }]) {
    await refused(bad, undefined, /invalid source|Unsupported backup|Invalid or unsupported library/);
  }
});
