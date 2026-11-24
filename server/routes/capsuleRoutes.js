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
  // Rooms (kept above the "/:id" routes)
  app.get('/api/capsules/rooms', capsuleListReadLimit, controllers.listRooms);
  app.post('/api/capsules/rooms', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'create'), controllers.createRoom);

  app.get('/api/capsules/:id/images/:fileId', capsuleImageReadLimit, controllers.getCapsuleImage);
  app.get('/api/capsules', capsuleListReadLimit, controllers.listCapsules);
  app.post('/api/capsules', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'create'), controllers.createCapsule);
  app.post(
    '/api/capsules/:id/images',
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
  app.post('/api/capsules/:id/lock', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'update'), controllers.acquireSpaceLock);
  app.post('/api/capsules/:id/lock/heartbeat', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'update'), controllers.heartbeatSpaceLock);
  app.post(
    '/api/capsules/:id/lock/release',
    express.urlencoded({ extended: false }),
    requireBeaconLogin,
    requireStaffOrAdmin,
    requirePermission('spaces', 'update'),
    controllers.releaseSpaceLock
  );
  app.post('/api/capsules/:id/lock/force-release', requireLogin, requireAdmin, controllers.forceUnlockSpace);
  app.put('/api/capsules/:id', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'update'), controllers.updateCapsule);
  app.patch('/api/capsules/:id/archive', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'delete'), controllers.archiveCapsule);
  app.patch('/api/capsules/:id/restore', requireLogin, requireStaffOrAdmin, requirePermission('spaces', 'delete'), controllers.restoreCapsule);
};
