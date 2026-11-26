'use strict';

// Settings API routes.
module.exports = function registerRoutes(app, context, controllers) {
  const {
    requireAdmin,
    requireSettingsUnlock,
    verifyAdminCode,
    validateIntegrationKeys,
  } = context;
  const registerSettingsRoute = (method, suffix, ...handlers) => {
    app[method](`/api/settings${suffix}`, ...handlers);
    app[method](`/api/admin/settings${suffix}`, ...handlers);
  };
  registerSettingsRoute('get', '/unlock/recipients', requireAdmin, controllers.listSettingsOtpRecipients);
  registerSettingsRoute('get', '/unlock/status', requireAdmin, controllers.getSettingsUnlockStatus);
  registerSettingsRoute('post', '/unlock/otp/send', requireAdmin, controllers.sendSettingsOtp);
  registerSettingsRoute('post', '/unlock/otp/verify', requireAdmin, controllers.verifySettingsOtp);
  registerSettingsRoute('post', '/unlock/complete', requireAdmin, controllers.completeSettingsUnlock);
  registerSettingsRoute('post', '/unlock/lock', requireAdmin, controllers.lockSettings);
  app.get('/api/public/settings', controllers.getPublicSettings);
  registerSettingsRoute('get', '', requireSettingsUnlock, controllers.getSettings);
  registerSettingsRoute('patch', '', requireSettingsUnlock, controllers.updateSettings);
  app.get('/api/client-keys', controllers.getClientKeys);
  registerSettingsRoute('get', '/credentials', requireSettingsUnlock, controllers.getCredentialSettings);
  registerSettingsRoute('get', '/credentials/reveal', requireSettingsUnlock, controllers.revealCredential);
  registerSettingsRoute('put', '/credentials/source', requireSettingsUnlock, controllers.switchCredentialSource);
  registerSettingsRoute(
    'patch',
    '/credentials',
    requireSettingsUnlock,
    verifyAdminCode,
    validateIntegrationKeys,
    controllers.updateCredentials
  );
  registerSettingsRoute('delete', '/credentials', requireSettingsUnlock, verifyAdminCode, controllers.deleteCredentials);
};
