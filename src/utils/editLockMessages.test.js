import assert from "node:assert/strict";
import test from "node:test";
import { getEditLockConflictMessage } from "./editLockMessages.js";

test("adds later to the lock conflict message from the tenth failed save", () => {
  assert.equal(getEditLockConflictMessage(9), "Your changes could not be saved. Please try again.");
  assert.equal(getEditLockConflictMessage(10), "Your changes could not be saved. Please try again later.");
  assert.equal(getEditLockConflictMessage(11), "Your changes could not be saved. Please try again later.");
});
