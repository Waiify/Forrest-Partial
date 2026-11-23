'use strict';

const LOCK_EXPIRY_MS = 5 * 60 * 1000;
const EDIT_LOCK_CONFLICT_CODE = 'EDIT_LOCK_CONFLICT';
const EDIT_LOCK_CONFLICT_MESSAGE = 'Your changes could not be saved. Please try again.';

async function acquireEditLock(Model, id, username) {
  return Model.findOneAndUpdate(
    {
      _id: id,
      $or: [
        { is_locked: { $ne: 1 } },
        { locked_by: username },
        { locked_at: null },
        { $expr: { $lte: ['$locked_at', { $subtract: ['$$NOW', LOCK_EXPIRY_MS] }] } },
      ],
    },
    {
      $set: { is_locked: 1, locked_by: username },
      $currentDate: { locked_at: true },
    },
    { returnDocument: 'after' }
  );
}

async function heartbeatEditLock(Model, id, username) {
  return Model.updateOne(
    { _id: id, is_locked: 1, locked_by: username },
    { $currentDate: { locked_at: true } }
  );
}

async function releaseEditLock(Model, id, username) {
  const result = await Model.updateOne(
    { _id: id, is_locked: 1, locked_by: username },
    { $set: { is_locked: 0, locked_by: null, locked_at: null } }
  );
  return Boolean(result.matchedCount);
}

async function forceUnlockEditLock(Model, id) {
  return Model.updateOne(
    { _id: id },
    { $set: { is_locked: 0, locked_by: null, locked_at: null } }
  );
}

module.exports = {
  EDIT_LOCK_CONFLICT_CODE,
  EDIT_LOCK_CONFLICT_MESSAGE,
  acquireEditLock,
  forceUnlockEditLock,
  heartbeatEditLock,
  releaseEditLock,
};
