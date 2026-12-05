'use strict';

const assert = require('node:assert/strict');
require('../js/production-auth.js');

const createAuth = global.CancioneroProductionAuthFactory;

class FakeGoogleAuthProvider {
  constructor() { this.providerId = 'google.com'; }
}

function createFakeAuth() {
  let observer = null;
  const auth = {
    currentUser: null,
    async signInWithPopup(provider) {
      assert.ok(provider instanceof FakeGoogleAuthProvider);
      if (auth.nextError) throw auth.nextError;
      auth.currentUser = auth.nextUser;
      if (observer) observer(auth.currentUser);
      return { user: auth.currentUser };
    },
    async signOut() {
      auth.currentUser = null;
      if (observer) observer(null);
    },
    onIdTokenChanged(callback) {
      observer = callback;
      return () => { observer = null; };
    },
    nextUser: null,
    nextError: null
  };
  return auth;
}

async function run() {
  const auth = createFakeAuth();
  const controller = createAuth({
    auth,
    GoogleAuthProvider: FakeGoogleAuthProvider,
    adminEmails: ['admin@example.com', ' ADMIN@example.com ']
  });

  assert.equal(controller.getState().mode, 'visitor-readonly',
    'La lectura pública no debe requerir iniciar sesión.');
  const states = [];
  const unsubscribe = controller.subscribe(state => states.push(state.mode));
  controller.start();
  assert.deepEqual(states, ['visitor-readonly']);

  auth.nextUser = {
    uid: 'google-admin', email: 'admin@example.com', emailVerified: true,
    providerData: [{ providerId: 'google.com' }],
    async reload() { this.reloaded = true; }
  };
  const adminState = await controller.signInWithGoogle();
  assert.equal(adminState.mode, 'admin');
  assert.equal(adminState.admin, true);
  assert.equal(adminState.googleVerified, true);
  assert.equal(auth.currentUser.reloaded, true);
  assert.equal(states.at(-1), 'admin');

  const ordinary = {
    uid: 'google-member', email: 'member@example.com', emailVerified: true,
    providerData: [{ providerId: 'google.com' }]
  };
  auth.currentUser = ordinary;
  // onIdTokenChanged is emitted by Firebase when account changes.
  // The fake's observer is exercised through sign-in for the second account.
  auth.nextUser = ordinary;
  const memberState = await controller.signInWithGoogle();
  assert.equal(memberState.mode, 'google-user');
  assert.equal(memberState.admin, false);

  await controller.signOut();
  assert.equal(controller.getState().mode, 'visitor-readonly');
  assert.equal(states.at(-1), 'visitor-readonly');

  auth.nextUser = {
    uid: 'unverified', email: 'bad@example.com', emailVerified: false,
    providerData: [{ providerId: 'google.com' }]
  };
  await assert.rejects(controller.signInWithGoogle(), /correo verificado/);
  assert.equal(controller.getState().mode, 'visitor-readonly');

  auth.nextError = Object.assign(new Error('popup blocked'), { code: 'auth/popup-blocked' });
  await assert.rejects(controller.signInWithGoogle(), /popup blocked/);
  auth.nextError = null;

  const anonymous = {
    uid: 'anonymous-user', emailVerified: false,
    providerData: [{ providerId: 'anonymous' }]
  };
  auth.currentUser = anonymous;
  assert.equal(controller.getState().googleVerified, false);
  assert.equal(controller.getState().admin, false);

  unsubscribe();
  controller.stop();
  assert.equal(states.length > 0, true);

  console.log('Production Google auth controller tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
