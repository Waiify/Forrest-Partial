'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const createAuthenticationController = require('./authenticationController');

test('replaces an email-derived username with the account first name at login', async () => {
  const user = {
    _id: 'user-1',
    firstName: 'Suming',
    lastName: 'Wang',
    email: 'Suming100@gmail.com',
    username: 'Suming100',
    password: 'hashed',
    role: 'staff',
    status: 'active',
    save: async () => {},
  };
  const controller = createAuthenticationController({
    User: {
      findOne: async () => user,
      exists: async ({ username }) => username !== 'Suming',
    },
    audit: async () => {},
    bcrypt: { compare: async () => true },
    checkAdminCode: async () => null,
    createLoginToken: () => 'token',
  });
  const res = {
    statusCode: 200,
    json(body) {
      this.body = body;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
  };

  await controller.login({ body: { email: user.email, password: 'password' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(user.username, 'Suming');
  assert.equal(res.body.user.username, 'Suming');
});

test('rejects an invalid signup email with a validation message', async () => {
  let lookupCalled = false;
  const controller = createAuthenticationController({
    User: {
      findOne: async () => {
        lookupCalled = true;
      },
    },
  });
  const res = {
    statusCode: 200,
    json(body) {
      this.body = body;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
  };

  await controller.signup({
    body: {
      firstName: 'Test',
      lastName: 'User',
      email: 'not-an-email',
      username: 'testuser',
      password: 'TestPass123',
    },
  }, res);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { message: 'Please enter a valid email address' });
  assert.equal(lookupCalled, false);
});

test('returns the existing conflict message when the signup email is already in use', async () => {
  const controller = createAuthenticationController({
    User: {
      findOne: async () => ({ _id: 'existing-user' }),
    },
  });
  const res = {
    statusCode: 200,
    json(body) {
      this.body = body;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
  };

  await controller.signup({
    body: {
      firstName: 'Test',
      lastName: 'User',
      email: 'taken@example.com',
      username: 'testuser',
      password: 'TestPass123',
    },
  }, res);

  assert.equal(res.statusCode, 409);
  assert.deepEqual(res.body, { message: 'Email or username already in use' });
});
