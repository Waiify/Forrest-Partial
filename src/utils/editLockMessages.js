export const EDIT_LOCK_CONFLICT_CODE = "EDIT_LOCK_CONFLICT";

export function getEditLockConflictMessage(attemptCount) {
  return attemptCount >= 10
    ? "Your changes could not be saved. Please try again later."
    : "Your changes could not be saved. Please try again.";
}
