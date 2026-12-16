import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_ACCOUNTS,
  addAccount,
  emptyDirectory,
  findAccount,
  hashPassword,
  normalizeUsername,
  parseDirectory,
  safeAdminNext,
  verifyPassword,
  type AdminAccount,
} from './admin-accounts';
import { packChallenge, unpackChallenge } from './admin-passkey';

test('usernames are bakery accounts, not named people', () => {
  assert.equal(normalizeUsername(' Admin '), 'admin');
  assert.equal(normalizeUsername('pa'), null);
  assert.equal(normalizeUsername('Patrick Ryan'), null);
  assert.equal(safeAdminNext('/analytics'), '/analytics');
  assert.equal(safeAdminNext('https://evil.example'), '/admin');
});

test('password checks do not accept a different password', async () => {
  const stored = await hashPassword('local-review-password');
  assert.ok(stored);
  assert.equal(await verifyPassword('local-review-password', stored!), true);
  assert.equal(await verifyPassword('other-password-value', stored!), false);
  assert.equal(await hashPassword('short'), null);
});

test('the directory keeps a bounded list of accounts', () => {
  let directory = emptyDirectory();
  const limit = MAX_ACCOUNTS + 2;
  for (let i = 0; i < limit; i++) {
    const account: AdminAccount = {
      id: `id${i}`,
      username: `user${i}name`,
      passwordHash: 'scrypt$16384$8$1$aaaaaaaa$bbbbbbbb',
      passkeys: [],
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const next = addAccount(directory, account);
    if (next) directory = next;
  }
  assert.equal(directory.accounts.length, MAX_ACCOUNTS);
  assert.equal(findAccount(directory, 'user0name')?.username, 'user0name');
  assert.equal(addAccount(directory, directory.accounts[0]), null);

  const raw = JSON.stringify({
    v: 1,
    accounts: [{ username: 'not a name', passwordHash: 'x', id: 'id', createdAt: 't', passkeys: [] }],
  });
  assert.equal(parseDirectory(raw).accounts.length, 0);
});

test('a passkey challenge is bound to its purpose', () => {
  process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'unit-test-only-not-a-secret';
  const token = packChallenge('login', 'challenge-value-1234');
  assert.ok(token);
  assert.equal(unpackChallenge(token!, 'login')?.challenge, 'challenge-value-1234');
  assert.equal(unpackChallenge(token!, 'register'), null);
  assert.equal(unpackChallenge(`${token}x`, 'login'), null);
});
