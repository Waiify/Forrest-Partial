'use strict';

const mongoose = require('mongoose');

// SETTINGS (admin Settings page: turn integrations on or off)
// FIX: added 'googleMapsEnabled' and 'pdfExportEnabled' (the Settings and Reports pages depend on them)
const SETTING_KEYS = [
  'googleAuthEnabled',
  'recaptchaEnabled',
  'emailEnabled',
  'smsEnabled',
  'googleMapsEnabled',
  'pdfExportEnabled',
  'googleDriveEnabled',
  'qrCodeEnabled',
];

const Settings = mongoose.model('Settings', new mongoose.Schema({
  key:               { type: String, default: 'app', unique: true },
  googleAuthEnabled: { type: Boolean, default: true },
  recaptchaEnabled:  { type: Boolean, default: true },
  emailEnabled:      { type: Boolean, default: true },
  smsEnabled:        { type: Boolean, default: true },
  googleMapsEnabled: { type: Boolean, default: true },
  pdfExportEnabled:  { type: Boolean, default: true },
  googleDriveEnabled:{ type: Boolean, default: true },
  qrCodeEnabled:     { type: Boolean, default: true },
}, { timestamps: true }), 'Settings');

// A missing value (older settings document) counts as ON
const pickSettings = (doc) => Object.fromEntries(SETTING_KEYS.map((k) => [k, doc[k] !== false]));

// Returns the settings, creating the document with defaults the first time.
// If the database call fails, everything counts as ON so security is never weakened by an error.
async function getSettings() {
  try {
    return await Settings.findOneAndUpdate(
      { key: 'app' },
      { $setOnInsert: { key: 'app' } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
  } catch (err) {
    console.error('Could not load settings:', err);
    return Object.fromEntries(SETTING_KEYS.map((k) => [k, true]));
  }
}

module.exports = { Settings, SETTING_KEYS, pickSettings, getSettings };
