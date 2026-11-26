'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const registerCapsuleRoutes = require('./capsuleRoutes');
const registerReservationRoutes = require('./reservationRoutes');
const registerSettingsRoutes = require('./settingsRoutes');

function register(module, context) {
  const routes = new Map();
  const app = Object.fromEntries(
    ['get', 'post', 'put', 'patch', 'delete'].map((method) => [
      method,
      (path, ...handlers) => routes.set(`${method.toUpperCase()} ${path}`, handlers),
    ])
  );
  const controllerHandlers = new Map();
  const controllers = new Proxy({}, {
    get(_target, name) {
      if (!controllerHandlers.has(name)) controllerHandlers.set(name, () => {});
      return controllerHandlers.get(name);
    },
  });
  module(app, context, controllers);
  return routes;
}

const next = () => {};
const context = {
  requireAdmin: next,
  requireLogin: next,
  requireStaffOrAdmin: next,
  requirePermission: () => next,
  requireStaffPermission: () => next,
  hasPermission: () => true,
  requireSettingsUnlock: next,
  verifyAdminCode: next,
  validateIntegrationKeys: next,
};

test('capsule admin endpoints share the existing handlers and middleware', () => {
  const routes = register(registerCapsuleRoutes, context);
  for (const [method, suffix] of [
    ['GET', ''],
    ['GET', '/rooms'],
    ['POST', '/rooms'],
    ['POST', '/:id/images'],
    ['PUT', '/:id'],
    ['PATCH', '/:id/archive'],
  ]) {
    assert.deepEqual(
      routes.get(`${method} /api/admin/capsules${suffix}`),
      routes.get(`${method} /api/capsules${suffix}`)
    );
  }
});

test('reservation admin endpoints share existing handlers and middleware', () => {
  const routes = register(registerReservationRoutes, context);
  for (const [method, suffix] of [
    ['GET', ''],
    ['POST', ''],
    ['POST', '/:id/lock'],
    ['PATCH', '/:id'],
    ['PATCH', '/:id/payment'],
  ]) {
    assert.deepEqual(
      routes.get(`${method} /api/admin/reservations${suffix}`),
      routes.get(`${method} /api/reservations${suffix}`)
    );
  }
});

test('settings admin endpoints share existing handlers and middleware', () => {
  const routes = register(registerSettingsRoutes, context);
  for (const [method, suffix] of [
    ['GET', ''],
    ['PATCH', ''],
    ['GET', '/unlock/status'],
    ['POST', '/unlock/otp/send'],
    ['GET', '/credentials'],
    ['PATCH', '/credentials'],
    ['DELETE', '/credentials'],
  ]) {
    assert.deepEqual(
      routes.get(`${method} /api/admin/settings${suffix}`),
      routes.get(`${method} /api/settings${suffix}`)
    );
  }
});
