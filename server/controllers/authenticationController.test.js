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
