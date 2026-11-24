'use strict';

const mongoose = require('mongoose');

const Reservation = mongoose.model('Reservation', new mongoose.Schema({
  customerId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  guestName:     { type: String, required: true, trim: true },
  guestEmail:    { type: String, required: true, trim: true, lowercase: true },
  capsuleId:     { type: String, required: true, trim: true },
  capsuleName:   { type: String, trim: true },
  room:          { type: String, trim: true },
  startAt:       { type: Date, required: true },
  endAt:         { type: Date, required: true },
  durationHours: { type: Number, required: true, min: 0.5, max: 24 },
  pricePerHour:  { type: Number, required: true, min: 0 },
  totalPrice:    { type: Number, required: true, min: 0 },
  status:        {
    type: String,
    enum: ['Pending', 'Confirmed', 'Checked in', 'Completed', 'Cancelled'],
    default: 'Pending',
  },
  qrTokenHash:   { type: String, select: false },
  qrExpiresAt:   { type: Date, select: false },
  qrUsedAt:      { type: Date },
  // Payment tracking (monitored on the admin Reservation page)
  paymentStatus: { type: String, enum: ['Unpaid', 'Paid', 'Refunded'], default: 'Unpaid' },
  is_locked:     { type: Number, enum: [0, 1], default: 0 },
  locked_by:     { type: String, default: null },
  locked_at:     { type: Date, default: null },
}, { timestamps: true }), 'Reservations');

module.exports = Reservation;
