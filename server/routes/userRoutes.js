'use strict';

const express = require('express');
const createUserReadRateLimit = require('../middleware/userReadRateLimit');

// Users API routes.
module.exports = function registerRoutes(app, context, controllers) {
  const {
    requireAdmin,
    requireLogin,
    requireStaffOrAdmin,
    requireStaffPermission,
  } = context;
  const requireBeaconLogin = (req, res, next) => {
    const token = req.body?.token;
    if (!req.get('authorization') && typeof token === 'string' && token) {
      req.headers.authorization = `Bearer ${token}`;
    }
    return requireAdmin(req, res, next);
  };
  const customerListReadLimit = createUserReadRateLimit({ limit: 30 });
  const listCustomerRoutes = [
    requireLogin,
    requireStaffOrAdmin,
    requireStaffPermission('customers', 'view'),
    customerListReadLimit,
    controllers.listCustomers
  ];
  app.get('/api/admin/customers', ...listCustomerRoutes);
  app.get('/api/users', ...listCustomerRoutes);
  app.put('/api/users/:id', requireLogin, controllers.updateCustomer);
  app.get('/api/staff', requireAdmin, controllers.listStaff);
  app.post('/api/staff', requireAdmin, controllers.createStaff);
  app.patch('/api/staff/:id', requireAdmin, controllers.updateStaffStatus);
  app.get('/api/admin/users', requireAdmin, controllers.listManagedUsers);
  app.post('/api/admin/users', requireAdmin, controllers.createManagedUser);
  app.post('/api/admin/users/:id/lock', requireAdmin, controllers.acquireManagedUserLock);
  app.post('/api/admin/users/:id/lock/heartbeat', requireAdmin, controllers.heartbeatManagedUserLock);
  app.post(
    '/api/admin/users/:id/lock/release',
    express.urlencoded({ extended: false }),
    requireBeaconLogin,
    controllers.releaseManagedUserLock
  );
  app.post('/api/admin/users/:id/lock/force-release', requireAdmin, controllers.forceUnlockManagedUser);
  app.patch('/api/admin/users/:id', requireAdmin, controllers.updateManagedUser);
};
