'use strict';

const mongoose = require('mongoose');

const SettingsOtpChallenge = mongoose.model('SettingsOtpChallenge', new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  codeHash: String,
  recipientId: String,
  expiresAt: Date,
  resendAfter: Date,
  attempts: { type: Number, default: 0 },
  locked: { type: Boolean, default: false },
  proofId: String,
  proofExpiresAt: Date,
  proofConsumedAt: Date,
}, { timestamps: true, collection: 'SettingsOtpChallenges' }));
SettingsOtpChallenge.schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = SettingsOtpChallenge;
