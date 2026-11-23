'use strict';

const windowMs = 15 * 60 * 1000;
const limit = 3;
const maxTrackedIps = 10_000;
const failuresByIp = new Map();

function getIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function getActiveFailures(ip, now = Date.now()) {
  const entry = failuresByIp.get(ip);
  if (!entry) return 0;
  if (entry.resetAt <= now) {
    failuresByIp.delete(ip);
    return 0;
  }
  return entry.count;
}

function recordFailure(req, now = Date.now()) {
  const ip = getIp(req);
  const entry = failuresByIp.get(ip);
  if (!entry || entry.resetAt <= now) {
    for (const [trackedIp, trackedEntry] of failuresByIp) {
      if (trackedEntry.resetAt <= now) failuresByIp.delete(trackedIp);
    }
    if (failuresByIp.size >= maxTrackedIps) {
      const oldestIp = failuresByIp.keys().next().value;
      if (oldestIp) failuresByIp.delete(oldestIp);
    }
    failuresByIp.set(ip, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count += 1;
}

function googleSignInFailureRateLimit(req, res, next) {
  if (getActiveFailures(getIp(req)) < limit) return next();
  return res.status(429).json({
    message: 'Too many failed Google sign-in attempts. Try again in 15 minutes.',
  });
}

googleSignInFailureRateLimit.recordFailure = recordFailure;

module.exports = googleSignInFailureRateLimit;
