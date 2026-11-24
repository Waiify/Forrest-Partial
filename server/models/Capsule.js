'use strict';

const mongoose = require('mongoose');

// CAPSULES (para sa Capsule Management page)
const Capsule = mongoose.model('Capsule', new mongoose.Schema({
  capsuleId:    { type: String, required: true, unique: true, trim: true },
  capsuleName:  { type: String, required: true, trim: true },
  room:         { type: String, default: 'Capsule Pods' },
  type:         { type: String, enum: ['Standard', 'Premium'], default: 'Standard' },
  pricePerHour: { type: Number, required: true, min: 0 },
  images: {
    type: [{ fileId: { type: String, required: true }, name: String, mimeType: String, url: { type: String, required: true } }],
    default: [],
  },
  status: {
    type: String,
    enum: ['Available', 'Reserved', 'Occupied', 'Coming Soon', 'Under Maintenance'],
    default: 'Available',
  },
  isArchived:   { type: Boolean, default: false },
  is_locked:    { type: Number, enum: [0, 1], default: 0 },
  // Keep legacy ObjectId lock owners readable; new locks store usernames.
  locked_by:    { type: mongoose.Schema.Types.Mixed, default: null },
  locked_at:    { type: Date, default: null },
}, { timestamps: true }), 'Capsules');

module.exports = Capsule;
