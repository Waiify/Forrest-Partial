'use strict';

const mongoose = require('mongoose');

const SettingsUnlockSession = mongoose.model('SettingsUnlockSession', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenId: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
}, { timestamps: true, collection: 'SettingsUnlockSessions' }));

module.exports = SettingsUnlockSession;
