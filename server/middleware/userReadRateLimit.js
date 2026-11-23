'use strict';

const { ipKeyGenerator, rateLimit } = require('express-rate-limit');

// Limits are scoped to an authenticated account when available, and to a
// normalized IP for public reads. This keeps one user's activity from
// consuming another user's request budget.
module.exports = function createUserReadRateLimit({ limit = 60 } = {}) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit,
    keyGenerator: (req) => req.authUser?._id
      ? `user:${String(req.authUser._id)}`
      : `ip:${ipKeyGenerator(req.ip || req.socket?.remoteAddress || 'unknown')}`,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many refresh requests. Please wait a minute and try again.' },
  });
};
