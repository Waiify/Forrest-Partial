'use strict';

const { STAFF_PERMISSION_ACTIONS, LEGACY_STAFF_PERMISSIONS, LEGACY_CUSTOMER_PERMISSIONS } = require('../middleware/auth').constants || {};

// These constants are re-exported from middleware/auth at runtime; this module receives them
// from the caller (the route context in index.js) to avoid a circular dependency.

function createUserHelpers({ STAFF_PERMISSION_ACTIONS, LEGACY_STAFF_PERMISSIONS, LEGACY_CUSTOMER_PERMISSIONS }) {

  const toStaff = (u) => ({
    _id: u._id,
    name: `${u.firstName} ${u.lastName}`.trim(),
    email: u.email,
    status: u.status || 'active',
    createdAt: u.createdAt,
  });

  function normalizeStaffPermissions(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Staff permissions must be an object');
    }
    for (const resource of Object.keys(value)) {
      if (!Object.prototype.hasOwnProperty.call(STAFF_PERMISSION_ACTIONS, resource)) {
        throw new Error(`Unknown permission area: ${resource}`);
      }
    }
    return Object.fromEntries(
      Object.entries(STAFF_PERMISSION_ACTIONS).map(([resource, allowedActions]) => {
        const actions = value[resource] ?? [];
        if (!Array.isArray(actions) || actions.some((action) => !allowedActions.includes(action))) {
          throw new Error(`Invalid permissions for ${resource}`);
        }
        return [resource, [...new Set(actions)]];
      })
    );
  }

  function toManagedUser(user) {
    return {
      _id: user._id,
      name: `${user.firstName} ${user.lastName}`.trim(),
      email: user.email,
      role: user.role,
      status: user.status || 'active',
      permissions: user.role === 'staff' && (!user.permissions || !Object.keys(user.permissions).length)
        ? LEGACY_STAFF_PERMISSIONS
        : user.role === 'customer' && (!user.permissions || !Object.keys(user.permissions).length)
          ? LEGACY_CUSTOMER_PERMISSIONS
          : user.permissions || {},
      createdAt: user.createdAt,
    };
  }

  return { toStaff, normalizeStaffPermissions, toManagedUser };
}

module.exports = createUserHelpers;
