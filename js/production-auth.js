/* Controlador de identidad Google para producción.
 * No inicializa Firebase ni modifica la interfaz por sí solo.
 * Lectura pública sigue siendo independiente de la sesión.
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

  function createController(options) {
    const config = options || {};
    const auth = config.auth;
    const GoogleAuthProvider = config.GoogleAuthProvider;
    const adminEmails = new Set((Array.isArray(config.adminEmails) ? config.adminEmails : [])
      .map(email => String(email || '').trim().toLowerCase())
      .filter(Boolean));
    const listeners = new Set();
    let unsubscribeAuth = null;

    if (!auth || typeof auth.signInWithPopup !== 'function' ||
        typeof auth.signOut !== 'function' ||
        (typeof auth.onIdTokenChanged !== 'function' && typeof auth.onAuthStateChanged !== 'function') ||
        typeof GoogleAuthProvider !== 'function') {
      throw new Error('El controlador requiere Firebase Auth compat y GoogleAuthProvider.');
    }

    function getState() {
      const user = auth.currentUser || null;
      const googleVerified = isVerifiedGoogleUser(user);
      const email = user && user.email ? String(user.email).trim().toLowerCase() : '';
      const admin = googleVerified && adminEmails.has(email);
      return Object.freeze({
        user,
        uid: user && user.uid || null,
        email: user && user.email || null,
        googleVerified,
        admin,
        mode: googleVerified ? (admin ? 'admin' : 'google-user') : 'visitor-readonly'
      });
    }

    function publish() {
      const state = getState();
      listeners.forEach(listener => {
        try { listener(state); } catch (error) {
          if (config.onListenerError) config.onListenerError(error);
        }
      });
      return state;
    }

    function subscribe(listener) {
      if (typeof listener !== 'function') throw new Error('Se requiere una función observadora.');
      listeners.add(listener);
      listener(getState());
      return () => listeners.delete(listener);
    }

    function start() {
      if (unsubscribeAuth) return unsubscribeAuth;
      const observe = typeof auth.onIdTokenChanged === 'function'
        ? auth.onIdTokenChanged.bind(auth)
        : auth.onAuthStateChanged.bind(auth);
      unsubscribeAuth = observe(() => publish());
      return unsubscribeAuth;
    }

    async function signInWithGoogle() {
      const provider = new GoogleAuthProvider();
      const result = await auth.signInWithPopup(provider);
      const user = result && result.user ? result.user : auth.currentUser;
      if (user && typeof user.reload === 'function') await user.reload();
      const state = getState();
      if (!state.googleVerified) {
        publish();
        throw new Error('La sesión no corresponde a una cuenta Google con correo verificado.');
      }
      publish();
      return state;
    }

    async function signOut() {
      await auth.signOut();
      publish();
      return getState();
    }

    function stop() {
      if (unsubscribeAuth) unsubscribeAuth();
      unsubscribeAuth = null;
      listeners.clear();
    }

    return Object.freeze({
      start, stop, subscribe, getState, signInWithGoogle, signOut,
      isVerifiedGoogleUser
    });
  }

  global.CancioneroProductionAuthFactory = createController;
})(typeof window !== 'undefined' ? window : globalThis);
