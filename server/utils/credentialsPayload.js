'use strict';

// Builds the payload returned by GET /api/settings/credentials
function createCredentialsPayload({
  getMailAuth,
  usingCustomEmail,
  hasCustomEmail,
  getRecaptchaSecret,
  usingCustomCaptcha,
  hasCustomCaptcha,
  getGoogleMapsApiKey,
  usingCustomGoogleMapsKey,
  hasCustomGoogleMapsKey,
  getGoogleAuthApiKey,
  usingCustomGoogleAuthKey,
  hasCustomGoogleAuthKey,
  maskedKeyPreview,
  googleDriveCredentialStatus,
}) {
  return function credentialsPayload() {
    const mail = getMailAuth();
    const recaptchaSecret = getRecaptchaSecret() || '';
    const googleMapsApiKey = getGoogleMapsApiKey();
    const googleAuthApiKey = getGoogleAuthApiKey();
    return {
      user: mail.user || '',
      source: usingCustomEmail() ? 'custom' : 'original',
      hasCustom: hasCustomEmail(),
      passSet: Boolean(mail.pass),
      recaptcha: {
        source: usingCustomCaptcha() ? 'custom' : 'original',
        hasCustom: hasCustomCaptcha(),
        secretSet: Boolean(recaptchaSecret),
        preview: maskedKeyPreview(recaptchaSecret),
      },
      googleMaps: {
        source: usingCustomGoogleMapsKey() ? 'custom' : 'original',
        hasCustom: hasCustomGoogleMapsKey(),
        keySet: Boolean(googleMapsApiKey),
        preview: maskedKeyPreview(googleMapsApiKey),
      },
      googleDrive: googleDriveCredentialStatus(),
      googleAuth: {
        source: usingCustomGoogleAuthKey() ? 'custom' : 'original',
        hasCustom: hasCustomGoogleAuthKey(),
        keySet: Boolean(googleAuthApiKey),
        preview: maskedKeyPreview(googleAuthApiKey),
      },
    };
  };
}

module.exports = createCredentialsPayload;
