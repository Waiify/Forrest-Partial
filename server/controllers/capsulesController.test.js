'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const createCapsulesController = require('./capsulesController');

function setup(modelOverrides = {}, userOverrides = {}) {
  const calls = [];
  const model = {
    findOneAndUpdate: async (...args) => {
      calls.push(['findOneAndUpdate', ...args]);
      return null;
    },
    findOne: async (...args) => {
      calls.push(['findOne', ...args]);
      return null;
    },
    updateOne: async (...args) => {
      calls.push(['updateOne', ...args]);
      return { matchedCount: 0 };
    },
    ...modelOverrides,
  };
  const controller = createCapsulesController({
    Capsule: model,
    SpaceRoom: {},
    DEFAULT_ROOM_NAME: 'Capsule Pods',
    audit: async () => {},
    cleanRoomName: (name) => name,
    findSpaceRoom: async () => ({ name: 'Capsule Pods', collectionName: 'Capsules' }),
    getRooms: async () => [{ name: 'Capsule Pods', collectionName: 'Capsules' }],
    hasPermission: () => true,
    spaceModel: () => model,
    User: userOverrides,
    validRoomName: () => true,
  });
  return { calls, controller };
}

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

test('acquires a space lock atomically using the database clock and five-minute expiry', async () => {
  const calls = [];
  const { controller } = setup({
    findOneAndUpdate: async (...args) => {
      calls.push(args);
      return { locked_at: new Date('2026-01-01T00:00:00Z') };
    },
  });
  const res = response();

  await controller.acquireSpaceLock(
    { params: { id: 'S-1' }, authUser: { _id: 'user-1', username: 'admin1' } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][0].$or[4].$expr.$lte, [
    '$locked_at',
    { $subtract: ['$$NOW', 5 * 60 * 1000] },
  ]);
  assert.deepEqual(calls[0][1], {
    $set: { is_locked: 1, locked_by: 'admin1' },
    $currentDate: { locked_at: true },
  });
  assert.equal(res.body.locked_by, 'admin1');
});

test('returns 423 and lock owner details when another user owns the space lock', async () => {
  const { controller } = setup({
    findOneAndUpdate: async () => null,
    findOne: async () => ({
      _id: 'space-1',
      capsuleId: 'S-1',
      locked_by: 'admin2',
      locked_at: new Date('2026-01-01T00:00:00Z'),
    }),
  }, {
    findOne: () => ({
      select: async () => ({ username: 'admin2', firstName: 'Other', lastName: 'Staff' }),
    }),
  });
  const res = response();

  await controller.acquireSpaceLock(
    { params: { id: 'S-1' }, authUser: { _id: 'user-1', username: 'admin1' } },
    res
  );

  assert.equal(res.statusCode, 423);
  assert.equal(res.body.locked_by, 'admin2');
  assert.equal(res.body.locked_by_name, 'admin2');
});

test('saves and clears the lock in one owner-scoped update', async () => {
  const calls = [];
  const updated = {
    _id: 'space-1',
    capsuleId: 'S-1',
    capsuleName: 'Desk',
    room: 'Capsule Pods',
    type: 'Standard',
    pricePerHour: 10,
    status: 'Available',
    toObject() {
      return { ...this };
    },
  };
  const { controller } = setup({
    findOneAndUpdate: async (...args) => {
      calls.push(args);
      return updated;
    },
  });
  const res = response();

  await controller.updateCapsule(
    {
      params: { id: 'S-1' },
      authUser: { _id: 'user-1', username: 'admin1' },
      body: { capsuleName: 'Desk', room: 'Capsule Pods', type: 'Standard', pricePerHour: 10, status: 'Available' },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls[0][0], {
    capsuleId: 'S-1',
    is_locked: 1,
    $or: [{ locked_by: 'admin1' }, { locked_by: 'user-1' }],
  });
  assert.deepEqual(calls[0][1].$set, {
    capsuleName: 'Desk',
    room: 'Capsule Pods',
    type: 'Standard',
    pricePerHour: 10,
    status: 'Available',
    is_locked: 0,
    locked_by: null,
    locked_at: null,
  });
});

test('rejects a save when the current user does not own the lock', async () => {
  const { controller } = setup({
    findOneAndUpdate: async () => null,
  });
  const res = response();

  await controller.updateCapsule(
    {
      params: { id: 'S-1' },
      authUser: { _id: 'user-2', username: 'admin2' },
      body: { capsuleName: 'Updated name', pricePerHour: 10, type: 'Standard', status: 'Available' },
    },
    res
  );

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'EDIT_LOCK_CONFLICT');
  assert.equal(res.body.message, 'Your changes could not be saved. Please try again.');
});

test('heartbeat and release update only the current owner lock', async () => {
  const calls = [];
  const { controller } = setup({
    updateOne: async (...args) => {
      calls.push(args);
      return { matchedCount: 1 };
    },
  });
  const req = {
    params: { id: 'S-1' },
    authUser: { _id: 'user-1', username: 'Suming', email: 'Suming100@gmail.com' },
  };
  const heartbeatResponse = response();
  const releaseResponse = response();

  await controller.heartbeatSpaceLock(req, heartbeatResponse);
  await controller.releaseSpaceLock(req, releaseResponse);

  assert.equal(heartbeatResponse.statusCode, 200);
  assert.deepEqual(calls[0][0], {
    capsuleId: 'S-1',
    is_locked: 1,
    $or: [
      { locked_by: 'Suming' },
      { locked_by: 'user-1' },
      { locked_by: 'Suming100' },
      {
        $expr: {
          $eq: [
            { $toLower: { $toString: '$locked_by' } },
            'suming100',
          ],
        },
      },
    ],
  });
  assert.deepEqual(calls[0][1], {
    $set: { locked_by: 'Suming' },
    $currentDate: { locked_at: true },
  });
  assert.deepEqual(calls[1][0], {
    capsuleId: 'S-1',
    $or: [
      { locked_by: 'Suming' },
      { locked_by: 'user-1' },
      { locked_by: 'Suming100' },
      {
        $expr: {
          $eq: [
            { $toLower: { $toString: '$locked_by' } },
            'suming100',
          ],
        },
      },
    ],
  });
  assert.deepEqual(calls[1][1], { $set: { is_locked: 0, locked_by: null, locked_at: null } });
  assert.equal(releaseResponse.body.released, true);
});

test('force-unlocks a space and records the administrative action', async () => {
  let auditEvent;
  const controllerWithAudit = createCapsulesController({
    Capsule: {},
    SpaceRoom: {},
    DEFAULT_ROOM_NAME: 'Capsule Pods',
    audit: async (_req, event) => { auditEvent = event; },
    cleanRoomName: (name) => name,
    findSpaceRoom: async () => ({ name: 'Capsule Pods', collectionName: 'Capsules' }),
    getRooms: async () => [{ name: 'Capsule Pods', collectionName: 'Capsules' }],
    hasPermission: () => true,
    spaceModel: () => ({
      updateOne: async () => ({ matchedCount: 1 }),
    }),
    User: {},
    validRoomName: () => true,
  });
  const res = response();

  await controllerWithAudit.forceUnlockSpace({ params: { id: 'S-1' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.released, true);
  assert.equal(auditEvent.action, 'capsule.lock_force_released');
});
