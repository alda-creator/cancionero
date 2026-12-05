/* Trabajador de sincronización Firestore para producción.
 * Dependencias inyectadas: Auth compat, colección songs y OfflineStore.
 * No inicializa Firebase, no cambia autenticación y no toca la cola legacy.
 */
(function (global) {
  'use strict';

  function isVerifiedGoogleUser(user) {
    return !!user &&
      typeof user.uid === 'string' && user.uid.length > 0 &&
      user.emailVerified === true &&
      Array.isArray(user.providerData) &&
      user.providerData.some(provider => provider && provider.providerId === 'google.com');
  }

  function createWorker(options) {
    const config = options || {};
    const auth = config.auth;
    const collection = config.songsCollection;
    const store = config.store;
    const isOnline = typeof config.isOnline === 'function'
      ? config.isOnline
      : () => typeof navigator === 'undefined' || navigator.onLine !== false;
    const allowDelete = typeof config.allowDelete === 'function'
      ? config.allowDelete
      : async () => false;
    let running = null;

    function activeUser() {
      return auth && auth.currentUser ? auth.currentUser : null;
    }

    function activeUid() {
      const user = activeUser();
      return user && typeof user.uid === 'string' ? user.uid : null;
    }

    async function sync() {
      if (running) return running;
      running = runOnce().finally(() => { running = null; });
      return running;
    }

    async function runOnce() {
      if (!auth || !collection || !store ||
          typeof store.getPendingForAccount !== 'function' ||
          typeof store.acknowledgePending !== 'function') {
        throw new Error('El trabajador requiere Auth, colección songs y OfflineStore compatibles.');
      }
      if (!isOnline()) {
        return { status: 'offline', attempted: 0, acknowledged: 0 };
      }

      const user = activeUser();
      if (!isVerifiedGoogleUser(user)) {
        return { status: 'authentication-required', attempted: 0, acknowledged: 0 };
      }
      const uid = user.uid;
      const operations = await store.getPendingForAccount(uid);
      let attempted = 0;
      let acknowledged = 0;
      let blocked = null;

      for (const operation of operations) {
        // La sesión puede cambiar mientras se consulta IndexedDB o entre
        // operaciones; nunca enviar una operación bajo otra identidad.
        if (activeUid() !== uid) {
          blocked = 'account-changed';
          break;
        }
        if (!operation || operation.authUid !== uid ||
            typeof operation.firestoreId !== 'string' || !operation.firestoreId.trim() ||
            typeof operation.operationId !== 'string' || !operation.operationId) {
          blocked = 'invalid-pending-operation';
          break;
        }

        const ref = collection.doc(operation.firestoreId);
        attempted += 1;
        try {
          if (operation.type === 'set') {
            if (!operation.data || typeof operation.data !== 'object' || Array.isArray(operation.data)) {
              blocked = 'invalid-set-payload';
              break;
            }
            // En Firestore compat, el Promise de set/delete confirma el
            // resultado remoto; si falla o queda sin respuesta, no se acusa.
            await ref.set(operation.data, { merge: true });
          } else if (operation.type === 'delete') {
            // El borrado está cerrado por defecto. El callback solo habilita
            // el intento; las reglas Firestore siguen siendo la autoridad.
            if (await allowDelete(user, operation) !== true) {
              blocked = 'delete-not-authorized-by-client-policy';
              break;
            }
            await ref.delete();
          } else {
            blocked = 'unsupported-operation';
            break;
          }

          // Si la cuenta cambió después del commit, acknowledgePending
          // conserva la cola. La próxima sesión del dueño podrá reintentar
          // usando el mismo ID estable (set merge es idempotente).
          const result = await store.acknowledgePending(
            operation.firestoreId,
            operation.operationId,
            uid,
            activeUid,
            true
          );
          if (!result || result.acknowledged !== true) {
            blocked = 'pending-operation-changed';
            break;
          }
          acknowledged += 1;
        } catch (error) {
          blocked = error && (error.code || error.message) || 'firestore-write-failed';
          break;
        }
      }

      const remaining = (await store.getPendingForAccount(uid)).length;
      return {
        status: blocked ? 'partial-or-blocked' : 'complete',
        uid,
        attempted,
        acknowledged,
        remaining,
        blocked
      };
    }

    return Object.freeze({ sync, isVerifiedGoogleUser });
  }

  global.CancioneroProductionFirestoreSyncFactory = createWorker;
})(typeof window !== 'undefined' ? window : globalThis);
