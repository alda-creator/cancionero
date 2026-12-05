'use strict';

const assert = require('node:assert/strict');
require('../js/production-firestore-sync.js');

const createWorker = global.CancioneroProductionFirestoreSyncFactory;

function createHarness(initialOperations, options) {
  const settings = options || {};
  const auth = { currentUser: settings.user || null };
  const pending = initialOperations.slice();
  const writes = [];
  let failWrite = settings.failWrite || null;
  let onWrite = settings.onWrite || null;

  const store = {
    async getPendingForAccount(uid) {
      return pending.filter(operation => operation.authUid === uid).map(operation => ({ ...operation }));
    },
    async acknowledgePending(id, operationId, operationUid, getActiveUid, confirmed) {
      assert.equal(confirmed, true);
      if (operationUid !== getActiveUid()) throw new Error('La cuenta activa cambió');
      const index = pending.findIndex(item =>
        item.firestoreId === id && item.operationId === operationId && item.authUid === operationUid);
      if (index < 0) return { acknowledged: false };
      pending.splice(index, 1);
      return { acknowledged: true };
    }
  };

  const songsCollection = {
    doc(id) {
      return {
        async set(data, options) {
          writes.push({ type: 'set', id, data, options });
          if (onWrite) await onWrite(auth, id);
          if (failWrite) throw failWrite;
        },
        async delete() {
          writes.push({ type: 'delete', id });
          if (onWrite) await onWrite(auth, id);
          if (failWrite) throw failWrite;
        }
      };
    }
  };

  const worker = createWorker({
    auth, songsCollection, store,
    isOnline: () => settings.online !== false,
    allowDelete: settings.allowDelete
  });
  return { auth, pending, writes, worker, setFailure(error) { failWrite = error; } };
}

async function run() {
  const operationA = {
    type: 'set', firestoreId: 'community-1', authUid: 'google-A',
    operationId: 'op-A-1', data: { title: 'Actualización A', lyrics: 'Letra íntegra' }
  };
  const operationB = {
    type: 'set', firestoreId: 'community-2', authUid: 'google-B',
    operationId: 'op-B-1', data: { title: 'Actualización B' }
  };
  const googleUser = {
    uid: 'google-A', email: 'a@example.com', emailVerified: true,
    providerData: [{ providerId: 'google.com' }]
  };

  const offline = createHarness([operationA], { user: googleUser, online: false });
  assert.equal((await offline.worker.sync()).status, 'offline');
  assert.equal(offline.writes.length, 0);
  assert.equal(offline.pending.length, 1);

  const anonymous = createHarness([operationA], {
    user: { uid: 'anon', emailVerified: false, providerData: [{ providerId: 'anonymous' }] }
  });
  assert.equal((await anonymous.worker.sync()).status, 'authentication-required');
  assert.equal(anonymous.writes.length, 0);

  const unverifiedGoogle = createHarness([operationA], {
    user: { ...googleUser, emailVerified: false }
  });
  assert.equal((await unverifiedGoogle.worker.sync()).status, 'authentication-required');

  const valid = createHarness([operationA, operationB], { user: googleUser });
  const success = await valid.worker.sync();
  assert.equal(success.status, 'complete');
  assert.equal(success.attempted, 1);
  assert.equal(success.acknowledged, 1);
  assert.equal(success.remaining, 0);
  assert.deepEqual(valid.writes, [{
    type: 'set', id: 'community-1',
    data: operationA.data, options: { merge: true }
  }]);
  assert.equal(valid.pending.length, 1,
    'La operación de otra cuenta nunca debe enviarse ni retirarse.');

  const failed = createHarness([operationA], {
    user: googleUser, failWrite: Object.assign(new Error('network unavailable'), { code: 'unavailable' })
  });
  const failedResult = await failed.worker.sync();
  assert.equal(failedResult.status, 'partial-or-blocked');
  assert.equal(failedResult.acknowledged, 0);
  assert.equal(failed.pending.length, 1,
    'Un error de red conserva el pendiente para reintentar.');
  assert.equal(failedResult.blocked, 'unavailable');

  const switched = createHarness([operationA], {
    user: googleUser,
    onWrite(auth) {
      auth.currentUser = {
        uid: 'google-B', emailVerified: true,
        providerData: [{ providerId: 'google.com' }]
      };
    }
  });
  const switchedResult = await switched.worker.sync();
  assert.equal(switchedResult.status, 'partial-or-blocked');
  assert.equal(switchedResult.acknowledged, 0);
  assert.equal(switched.pending.length, 1,
    'Si la cuenta cambia después del commit, la cola original permanece para reintento.');
  assert.match(String(switchedResult.blocked), /cuenta activa cambió/);

  const deleteOperation = {
    type: 'delete', firestoreId: 'community-3', authUid: 'google-A',
    operationId: 'delete-A-1', data: {}
  };
  const deleteDenied = createHarness([deleteOperation], { user: googleUser });
  const deniedResult = await deleteDenied.worker.sync();
  assert.equal(deniedResult.blocked, 'delete-not-authorized-by-client-policy');
  assert.equal(deleteDenied.writes.length, 0);
  assert.equal(deleteDenied.pending.length, 1);

  const deleteAllowed = createHarness([deleteOperation], {
    user: googleUser, allowDelete: async user => user.uid === 'google-A'
  });
  const deleteResult = await deleteAllowed.worker.sync();
  assert.equal(deleteResult.status, 'complete');
  assert.deepEqual(deleteAllowed.writes, [{ type: 'delete', id: 'community-3' }]);
  assert.equal(deleteAllowed.pending.length, 0);

  const invalidOperation = createHarness([{
    ...operationA, type: 'unexpected'
  }], { user: googleUser });
  const invalidResult = await invalidOperation.worker.sync();
  assert.equal(invalidResult.blocked, 'unsupported-operation');
  assert.equal(invalidOperation.pending.length, 1);

  const noIdentity = createHarness([operationA], { user: null });
  assert.equal((await noIdentity.worker.sync()).status, 'authentication-required');

  console.log('Production Firestore sync worker tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
