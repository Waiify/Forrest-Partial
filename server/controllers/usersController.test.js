'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const createUsersController = require('./usersController');

test('creates staff usernames from the first name instead of the email prefix', async () => {
  let createdUser;
  const controller = createUsersController({
    User: {
      findOne: async () => null,
      exists: async () => false,
      create: async (user) => {
        createdUser = user;
        return user;
      },
    },
    audit: async () => {},
    bcrypt: { hash: async () => 'hashed' },
    normalizeStaffPermissions: () => ({}),
    toManagedUser: (user) => user,
    toStaff: (user) => user,
    checkAdminCode: async () => null,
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

  await controller.createStaff(
    { body: { name: 'Suming Wang', email: 'Suming100@gmail.com', password: 'password' } },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(createdUser.username, 'Suming');
});

test('rejects invalid staff creation fields before querying the database', async () => {
  let userLookups = 0;
  const controller = createUsersController({
    User: {
      findOne: async () => {
        userLookups += 1;
        return null;
      },
      create: async () => {
        throw new Error('Invalid request reached user creation');
      },
    },
    audit: async () => {},
    bcrypt: { hash: async () => 'hashed' },
    normalizeStaffPermissions: () => ({}),
    toManagedUser: (user) => user,
    toStaff: (user) => user,
    checkAdminCode: async () => null,
  });
  const invalidBodies = [
    null,
    {},
    { name: 'Jane Doe', email: 'not-an-email', password: 'TestPass123!' },
    { name: 123, email: 'jane@example.com', password: 'TestPass123!' },
    { name: 'Jane Doe', email: 123, password: 'TestPass123!' },
    { name: 'Jane Doe', email: 'jane@example.com', password: 12345678 },
    { name: '   ', email: 'jane@example.com', password: 'TestPass123!' },
    { name: 'Jane Doe', email: 'jane@example.com', password: 'short' },
  ];

  for (const body of invalidBodies) {
    const res = {
      statusCode: 200,
      json(responseBody) {
        this.body = responseBody;
        return this;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
    };

    await controller.createStaff({ body }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(
      res.body.message,
      'Name, a valid email, and an 8+ character password are required'
    );
  }

  assert.equal(userLookups, 0);
});

test('rejects staff status updates without a valid status', async () => {
  let updateCalls = 0;
  const controller = createUsersController({
    User: {
      findOneAndUpdate: async () => {
        updateCalls += 1;
        return null;
      },
      exists: async () => true,
    },
    audit: async () => {},
    bcrypt: { hash: async () => 'hashed' },
    normalizeStaffPermissions: () => ({}),
    toManagedUser: (user) => user,
    toStaff: (user) => user,
    checkAdminCode: async () => null,
  });
  const invalidBodies = [undefined, null, {}, { status: 'paused' }, { status: 1 }];

  for (const body of invalidBodies) {
    const res = {
      statusCode: 200,
      json(responseBody) {
        this.body = responseBody;
        return this;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
    };

    await controller.updateStaffStatus({
      params: { id: 'staff-1' },
      authUser: { username: 'admin1' },
      body,
    }, res);

    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { message: 'Invalid status' });
  }

  assert.equal(updateCalls, 0);
});

test('managed account changes require and consume the current user edit lock', async () => {
  let updateCall;
  const user = {
    _id: 'staff-1',
    role: 'staff',
    status: 'active',
    email: 'staff@example.com',
    permissions: {},
  };
  const controller = createUsersController({
    User: {
      findById: async () => user,
      findOneAndUpdate: async (...args) => {
        updateCall = args;
        return { ...user, ...args[1].$set };
      },
    },
    audit: async () => {},
    bcrypt: { hash: async () => 'hashed' },
    normalizeStaffPermissions: (permissions) => permissions,
    toManagedUser: (record) => record,
    toStaff: (record) => record,
    checkAdminCode: async () => null,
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

  await controller.updateManagedUser(
    {
      params: { id: 'staff-1' },
      authUser: { _id: 'admin-1', username: 'admin1' },
      body: { permissions: { reservations: ['view', 'update'] } },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(updateCall[0], {
    _id: 'staff-1',
    is_locked: 1,
    locked_by: 'admin1',
  });
  assert.equal(updateCall[1].$set.is_locked, 0);
  assert.equal(updateCall[1].$set.locked_by, null);
  assert.equal(updateCall[1].$set.locked_at, null);

  const rejectedController = createUsersController({
    User: {
      findById: async () => user,
      findOneAndUpdate: async () => null,
    },
    audit: async () => {},
    bcrypt: { hash: async () => 'hashed' },
    normalizeStaffPermissions: (permissions) => permissions,
    toManagedUser: (record) => record,
    toStaff: (record) => record,
    checkAdminCode: async () => null,
  });
  const rejected = {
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
  await rejectedController.updateManagedUser(
    {
      params: { id: 'staff-1' },
      authUser: { _id: 'admin-2', username: 'admin2' },
      body: { permissions: { reservations: ['view'] } },
    },
    rejected
  );
  assert.equal(rejected.statusCode, 409);
  assert.equal(rejected.body.code, 'EDIT_LOCK_CONFLICT');
  assert.equal(rejected.body.message, 'Your changes could not be saved. Please try again.');
});

test('managed user listing filters, sorts, and paginates on the server', async () => {
  let filterUsed;
  let optionsUsed = {};
  const record = { _id: 'user-1', firstName: 'Ada', lastName: 'Lovelace', role: 'staff' };
  const User = {
    find(filter) {
      filterUsed = filter;
      const query = {
        select() { return this; },
        sort(sort) { optionsUsed.sort = sort; return this; },
        skip(skip) { optionsUsed.skip = skip; return this; },
        limit(limit) { optionsUsed.limit = limit; return this; },
        then(resolve, reject) { return Promise.resolve([record]).then(resolve, reject); },
      };
      return query;
    },
    countDocuments: async (filter) => {
      if (filter.role === 'staff' && filter.status === 'active' && filter.$and) return 21;
      if (filter.role === 'staff') return 40;
      if (filter.status === 'active') return 60;
      if (filter.status === 'disabled') return 5;
      if (filter.role === 'customer') return 70;
      if (filter.role === 'admin') return 4;
      if (filter.role === 'staff') return 40;
      if (filter.role === 'admin' && filter.status === 'active') return 3;
      return 100;
    },
  };
  const controller = createUsersController({
    User,
    audit: async () => {},
    bcrypt: { hash: async () => 'hashed' },
    normalizeStaffPermissions: (permissions) => permissions,
    toManagedUser: (user) => user,
    toStaff: (user) => user,
    checkAdminCode: async () => null,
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

  await controller.listManagedUsers({
    query: {
      search: 'Ada+',
      role: 'staff',
      status: 'active',
      sort: '-name',
      page: '2',
      limit: '10',
    },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.items[0], record);
  assert.equal(res.body.total, 21);
  assert.equal(res.body.page, 2);
  assert.equal(res.body.pages, 3);
  assert.deepEqual(optionsUsed, {
    sort: { firstName: -1, lastName: -1 },
    skip: 10,
    limit: 10,
  });
  assert.equal(filterUsed.role, 'staff');
  assert.equal(filterUsed.status, 'active');
  assert.equal(filterUsed.$and[0].$or[0].firstName.source, 'Ada\\+');
});

test('managed user listing rejects unsupported filters and sort fields', async () => {
  const controller = createUsersController({
    User: {},
    audit: async () => {},
    bcrypt: { hash: async () => 'hashed' },
    normalizeStaffPermissions: (permissions) => permissions,
    toManagedUser: (user) => user,
    toStaff: (user) => user,
    checkAdminCode: async () => null,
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

  await controller.listManagedUsers({ query: { role: 'owner' } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /role must be/);

  res.statusCode = 200;
  await controller.listManagedUsers({ query: { sort: 'password' } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /sort must be one of/);
});
