'use strict';

const mongoose = require('mongoose');

const AdminCodeAttempt = mongoose.model('AdminCodeAttempt', new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  attempts: { type: Number, default: 0 },
  lockedUntil: Date,
}, { timestamps: true, collection: 'AdminCodeAttempts' }));

module.exports = AdminCodeAttempt;
