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
  const registerAdminReservationRoute = (method, suffix, ...handlers) => {
    app[method](`/api/reservations${suffix}`, ...handlers);
    app[method](`/api/admin/reservations${suffix}`, ...handlers);
  };
  registerAdminReservationRoute(
    'get',
    '',
    requireLogin,
    requireStaffPermission('reservations', 'view'),
    reservationReadLimit,
    controllers.listReservations
  );
  app.get('/api/reservations/mine', requireLogin, requireStaffPermission('reservations', 'view'), controllers.listMyReservations);
  registerAdminReservationRoute('post', '/:id/qr', requireLogin, controllers.issueReservationQr);
  registerAdminReservationRoute('post', '/check-in', requireLogin, requirePermission('reservations', 'update'), controllers.checkInReservation);
  app.get('/api/availability', controllers.getCapsuleAvailability);
  registerAdminReservationRoute('post', '', requireLogin, requireStaffPermission('reservations', 'create'), controllers.createReservation);
  registerAdminReservationRoute(
    'post',
    '/:id/lock',
    requireLogin,
    requireStaffOrAdmin,
    requireStaffPermission('reservations', 'update'),
    controllers.acquireReservationLock
  );
  registerAdminReservationRoute(
    'post',
    '/:id/lock/heartbeat',
    requireLogin,
    requireStaffOrAdmin,
    requireStaffPermission('reservations', 'update'),
    controllers.heartbeatReservationLock
  );
  registerAdminReservationRoute(
    'post',
    '/:id/lock/release',
    express.urlencoded({ extended: false }),
    requireBeaconLogin,
    requireStaffOrAdmin,
    requireStaffPermission('reservations', 'update'),
    controllers.releaseReservationLock
  );
  registerAdminReservationRoute('post', '/:id/lock/force-release', requireLogin, requireAdmin, controllers.forceUnlockReservation);
  registerAdminReservationRoute('patch', '/:id', requireLogin, requireStaffPermission('reservations', 'update'), controllers.updateReservation);
  registerAdminReservationRoute('patch', '/:id/payment', requireLogin, requireStaffOrAdmin, requirePermission('reservations', 'update'), controllers.updateReservationPayment);
};
