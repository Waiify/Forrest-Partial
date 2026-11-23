'use strict';

const mongoose = require('mongoose');

const User = mongoose.model('User', new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName:  { type: String, required: true },
  email:     { type: String, required: true, unique: true, lowercase: true, trim: true },
  username:  { type: String, required: true, unique: true, trim: true },
  password:  { type: String, required: function () { return !this.googleId; } },
  googleId:  { type: String, unique: true, sparse: true },
  role:      { type: String, enum: ['customer', 'staff', 'admin'], default: 'customer' },
  permissions: { type: mongoose.Schema.Types.Mixed, default: {} },
  resetCodeHash:     { type: String },
  resetCodeExpires:  { type: Date },
  resetAttempts:     { type: Number, default: 0 },
  resetTokenHash:    { type: String },
  resetTokenExpires: { type: Date },

  // Disable / Enable sa Management page
  status:    { type: String, enum: ['active', 'disabled'], default: 'active' },
  is_locked: { type: Number, enum: [0, 1], default: 0 },
  locked_by: { type: String, default: null },
  locked_at: { type: Date, default: null },
}, { timestamps: true }), 'Users');

module.exports = User;
