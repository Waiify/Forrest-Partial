'use strict';

const mongoose = require('mongoose');
const { usernameFromEmail } = require('../utils/usernames');
const { EDIT_LOCK_CONFLICT_CODE, EDIT_LOCK_CONFLICT_MESSAGE } = require('../utils/editLocks');

module.exports = function createCapsulesController(context) {
  const {
    Capsule,
    SpaceRoom,
    DEFAULT_ROOM_NAME,
    audit,
    cleanRoomName,
    findSpaceRoom,
    getRooms,
    hasPermission,
    spaceModel,
    downloadServiceImageFromDrive,
    uploadServiceImageToDrive,
    User,
    validRoomName,
  } = context;
  const isLegacyCapsuleRoom = (name) =>
    String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === 'room 1';

  function getLockOwner(user) {
    if (typeof user?.username !== 'string' || !user.username.trim()) {
      throw new Error('Authenticated user has no username');
    }
    const emailUsername = typeof user.email === 'string' ? usernameFromEmail(user.email) : null;
    return {
      username: user.username,
      userId: user._id,
      legacyUsername: emailUsername !== user.username ? emailUsername : null,
    };
  }

  function lockOwnerFilter(owner) {
    const owners = [{ locked_by: owner.username }, { locked_by: owner.userId }];
    if (owner.legacyUsername) {
      owners.push({ locked_by: owner.legacyUsername });
      owners.push({
        $expr: {
          $eq: [
            { $toLower: { $toString: '$locked_by' } },
            owner.legacyUsername.toLowerCase(),
          ],
        },
      });
    }
    return { $or: owners };
  }

  async function findAndAcquireSpaceLock(capsuleId, owner) {
    const room = await findSpaceRoom(capsuleId);
    if (!room) return null;
    const capsule = await spaceModel(room.collectionName).findOneAndUpdate(
      {
        capsuleId,
        $or: [
          { is_locked: { $ne: 1 } },
          ...lockOwnerFilter(owner).$or,
          { locked_at: null },
          { $expr: { $lte: ['$locked_at', { $subtract: ['$$NOW', 5 * 60 * 1000] }] } },
        ],
      },
      {
        $set: { is_locked: 1, locked_by: owner.username },
        $currentDate: { locked_at: true },
      },
      { returnDocument: 'after' }
    );
    return capsule ? { capsule, room } : null;
  }

  async function findSpace(capsuleId) {
    for (const room of await getRooms()) {
      const capsule = await spaceModel(room.collectionName).findOne({ capsuleId });
      if (capsule) return { capsule, room };
    }
    return null;
  }

  async function updateLockedSpace(capsuleId, owner, update) {
    const room = await findSpaceRoom(capsuleId);
    if (!room) return null;
    const capsule = await spaceModel(room.collectionName).findOneAndUpdate(
      { capsuleId, is_locked: 1, ...lockOwnerFilter(owner) },
      {
        $set: {
          ...update,
          is_locked: 0,
          locked_by: null,
          locked_at: null,
        },
      },
      { returnDocument: 'after', runValidators: true }
    );
    return capsule ? { ...capsule.toObject(), room: room.name } : null;
  }

  async function clearSpaceLock(capsuleId, owner) {
    const room = await findSpaceRoom(capsuleId);
    if (!room) return false;
    const result = await spaceModel(room.collectionName).updateOne(
      { capsuleId, ...lockOwnerFilter(owner) },
      { $set: { is_locked: 0, locked_by: null, locked_at: null } }
    );
    return Boolean(result.matchedCount);
  }

  async function setArchived(req, res, value) {
    try {
      const capsule = await updateLockedSpace(req.params.id, getLockOwner(req.authUser), { isArchived: value });
      if (!capsule) {
        return res.status(409).json({
          code: EDIT_LOCK_CONFLICT_CODE,
          message: EDIT_LOCK_CONFLICT_MESSAGE,
        });
      }
      await audit(req, {
        action: value ? 'capsule.archive' : 'capsule.restore',
        description: `${value ? 'Archived' : 'Restored'} capsule ${capsule.capsuleId}`,
        entityType: 'capsule',
        entityId: capsule._id,
      });
      res.json(capsule);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: 'Request failed' });
    }
  }

  return {
    // GET /api/capsules/rooms  (all room names)
    listRooms: async (req, res) => {
      if (req.authUser?.role === 'staff' && !hasPermission(req.authUser, 'spaces', 'view')) {
        return res.status(403).json({ message: 'You do not have permission to view spaces' });
      }
      try {
        const rooms = await getRooms();
        res.json(rooms.filter((r) => !isLegacyCapsuleRoom(r.name)).map((r) => r.name));
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Could not load rooms' });
      }
    },
    // POST /api/capsules/rooms  (create a new room type and its own collection)
    createRoom: async (req, res) => {
      try {
        const name = cleanRoomName(req.body.name);
        if (isLegacyCapsuleRoom(name)) {
          return res.status(400).json({ message: '"Room 1" is reserved for Capsule Pods.' });
        }
        if (!validRoomName(name) || name.toLowerCase() === 'rooms') {
          return res.status(400).json({
            message: "Room name must be 2-40 characters: letters, numbers, spaces, - & ' only.",
          });
        }

        const rooms = await getRooms();
        if (rooms.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
          return res.status(409).json({ message: `"${name}" already exists.` });
        }

        // Never take over a collection the system already uses (Users, Reservations, ...)
        const existing = await mongoose.connection.db.listCollections().toArray();
        if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          return res.status(409).json({
            message: `"${name}" is already used by another collection. Pick a different name.`,
          });
        }

        await SpaceRoom.create({ name, collectionName: name });
        try {
          await spaceModel(name).createCollection();
        } catch (err) {
          await SpaceRoom.deleteOne({ name });
          throw err;
        }

        await audit(req, {
          action: 'room.create',
          description: `Created room ${name}`,
          entityType: 'room',
          metadata: { name },
        });
        res.status(201).json({ name });
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Could not create room' });
      }
    },
    acquireSpaceLock: async (req, res) => {
      try {
        const owner = getLockOwner(req.authUser);
        const acquired = await findAndAcquireSpaceLock(req.params.id, owner);
        if (acquired) {
          return res.json({ locked: true, locked_by: owner.username, locked_at: acquired.capsule.locked_at });
        }

        const found = await findSpace(req.params.id);
        if (!found) return res.status(404).json({ message: 'Capsule not found' });

        const lockedBy = found.capsule.locked_by ? String(found.capsule.locked_by) : null;
        let lockUser = lockedBy
          ? await User.findOne({ username: lockedBy }).select('username firstName lastName email')
          : null;
        if (!lockUser && lockedBy && mongoose.Types.ObjectId.isValid(lockedBy)) {
          lockUser = await User.findById(lockedBy).select('username firstName lastName email');
        }
        const lockedByName = lockUser?.username ||
          (lockUser ? `${lockUser.firstName || ''} ${lockUser.lastName || ''}`.trim() || lockUser.email : null);
        return res.status(423).json({
          message: 'This space is being edited by another user.',
          locked_by: lockedBy,
          locked_at: found.capsule.locked_at || null,
          locked_by_name: lockedByName,
        });
      } catch (err) {
        console.error('Could not acquire space lock:', err);
        res.status(500).json({ message: 'Could not acquire space lock' });
      }
    },
    heartbeatSpaceLock: async (req, res) => {
      try {
        const room = await findSpaceRoom(req.params.id);
        if (!room) return res.status(409).json({ message: 'Space edit lock was lost' });
        const owner = getLockOwner(req.authUser);
        const result = await spaceModel(room.collectionName).updateOne(
          { capsuleId: req.params.id, is_locked: 1, ...lockOwnerFilter(owner) },
          {
            $set: { locked_by: owner.username },
            $currentDate: { locked_at: true },
          }
        );
        if (result.matchedCount) return res.json({ locked: true });
        return res.status(409).json({ message: 'Space edit lock was lost' });
      } catch (err) {
        console.error('Could not refresh space lock:', err);
        res.status(500).json({ message: 'Could not refresh space lock' });
      }
    },
    releaseSpaceLock: async (req, res) => {
      try {
        const released = await clearSpaceLock(req.params.id, getLockOwner(req.authUser));
        res.json({ released });
      } catch (err) {
        console.error('Could not release space lock:', err);
        res.status(500).json({ message: 'Could not release space lock' });
      }
    },
    forceUnlockSpace: async (req, res) => {
      try {
        const room = await findSpaceRoom(req.params.id);
        if (!room) return res.status(404).json({ message: 'Capsule not found' });
        const result = await spaceModel(room.collectionName).updateOne(
          { capsuleId: req.params.id },
          { $set: { is_locked: 0, locked_by: null, locked_at: null } }
        );
        if (!result.matchedCount) return res.status(404).json({ message: 'Capsule not found' });
        await audit(req, {
          action: 'capsule.lock_force_released',
          description: `Force-released edit lock for capsule ${req.params.id}`,
          entityType: 'capsule',
          metadata: { capsuleId: req.params.id },
        });
        return res.json({ released: true });
      } catch (err) {
        console.error('Could not force-release space lock:', err);
        res.status(500).json({ message: 'Could not force-release space lock' });
      }
    },
    // GET /api/capsules?archived=true|false
    //   default        -> spaces from EVERY room, each tagged with the room it is stored in
    //   scope=capsules -> the original Capsules collection only (as before)
    listCapsules: async (req, res) => {
      if (req.authUser?.role === 'staff' && !hasPermission(req.authUser, 'spaces', 'view')) {
        return res.status(403).json({ message: 'You do not have permission to view spaces' });
      }
      try {
        const archived = req.query.archived === 'true';
        const filter = archived ? { isArchived: true } : { isArchived: { $ne: true } };

        if (req.query.scope !== 'capsules') {
          const rooms = await getRooms();
          const lists = await Promise.all(
            rooms.map(async (r) => {
              const docs = await spaceModel(r.collectionName).find(filter).sort({ capsuleId: 1 }).lean();
              const room = isLegacyCapsuleRoom(r.name) ? DEFAULT_ROOM_NAME : r.name;
              return docs.map((d) => ({ ...d, room }));
            })
          );
          return res.json(lists.flat());
        }

        const capsules = await Capsule.find(filter).sort({ capsuleId: 1 });
        res.json(capsules.map((capsule) => {
          const item = capsule.toObject();
          return isLegacyCapsuleRoom(item.room)
            ? { ...item, room: DEFAULT_ROOM_NAME }
            : item;
        }));
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Could not load capsules' });
      }
    },
    getCapsuleImage: async (req, res) => {
      try {
        const found = await findSpace(req.params.id);
        if (!found) return res.status(404).json({ message: 'Service not found.' });
        const image = (found.capsule.images || []).find(
          (item) => String(item.fileId) === String(req.params.fileId)
        );
        if (!image) return res.status(404).json({ message: 'Service image not found.' });
        if (typeof downloadServiceImageFromDrive !== 'function') {
          return res.status(503).json({ message: 'Google Drive image delivery is not configured.' });
        }

        const result = await downloadServiceImageFromDrive(image.fileId);
        res.setHeader('Content-Type', result.mimeType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).send(result.buffer);
      } catch (err) {
        console.error(`Could not serve image for service ${req.params.id}:`, err);
        return res.status(err.status || 502).json({ message: err.message || 'Could not load service image.' });
      }
    },
    // POST /api/capsules  (the room decides which collection it is saved in)
    createCapsule: async (req, res) => {
      try {
        const { capsuleId, capsuleName, room, type, pricePerHour, status } = req.body;
        if (!capsuleId || !capsuleName || pricePerHour == null) {
          return res.status(400).json({ message: 'Missing required fields' });
        }

        // No room (or the old "Room 1") means Capsule Pods
        const roomName = !room || isLegacyCapsuleRoom(room) ? DEFAULT_ROOM_NAME : room;
        const target = (await getRooms()).find((r) => r.name === roomName);
        if (!target) return res.status(400).json({ message: `Unknown room "${roomName}"` });

        // Capsule IDs stay unique across ALL rooms (reservations use the ID)
        if (await findSpaceRoom(capsuleId.trim())) {
          return res.status(409).json({ message: 'That Capsule ID already exists' });
        }

        const space = await spaceModel(target.collectionName).create({
          capsuleId, capsuleName, room: target.name, type, pricePerHour: Number(pricePerHour), status,
        });
        const capsule = { ...space.toObject(), room: target.name };
        await audit(req, {
          action: 'capsule.create',
          description: `Created capsule ${capsule.capsuleId}`,
          entityType: 'capsule',
          entityId: capsule._id,
          metadata: { capsuleName: capsule.capsuleName, room: capsule.room, type: capsule.type, pricePerHour: capsule.pricePerHour },
        });
        res.status(201).json(capsule);
      } catch (err) {
        if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
        console.error(err);
        res.status(500).json({ message: 'Could not create capsule' });
      }
    },
    uploadCapsuleImage: async (req, res) => {
      try {
        const found = await findSpace(req.params.id);
        if (!found) return res.status(404).json({ message: 'Service not found.' });
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ message: 'Choose an image file to upload.' });
        }
        if ((found.capsule.images || []).length >= 10) {
          return res.status(409).json({ message: 'A service can have up to 10 images.' });
        }

        const filename = String(req.query.filename || '').trim() || `${req.params.id}-${Date.now()}.${mimeType.split('/')[1] || 'jpg'}`;
        const mimeType = String(req.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (typeof uploadServiceImageToDrive !== 'function') {
          throw new Error('Google Drive image uploads are not configured on the server.');
        }
        const image = await uploadServiceImageToDrive({
          buffer: req.body,
          filename,
          mimeType,
        });

        const updated = await spaceModel(found.room.collectionName).findOneAndUpdate(
          { capsuleId: req.params.id },
          { $push: { images: image } },
          { returnDocument: 'after', runValidators: true }
        );
        if (!updated) return res.status(404).json({ message: 'Service not found after the image uploaded.' });

        try {
          await audit(req, {
            action: 'capsule.image_upload',
            description: `Uploaded an image for service ${req.params.id}`,
            entityType: 'capsule',
            entityId: updated._id,
            metadata: { fileId: image.fileId, filename: image.name },
          });
        } catch (auditError) {
          console.error('Service image saved, but its audit entry failed:', auditError);
        }

        return res.status(201).json({ image, images: updated.images });
      } catch (err) {
        console.error(`Could not upload an image for service ${req.params.id}:`, err);
        return res.status(err.status || (err.name === 'ValidationError' ? 400 : 500)).json({
          message: err.message || 'Could not upload the service image.',
        });
      }
    },
    // PUT /api/capsules/:id  (found in whichever room holds it; a space can't change rooms)
    updateCapsule: async (req, res) => {
      try {
        const { capsuleName, room, type, pricePerHour, status } = req.body;
        const capsule = await updateLockedSpace(
          req.params.id,
          getLockOwner(req.authUser),
          { capsuleName, room, type, pricePerHour: Number(pricePerHour), status }
        );
        if (!capsule) {
          return res.status(409).json({
            code: EDIT_LOCK_CONFLICT_CODE,
            message: EDIT_LOCK_CONFLICT_MESSAGE,
          });
        }
        await audit(req, {
          action: 'capsule.update',
          description: `Updated capsule ${capsule.capsuleId}`,
          entityType: 'capsule',
          entityId: capsule._id,
          metadata: { capsuleName: capsule.capsuleName, room: capsule.room, type: capsule.type, pricePerHour: capsule.pricePerHour, status: capsule.status },
        });
        res.json(capsule);
      } catch (err) {
        if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
        console.error(err);
        res.status(500).json({ message: 'Could not update capsule' });
      }
    },
    archiveCapsule: (req, res) => setArchived(req, res, true),
    restoreCapsule: (req, res) => setArchived(req, res, false)
  };
};
