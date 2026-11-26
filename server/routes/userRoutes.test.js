'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const registerUserRoutes = require('./userRoutes');

test('registers customer listing at the specific admin path and keeps the legacy alias', () => {
  const registeredRoutes = new Map();
  const app = {
    get(path, ...handlers) {
      registeredRoutes.set(`GET ${path}`, handlers);
    },
    put() {},
    post() {},
    patch() {},
  };
  const next = () => {};
  const controllers = Object.fromEntries([
    'listCustomers',
    'updateCustomer',
    'listStaff',
    'createStaff',
    'updateStaffStatus',
    'listManagedUsers',
    'createManagedUser',
    'acquireManagedUserLock',
    'heartbeatManagedUserLock',
    'releaseManagedUserLock',
    'forceUnlockManagedUser',
    'updateManagedUser',
  ].map((name) => [name, () => name]));

  registerUserRoutes(app, {
    requireAdmin: next,
    requireLogin: next,
    requireStaffOrAdmin: next,
    requireStaffPermission: () => next,
  }, controllers);

  const canonicalRoute = registeredRoutes.get('GET /api/admin/customers');
  const legacyRoute = registeredRoutes.get('GET /api/users');
  assert.ok(canonicalRoute);
  assert.deepEqual(legacyRoute, canonicalRoute);
  assert.equal(canonicalRoute[canonicalRoute.length - 1], controllers.listCustomers);
});
