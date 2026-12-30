// Demonstration only. The caller still owns the app's session checks, storage
// checkpoints, review prompts, size guard, retry policy and deletion fencing.
'use strict';

exports.resolve = async function resolve(tx, doc, db, uid) {
  const current = doc(db, 'users', uid, 'backups', 'v3');
  const legacy = doc(db, 'users', uid, 'backups', 'main');
  const primary = await tx.get(current);
  if (primary.exists()) {
    const raw = primary.data();
    if (raw.version !== 3) throw Error('Unexpected current backup version');
    return { current, retire: null, raw };
  }
  // Never fall back after a read error, a conflict or a deletion marker.
  const old = await tx.get(legacy);
  if (!old.exists()) return { current, retire: null, raw: null };
  const raw = old.data();
  if (raw.version !== 2) throw Error('Unexpected legacy backup version');
  return { current, retire: legacy, raw };
};

exports.stageWrite = function stageWrite(tx, target, plan, serverTimestamp) {
  if (!plan.write) return;
  if (plan.write.version !== 3) throw Error('Unexpected write version');
  tx.set(target.current, { ...plan.write, updatedAt: serverTimestamp() });
  if (target.retire) tx.delete(target.retire);
};
