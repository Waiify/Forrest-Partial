'use strict';

const mongoose = require('mongoose');
const Capsule = require('../models/Capsule');
const SpaceRoom = require('../models/SpaceRoom');

const DEFAULT_ROOMS = [
  { name: 'Study Room',      collectionName: 'Study Room' },
  { name: 'Capsule Pods',    collectionName: 'Capsules' },
  { name: 'VIP Room',        collectionName: 'VIP Room' },
  { name: 'Conference Room', collectionName: 'Conference Room' },
  { name: 'Life Room',       collectionName: 'Life Room' },
  { name: 'Board Room',      collectionName: 'Board Room' },
];
const DEFAULT_ROOM_NAME = 'Capsule Pods';

// Registers the default rooms the first time they are needed
let roomsReady = null;
function ensureRooms() {
  if (!roomsReady) {
    roomsReady = (async () => {
      for (const r of DEFAULT_ROOMS) {
        await SpaceRoom.updateOne(
          { name: r.name },
          { $setOnInsert: { collectionName: r.collectionName } },
          { upsert: true }
        );
      }
    })().catch((err) => { roomsReady = null; throw err; });
  }
  return roomsReady;
}

async function getRooms() {
  await ensureRooms();
  return SpaceRoom.find().sort({ createdAt: 1 }).lean();
}

// Same fields for every room, a different collection for each
function spaceModel(collectionName) {
  if (collectionName === 'Capsules') return Capsule;
  const key = 'Space_' + collectionName;
  return mongoose.models[key] || mongoose.model(key, Capsule.schema, collectionName);
}

// Which room holds this capsuleId? (null if none)
async function findSpaceRoom(capsuleId) {
  for (const r of await getRooms()) {
    if (await spaceModel(r.collectionName).exists({ capsuleId })) return r;
  }
  return null;
}

// Finds a space (in any room) that can still be booked (used by reservations)
async function findBookableSpace(capsuleId) {
  for (const r of await getRooms()) {
    const doc = await spaceModel(r.collectionName)
      .findOne({
        capsuleId,
        isArchived: { $ne: true },
        status: { $in: ['Available', 'Reserved'] },
      })
      .select('capsuleId pricePerHour');
    if (doc) return doc;
  }
  return null;
}

// Letters, numbers, spaces, - & '  (2-40 characters)
const cleanRoomName = (raw) => String(raw ?? '').trim().replace(/\s+/g, ' ');
const validRoomName = (n) =>
  n.length >= 2 && n.length <= 40 && /^[\p{L}\p{N}][\p{L}\p{N} &'\-]*$/u.test(n);

// One-time cleanup: older capsules were saved with the placeholder room "Room 1".
// They belong to Capsule Pods, so move them there when the server connects.
mongoose.connection.once('open', () => {
  Capsule.updateMany({ room: 'Room 1' }, { $set: { room: DEFAULT_ROOM_NAME } })
    .then((r) => {
      if (r.modifiedCount) console.log(`Moved ${r.modifiedCount} capsule(s) from "Room 1" to ${DEFAULT_ROOM_NAME}`);
    })
    .catch((err) => console.error('Room 1 cleanup failed:', err));
});

module.exports = {
  DEFAULT_ROOMS,
  DEFAULT_ROOM_NAME,
  ensureRooms,
  getRooms,
  spaceModel,
  findSpaceRoom,
  findBookableSpace,
  cleanRoomName,
  validRoomName,
};
