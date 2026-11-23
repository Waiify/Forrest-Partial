'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const createReservationsController = require('./reservationsController');

function response() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('acquires reservation edit lock atomically with the editor username', async () => {
  let call;
  const Reservation = {
    findOneAndUpdate: async (...args) => {
      call = args;
      return { locked_at: new Date('2026-01-01T00:00:00Z') };
    },
  };
  const controller = createReservationsController({
    Capsule: {},
    Reservation,
    User: {},
    audit: async () => {},
    createReservationQrToken: () => ({ token: 'token', hash: 'hash' }),
    crypto: {},
    getSettings: async () => ({ qrCodeEnabled: false }),
    mongoose: {},
    recordPaymentChange: async () => {},
  });
  const res = response();

  await controller.acquireReservationLock(
    { params: { id: 'reservation-1' }, authUser: { username: 'Suming' } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(call[0]._id, 'reservation-1');
  assert.deepEqual(call[1], {
    $set: { is_locked: 1, locked_by: 'Suming' },
    $currentDate: { locked_at: true },
  });
  assert.equal(res.body.locked_by, 'Suming');
});

test('reservation edit saves only for the lock owner and clears the lock atomically', async () => {
  let call;
  const startAt = new Date(Date.now() + 60 * 60 * 1000);
  const reservation = {
    _id: 'reservation-1',
    customerId: 'customer-1',
    capsuleId: 'S-1',
    startAt,
    endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
    durationHours: 1,
    pricePerHour: 10,
    totalPrice: 10,
    status: 'Pending',
  };
  const Reservation = {
    findById: async () => reservation,
    exists: async () => false,
    findOneAndUpdate: async (...args) => {
      call = args;
      return { ...reservation, ...args[1].$set };
    },
  };
  const controller = createReservationsController({
    Capsule: {},
    Reservation,
    User: {},
    audit: async () => {},
    createReservationQrToken: () => ({ token: 'token', hash: 'hash' }),
    crypto: {},
    getSettings: async () => ({ qrCodeEnabled: false }),
    mongoose: {},
    recordPaymentChange: async () => {},
  });
  const res = response();

  await controller.updateReservation(
    {
      params: { id: 'reservation-1' },
      authUser: { _id: 'admin-1', role: 'admin', username: 'Suming' },
      body: { startAt: new Date(startAt.getTime() + 60 * 60 * 1000).toISOString(), durationHours: 2, capsuleId: 'S-1' },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(call[0], {
    _id: 'reservation-1',
    is_locked: 1,
    locked_by: 'Suming',
    status: 'Pending',
  });
  assert.equal(call[1].$set.is_locked, 0);
  assert.equal(call[1].$set.locked_by, null);
  assert.equal(call[1].$set.locked_at, null);
  assert.equal(call[1].$set.durationHours, 2);

  Reservation.findOneAndUpdate = async () => null;
  const rejected = response();
  await controller.updateReservation(
    {
      params: { id: 'reservation-1' },
      authUser: { _id: 'admin-2', role: 'admin', username: 'OtherAdmin' },
      body: { startAt: new Date(startAt.getTime() + 2 * 60 * 60 * 1000).toISOString(), durationHours: 3, capsuleId: 'S-1' },
    },
    rejected
  );
  assert.equal(rejected.statusCode, 409);
  assert.equal(rejected.body.code, 'EDIT_LOCK_CONFLICT');
  assert.equal(rejected.body.message, 'Your changes could not be saved. Please try again.');
});
