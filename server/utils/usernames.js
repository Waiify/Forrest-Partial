'use strict';

function usernameFromName(name, fallback) {
  return String(name || '').trim().replace(/[^a-zA-Z0-9_]/g, '') || fallback;
}

function usernameFromEmail(email) {
  return usernameFromName(String(email || '').split('@')[0], 'user');
}

async function findAvailableUsername(User, base, excludeId) {
  let username = usernameFromName(base, 'user');
  let suffix = 0;
  const filter = { username };
  if (excludeId) filter._id = { $ne: excludeId };

  while (await User.exists(filter)) {
    suffix += 1;
    username = `${usernameFromName(base, 'user')}${suffix}`;
    filter.username = username;
  }
  return username;
}

module.exports = { findAvailableUsername, usernameFromEmail, usernameFromName };
