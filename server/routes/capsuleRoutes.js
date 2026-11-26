'use strict';

const createUserReadRateLimit = require('../middleware/userReadRateLimit');

const express = require('express');

// Capsules API routes.
module.exports = function registerRoutes(app, context, controllers) {
  const {
    requireAdmin,
    requireLogin,
    requirePermission,
    requireStaffOrAdmin,
  } = context;
  const capsuleListReadLimit = createUserReadRateLimit({ limit: 60 });
  const capsuleImageReadLimit = createUserReadRateLimit({ limit: 120 });
  const requireBeaconLogin = (req, res, next) => {
    const token = req.body?.token;
    if (!req.get('authorization') && typeof token === 'string' && token) {
      req.headers.authorization = `Bearer ${token}`;
    }
    return requireLogin(req, res, next);
  };
  const registerCapsuleRoute = (method, suffix, ...handlers) => {
    app[method](`/api/capsules${suffix}`, ...handlers);
    app[method](`/api/admin/capsules${suffix}`, ...handlers);
  };
  // Rooms (kept above the "/:id" routes)
  registerCapsuleRoute('get', '/rooms', capsuleListReadLimit, controllers.listRooms);
  registerCapsuleRoute('post', '/rooms', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'create'), controllers.createRoom);

  registerCapsuleRoute('get', '/:id/images/:fileId', capsuleImageReadLimit, controllers.getCapsuleImage);
  registerCapsuleRoute('get', '', capsuleListReadLimit, controllers.listCapsules);
  registerCapsuleRoute('post', '', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'create'), controllers.createCapsule);
  registerCapsuleRoute(
    'post',
    '/:id/images',
    requireLogin,
    requireStaffOrAdmin,
    (req, res, next) => {
      if (
        req.authUser?.role === 'admin' ||
        context.hasPermission(req.authUser, 'spaces', 'create') ||
        context.hasPermission(req.authUser, 'spaces', 'update')
      ) {
        return next();
      }
      return res.status(403).json({ message: 'You do not have permission to upload service images.' });
    },
    (req, res, next) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes((req.get('content-type') || '').split(';')[0].toLowerCase())) {
        return res.status(415).json({ message: 'Use a JPG, PNG, or WebP image.' });
      }
      return next();
    },
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' }),
    controllers.uploadCapsuleImage
  );
  registerCapsuleRoute('post', '/:id/lock', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'update'), controllers.acquireSpaceLock);
  registerCapsuleRoute('post', '/:id/lock/heartbeat', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'update'), controllers.heartbeatSpaceLock);
  registerCapsuleRoute(
    'post',
    '/:id/lock/release',
    express.urlencoded({ extended: false }),
    requireBeaconLogin,
    requireStaffOrAdmin,
    requirePermission('spaces', 'update'),
    controllers.releaseSpaceLock
  );
  registerCapsuleRoute('post', '/:id/lock/force-release', requireLogin, requireAdmin, controllers.forceUnlockSpace);
  registerCapsuleRoute('put', '/:id', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'update'), controllers.updateCapsule);
  registerCapsuleRoute('patch', '/:id/archive', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'delete'), controllers.archiveCapsule);
  registerCapsuleRoute('patch', '/:id/restore', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'delete'), controllers.restoreCapsule);
};
