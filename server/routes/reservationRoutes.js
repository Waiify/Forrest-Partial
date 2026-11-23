'use strict';

const express = require('express');
const createUserReadRateLimit = require('../middleware/userReadRateLimit');

// Reservations API routes.
module.exports = function registerRoutes(app, context, controllers) {
  const {
    requireAdmin,
    requireLogin,
    requirePermission,
    requireStaffOrAdmin,
    requireStaffPermission,
  } = context;
  const requireBeaconLogin = (req, res, next) => {
    const token = req.body?.token;
    if (!req.get('authorization') && typeof token === 'string' && token) {
      req.headers.authorization = `Bearer ${token}`;
    }
    return requireLogin(req, res, next);
  };
  const reservationReadLimit = createUserReadRateLimit({ limit: 30 });
  app.get(
    '/api/reservations',
    requireLogin,
    requireStaffPermission('reservations', 'view'),
    reservationReadLimit,
    controllers.listReservations
  );
  app.get('/api/reservations/mine', requireLogin, requireStaffPermission('reservations', 'view'), controllers.listMyReservations);
  app.post('/api/reservations/:id/qr', requireLogin, controllers.issueReservationQr);
  app.post('/api/reservations/check-in', requireLogin, requirePermission('reservations', 'update'), controllers.checkInReservation);
  app.get('/api/availability', controllers.getCapsuleAvailability);
  app.post('/api/reservations', requireLogin, requireStaffPermission('reservations', 'create'), controllers.createReservation);
  app.post(
    '/api/reservations/:id/lock',
    requireLogin,
    requireStaffOrAdmin,
    requireStaffPermission('reservations', 'update'),
    controllers.acquireReservationLock
  );
  app.post(
    '/api/reservations/:id/lock/heartbeat',
    requireLogin,
    requireStaffOrAdmin,
    requireStaffPermission('reservations', 'update'),
    controllers.heartbeatReservationLock
  );
  app.post(
    '/api/reservations/:id/lock/release',
    express.urlencoded({ extended: false }),
    requireBeaconLogin,
    requireStaffOrAdmin,
    requireStaffPermission('reservations', 'update'),
    controllers.releaseReservationLock
  );
  app.post('/api/reservations/:id/lock/force-release', requireLogin, requireAdmin, controllers.forceUnlockReservation);
  app.patch('/api/reservations/:id', requireLogin, requireStaffPermission('reservations', 'update'), controllers.updateReservation);
  app.patch('/api/reservations/:id/payment', requireLogin, requireStaffOrAdmin, requirePermission('reservations', 'update'), controllers.updateReservationPayment);
};
