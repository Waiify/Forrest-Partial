'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  escapeRegex,
  hasListQuery,
  parseListOptions,
} = require('./listQuery');

const SORT_FIELDS = {
  created_at: 'createdAt',
  name: ['firstName', 'lastName'],
};

test('parses bounded list options using only whitelisted sort fields', () => {
  assert.deepEqual(parseListOptions(
    { page: '3', limit: '500', sort: '-name' },
    SORT_FIELDS,
    '-created_at'
  ), {
    page: 3,
    limit: 100,
    skip: 200,
    sort: { firstName: -1, lastName: -1 },
  });
  assert.match(parseListOptions({ sort: 'email' }, SORT_FIELDS, '-created_at').error, /sort must be one of/);
  assert.match(parseListOptions({ page: '0' }, SORT_FIELDS, '-created_at').error, /positive integer/);
  assert.match(parseListOptions({ limit: '1.5' }, SORT_FIELDS, '-created_at').error, /positive integer/);
  assert.match(parseListOptions({ page: String(Number.MAX_SAFE_INTEGER) }, SORT_FIELDS, '-created_at').error, /too large/);
  assert.match(parseListOptions({ sort: ['name'] }, SORT_FIELDS, '-created_at').error, /sort must be a string/);
});

test('detects supplied list query keys and escapes search regex syntax', () => {
  assert.equal(hasListQuery({ page: '1' }, ['search', 'page']), true);
  assert.equal(hasListQuery({}, ['search', 'page']), false);
  assert.equal(escapeRegex('a+b?'), 'a\\+b\\?');
});
