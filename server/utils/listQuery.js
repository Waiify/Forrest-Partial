'use strict';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function parseListOptions(query, sortFields, defaultSort) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? DEFAULT_PAGE_SIZE : Number(query.limit);
  if (!Number.isSafeInteger(page) || page < 1) {
    return { error: 'page must be a positive integer' };
  }
  if (!Number.isSafeInteger(limit) || limit < 1) {
    return { error: 'limit must be a positive integer' };
  }

  if (query.sort !== undefined && typeof query.sort !== 'string') {
    return { error: 'sort must be a string' };
  }
  const requestedSort = query.sort === undefined ? defaultSort : query.sort;
  const direction = requestedSort.startsWith('-') ? -1 : 1;
  const key = requestedSort.replace(/^[+-]/, '');
  const fields = sortFields[key];
  if (!fields) {
    return { error: `sort must be one of: ${Object.keys(sortFields).join(', ')}` };
  }

  const sort = Array.isArray(fields)
    ? Object.fromEntries(fields.map((field) => [field, direction]))
    : { [fields]: direction };
  const safeLimit = Math.min(limit, MAX_PAGE_SIZE);
  const skip = (page - 1) * safeLimit;
  if (!Number.isSafeInteger(skip)) {
    return { error: 'page is too large' };
  }
  return {
    page,
    limit: safeLimit,
    skip,
    sort,
  };
}

function hasListQuery(query, keys) {
  return keys.some((key) => query[key] !== undefined);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  DEFAULT_PAGE_SIZE,
  escapeRegex,
  hasListQuery,
  parseListOptions,
};
