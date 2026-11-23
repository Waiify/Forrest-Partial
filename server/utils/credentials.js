'use strict';

// Which credentials are in use. Custom values (saved from the Admin Settings page) are kept
// next to the originals in .env, and the admin can switch between the two at any time.

function createCredentialHelpers(ORIGINAL_MAIL_PASS) {

  function hasCustomEmail() {
    return Boolean(process.env.CUSTOM_EMAIL_USER || process.env.CUSTOM_EMAIL_PASS);
  }
  function usingCustomEmail() {
    return hasCustomEmail() && process.env.EMAIL_SOURCE !== 'original';
  }
  function getMailAuth() {
    if (usingCustomEmail()) {
      return {
        user: process.env.CUSTOM_EMAIL_USER || process.env.EMAIL_USER,
        pass: process.env.CUSTOM_EMAIL_PASS || ORIGINAL_MAIL_PASS,
      };
    }
    return { user: process.env.EMAIL_USER, pass: ORIGINAL_MAIL_PASS };
  }

  function hasCustomCaptcha() {
    return Boolean(process.env.RECAPTCHA_CUSTOM_API_KEY || process.env.CUSTOM_RECAPTCHA_SECRET);
  }
  function usingCustomCaptcha() {
    return hasCustomCaptcha() && process.env.RECAPTCHA_SOURCE !== 'original';
  }
  function getRecaptchaSecret() {
    return usingCustomCaptcha()
      ? process.env.RECAPTCHA_CUSTOM_API_KEY || process.env.CUSTOM_RECAPTCHA_SECRET
      : process.env.RECAPTCHA_SECRET;
  }

  function hasCustomGoogleAuthKey() {
    return Boolean(process.env.FIREBASE_CUSTOM_API_KEY || process.env.CUSTOM_FIREBASE_API_KEY);
  }
  function usingCustomGoogleAuthKey() {
    return hasCustomGoogleAuthKey() && process.env.FIREBASE_API_KEY_SOURCE !== 'original';
  }
  function getGoogleAuthApiKey() {
    return usingCustomGoogleAuthKey()
      ? process.env.FIREBASE_CUSTOM_API_KEY || process.env.CUSTOM_FIREBASE_API_KEY
      : process.env.VITE_FIREBASE_API_KEY || '';
  }

  function getOriginalGoogleMapsApiKey() {
    return process.env.VITE_GOOGLE_MAPS_API_KEY || '';
  }
  function hasCustomGoogleMapsKey() {
    return Boolean(process.env.GOOGLE_MAPS_CUSTOM_API_KEY || process.env.CUSTOM_GOOGLE_MAPS_API_KEY);
  }
  function usingCustomGoogleMapsKey() {
    return hasCustomGoogleMapsKey() && process.env.GOOGLE_MAPS_API_KEY_SOURCE !== 'original';
  }
  function getGoogleMapsApiKey() {
    return usingCustomGoogleMapsKey()
      ? process.env.GOOGLE_MAPS_CUSTOM_API_KEY || process.env.CUSTOM_GOOGLE_MAPS_API_KEY
      : getOriginalGoogleMapsApiKey();
  }

  function maskedKeyPreview(key) {
    const visibleLength = Math.ceil(key.length / 2);
    return key ? key.slice(0, visibleLength) + '•'.repeat(key.length - visibleLength) : '';
  }

  // Created on every send, so changes apply without restarting the server
  function createTransporter(nodemailer) {
    return nodemailer.createTransport({ service: 'gmail', auth: getMailAuth() });
  }

  return {
    hasCustomEmail,
    usingCustomEmail,
    getMailAuth,
    hasCustomCaptcha,
    usingCustomCaptcha,
    getRecaptchaSecret,
    hasCustomGoogleAuthKey,
    usingCustomGoogleAuthKey,
    getGoogleAuthApiKey,
    getOriginalGoogleMapsApiKey,
    hasCustomGoogleMapsKey,
    usingCustomGoogleMapsKey,
    getGoogleMapsApiKey,
    maskedKeyPreview,
    createTransporter,
  };
}

module.exports = createCredentialHelpers;
