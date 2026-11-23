'use strict';

const mongoose = require('mongoose');

// ROOMS: every room type (Study Room, VIP Room, ...) keeps its spaces in its own collection.
const SpaceRoom = mongoose.model('SpaceRoom', new mongoose.Schema({
  name:           { type: String, required: true, unique: true, trim: true },
  collectionName: { type: String, required: true, unique: true },
}, { timestamps: true }), 'SpaceRooms');

module.exports = SpaceRoom;
