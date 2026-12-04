import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEmailVerification } from './emailVerification.ts';

test('requires a current session', async () => {
  await assert.rejects(checkEmailVerification(null), /session expired/);
});

test('reloads the user but does not refresh the token until the email is verified', async () => {
  let refreshed = false;
  const user = {
    emailVerified: false,
    async reload() {},
    async getIdToken() {
      refreshed = true;
      return 'token';
    },
  };
  await assert.rejects(checkEmailVerification(user), /not verified yet/);
  assert.equal(refreshed, false);
});

test('refreshes the token after verification so Firestore receives the verified claim', async () => {
  const user = {
    emailVerified: false,
    async reload() {
      this.emailVerified = true;
    },
    async getIdToken(forceRefresh?: boolean) {
      assert.equal(forceRefresh, true);
      return 'token';
    },
  };
  await checkEmailVerification(user);
});

test('surfaces reload and token refresh failures', async () => {
  const failure = new Error('network error');
  await assert.rejects(checkEmailVerification({
    emailVerified: false,
    async reload() { throw failure; },
    async getIdToken() { return 'token'; },
  }), failure);
  await assert.rejects(checkEmailVerification({
    emailVerified: true,
    async reload() {},
    async getIdToken() { throw failure; },
  }), failure);
});
