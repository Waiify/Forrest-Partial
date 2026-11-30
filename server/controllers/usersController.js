'use strict';

const { findAvailableUsername, usernameFromName } = require('../utils/usernames');
const {
  EDIT_LOCK_CONFLICT_CODE,
  EDIT_LOCK_CONFLICT_MESSAGE,
  acquireEditLock,
  forceUnlockEditLock,
  heartbeatEditLock,
  releaseEditLock,
} = require('../utils/editLocks');
const {
  escapeRegex,
  hasListQuery,
  parseListOptions,
} = require('../utils/listQuery');

const USER_SORT_FIELDS = {
  created_at: 'createdAt',
  email: 'email',
  name: ['firstName', 'lastName'],
  role: 'role',
  status: 'status',
};
const USER_LIST_QUERY_KEYS = ['search', 'role', 'status', 'sort', 'page', 'limit'];

function getUserListFilter(query, baseFilter, allowRole) {
  const filter = { ...baseFilter };
  if (allowRole && query.role && query.role !== 'all') {
    if (!['customer', 'staff', 'admin'].includes(query.role)) {
      return { error: 'role must be customer, staff, admin, or all' };
    }
    filter.role = query.role;
  }
  if (query.status && query.status !== 'all') {
    if (!['active', 'disabled'].includes(query.status)) {
      return { error: 'status must be active, disabled, or all' };
    }
    filter.status = query.status;
  }
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.length > 100) {
      return { error: 'search must be a string of 100 characters or fewer' };
    }
    const terms = query.search.trim().split(/\s+/).filter(Boolean);
    if (terms.length) {
      filter.$and = terms.map((term) => {
        const expression = new RegExp(escapeRegex(term), 'i');
        return {
          $or: [
            { firstName: expression },
            { lastName: expression },
            { email: expression },
            { username: expression },
          ],
        };
      });
    }
  }
  return { filter };
}

module.exports = function createUsersController(context) {
  const {
    User,
    audit,
    bcrypt,
    normalizeStaffPermissions,
    toManagedUser,
    toStaff,
    checkAdminCode,
  } = context;
  return {
    listCustomers: async (req, res) => {
      try {
        const queryRequested = hasListQuery(req.query, USER_LIST_QUERY_KEYS);
        const { filter, error } = getUserListFilter(req.query, { role: 'customer' }, false);
        if (error) return res.status(400).json({ message: error });
        const options = parseListOptions(req.query, USER_SORT_FIELDS, '-created_at');
        if (options.error) return res.status(400).json({ message: options.error });
        const usersQuery = User.find(filter)
          .select('firstName lastName email username status createdAt')
          .sort(options.sort);
        if (queryRequested) usersQuery.skip(options.skip).limit(options.limit);
        const users = await usersQuery;
        if (!queryRequested) return res.json(users);
        const total = await User.countDocuments(filter);
        return res.json({
          items: users,
          total,
          page: options.page,
          pages: Math.max(1, Math.ceil(total / options.limit)),
        });
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
      }
    },
    updateCustomer: async (req, res) => {
    
      try {
        if (req.authUser.role !== 'admin' && String(req.authUser._id) !== req.params.id) {
          return res.status(403).json({ message: 'You can only update your own profile' });
        }
        const { firstName, lastName, username } = req.body;
    
        // Basic validation
        if (!firstName || !lastName || !username) {
          return res.status(400).json({
            message: 'First name, last name, and username are required',
          });
        }
    
        // Check if another user is already using the username
        const existingUsername = await User.findOne({
          username: username.trim(),
          _id: { $ne: req.params.id },
        });
    
        if (existingUsername) {
          return res.status(409).json({
            message: 'Username already in use',
          });
        }
    
        const previousProfile = await User.findById(req.params.id)
          .select('firstName lastName username')
          .lean();
    
        // Update customer
        const user = await User.findOneAndUpdate(
          {
            _id: req.params.id,
            role: 'customer',
          },
          {
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            username: username.trim(),
          },
          {
            returnDocument: 'after',
            runValidators: true,
          }
        ).select('firstName lastName email username role status createdAt updatedAt');
    
        if (!user) {
          return res.status(404).json({
            message: 'Customer not found',
          });
        }
    
        // AUDIT
        const changedFields = [];
        if (previousProfile && `${previousProfile.firstName} ${previousProfile.lastName}` !== `${user.firstName} ${user.lastName}`) {
          changedFields.push('name');
        }
        if (previousProfile?.username !== user.username) changedFields.push('username');
        await audit(req, {
          userId: user._id,
          action: 'profile.update',
          description: `Updated ${changedFields.length ? changedFields.join(' and ') : 'profile'}`,
          metadata: { changedFields },
        });
    
        res.json({
          message: 'Profile updated successfully',
          user,
        });
    
      } catch (err) {
        console.error('Profile update error:', err);
    
        if (err.code === 11000) {
          return res.status(409).json({
            message: 'Username already in use',
          });
        }
    
        res.status(500).json({
          message: 'Server error',
        });
      }
    },
    listStaff: async (req, res) => {
      try {
        const queryRequested = hasListQuery(req.query, USER_LIST_QUERY_KEYS);
        const { filter, error } = getUserListFilter(req.query, { role: 'staff' }, false);
        if (error) return res.status(400).json({ message: error });
        const options = parseListOptions(req.query, USER_SORT_FIELDS, '-created_at');
        if (options.error) return res.status(400).json({ message: options.error });
        const staffQuery = User.find(filter).sort(options.sort);
        if (queryRequested) staffQuery.skip(options.skip).limit(options.limit);
        const staff = (await staffQuery).map(toStaff);
        if (!queryRequested) return res.json(staff);
        const total = await User.countDocuments(filter);
        return res.json({
          items: staff,
          total,
          page: options.page,
          pages: Math.max(1, Math.ceil(total / options.limit)),
        });
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
      }
    },
    createStaff: async (req, res) => {
      try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const { name, email, password } = body;
        const normalizedName = typeof name === 'string' ? name.trim() : '';
        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
        if (
          !normalizedName ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
          typeof password !== 'string' ||
          password.length < 8
        ) {
          return res.status(400).json({
            message: 'Name, a valid email, and an 8+ character password are required',
          });
        }
    
        if (await User.findOne({ email: normalizedEmail })) {
          return res.status(409).json({ message: 'Email already in use' });
        }
    
        // Bahinon ang full name: first name ug last name
        const [firstName, ...rest] = normalizedName.split(/\s+/);
    
        const username = await findAvailableUsername(User, usernameFromName(firstName, 'staff'));
    
        const user = await User.create({
          firstName,
          lastName: rest.join(' ') || '-',
          email: normalizedEmail,
          username,
          password: await bcrypt.hash(password, 10),
          role: 'staff',      // server ang mo-set, dili ang browser
          status: 'active',
        });
    
        // AUDIT
        await audit(req, {
          action: 'staff.create',
          description: `Created staff account ${normalizedEmail}`,
          entityType: 'user',
          entityId: user._id,
        });
    
        res.status(201).json(toStaff(user));
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
      }
    },
    updateStaffStatus: async (req, res) => {
      try {
        const status = req.body && typeof req.body === 'object' ? req.body.status : undefined;
        if (!['active', 'disabled'].includes(status)) {
          return res.status(400).json({ message: 'Invalid status' });
        }
        const user = await User.findOneAndUpdate(
          {
            _id: req.params.id,
            role: 'staff',
            is_locked: 1,
            locked_by: req.authUser.username,
          },
          {
            $set: {
              status,
              is_locked: 0,
              locked_by: null,
              locked_at: null,
            },
          },
          { returnDocument: 'after' }
        );
        if (!user) {
          if (!(await User.exists({ _id: req.params.id, role: 'staff' }))) {
            return res.status(404).json({ message: 'Not found' });
          }
          return res.status(409).json({
            code: EDIT_LOCK_CONFLICT_CODE,
            message: EDIT_LOCK_CONFLICT_MESSAGE,
          });
        }
    
        // AUDIT
        await audit(req, {
          action: 'staff.status',
          description: `Set staff account ${user.email} to ${status}`,
          entityType: 'user',
          entityId: user._id,
        });
    
        res.json(toStaff(user));
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
      }
    },
    acquireManagedUserLock: async (req, res) => {
      try {
        const username = req.authUser.username;
        const user = await acquireEditLock(User, req.params.id, username);
        if (user) return res.json({ locked: true, locked_by: username, locked_at: user.locked_at });

        const current = await User.findById(req.params.id).select('locked_by locked_at');
        if (!current) return res.status(404).json({ message: 'User not found' });
        return res.status(423).json({
          message: 'This account is being edited by another administrator.',
          locked_by: current.locked_by || null,
          locked_at: current.locked_at || null,
        });
      } catch (err) {
        console.error('Could not acquire user edit lock:', err);
        res.status(500).json({ message: 'Could not acquire user edit lock' });
      }
    },
    heartbeatManagedUserLock: async (req, res) => {
      try {
        const result = await heartbeatEditLock(User, req.params.id, req.authUser.username);
        if (result.matchedCount) return res.json({ locked: true });
        return res.status(409).json({ message: 'User edit lock was lost' });
      } catch (err) {
        console.error('Could not refresh user edit lock:', err);
        res.status(500).json({ message: 'Could not refresh user edit lock' });
      }
    },
    releaseManagedUserLock: async (req, res) => {
      try {
        const released = await releaseEditLock(User, req.params.id, req.authUser.username);
        return res.json({ released });
      } catch (err) {
        console.error('Could not release user edit lock:', err);
        res.status(500).json({ message: 'Could not release user edit lock' });
      }
    },
    forceUnlockManagedUser: async (req, res) => {
      try {
        const result = await forceUnlockEditLock(User, req.params.id);
        if (!result.matchedCount) return res.status(404).json({ message: 'User not found' });
        await audit(req, {
          action: 'user.lock_force_released',
          description: `Force-released edit lock for user ${req.params.id}`,
          entityType: 'user',
          entityId: req.params.id,
        });
        return res.json({ released: true });
      } catch (err) {
        console.error('Could not force-release user edit lock:', err);
        res.status(500).json({ message: 'Could not force-release user edit lock' });
      }
    },
    listManagedUsers: async (req, res) => {
      try {
        const queryRequested = hasListQuery(req.query, USER_LIST_QUERY_KEYS);
        const { filter, error } = getUserListFilter(req.query, {}, true);
        if (error) return res.status(400).json({ message: error });
        const options = parseListOptions(req.query, USER_SORT_FIELDS, '-created_at');
        if (options.error) return res.status(400).json({ message: options.error });
        const usersQuery = User.find(filter)
          .select('firstName lastName email role status permissions createdAt')
          .sort(options.sort);
        if (queryRequested) {
          usersQuery.skip(options.skip).limit(options.limit);
        } else {
          usersQuery.lean();
        }
        const users = (await usersQuery).map(toManagedUser);
        if (!queryRequested) return res.json(users);

        const [
          total,
          active,
          disabled,
          customerCount,
          staffCount,
          adminCount,
          activeAdmins,
        ] = await Promise.all([
          User.countDocuments({}),
          User.countDocuments({ status: 'active' }),
          User.countDocuments({ status: 'disabled' }),
          User.countDocuments({ role: 'customer' }),
          User.countDocuments({ role: 'staff' }),
          User.countDocuments({ role: 'admin' }),
          User.countDocuments({ role: 'admin', status: 'active' }),
        ]);
        const filteredTotal = await User.countDocuments(filter);
        return res.json({
          items: users,
          total: filteredTotal,
          page: options.page,
          pages: Math.max(1, Math.ceil(filteredTotal / options.limit)),
          summary: {
            total,
            active,
            disabled,
            customer: customerCount,
            staff: staffCount,
            admin: adminCount,
            activeAdmins,
          },
        });
      } catch (err) {
        console.error('Could not load managed users:', err);
        res.status(500).json({ message: 'Could not load users' });
      }
    },
    createManagedUser: async (req, res) => {
      try {
        let firstName = typeof req.body.firstName === 'string' ? req.body.firstName.trim() : '';
        let lastName = typeof req.body.lastName === 'string' ? req.body.lastName.trim() : '';
        if (!firstName && !lastName && typeof req.body.name === 'string') {
          const [legacyFirstName, ...legacyLastName] = req.body.name.trim().split(/\s+/);
          firstName = legacyFirstName || '';
          lastName = legacyLastName.join(' ') || '-';
        }
        const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body.password === 'string' ? req.body.password : '';
        const role = req.body.role;
        if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
          return res.status(400).json({ message: 'First name, last name, a valid email, and a password of at least 8 characters are required' });
        }
        if (!['customer', 'staff', 'admin'].includes(role)) {
          return res.status(400).json({ message: 'Choose a valid account type' });
        }
        if (await User.exists({ email })) {
          return res.status(409).json({ message: 'Email already in use' });
        }
        if (role === 'admin') {
          const codeFailure = await checkAdminCode(
            req,
            String(req.authUser._id),
            req.body.adminCode,
            'user.admin_role_grant_failed'
          );
          if (codeFailure) {
            return res.status(codeFailure.status).json({ message: codeFailure.message });
          }
        }
        const permissions = role === 'admin' ? {} : normalizeStaffPermissions(req.body.permissions || {});
        const username = await findAvailableUsername(User, usernameFromName(firstName, 'user'));
    
        const user = await User.create({
          firstName,
          lastName,
          email,
          username,
          password: await bcrypt.hash(password, 10),
          role,
          permissions,
          status: 'active',
        });
        await audit(req, {
          action: 'user.create',
          description: `Created ${role} account ${email}`,
          entityType: 'user',
          entityId: user._id,
        });
        res.status(201).json(toManagedUser(user));
      } catch (err) {
        if (err.code === 11000) return res.status(409).json({ message: 'Email or username already in use' });
        if (err.message?.startsWith('Staff permissions') || err.message?.startsWith('Unknown permission') || err.message?.startsWith('Invalid permissions')) {
          return res.status(400).json({ message: err.message });
        }
        console.error('Could not create user:', err);
        res.status(500).json({ message: 'Could not create account' });
      }
    },
    updateManagedUser: async (req, res) => {
      try {
        const user = await User.findById(req.params.id);
        if (!user) {
          return res.status(404).json({ message: 'User not found' });
        }
        const previousRole = user.role;
        const previousStatus = user.status || 'active';
        const update = {};
        const roleChanged = req.body.role !== undefined && req.body.role !== user.role;
        const statusChanged = req.body.status !== undefined && req.body.status !== user.status;

        if (req.body.role !== undefined) {
          if (!['customer', 'staff', 'admin'].includes(req.body.role)) {
            return res.status(400).json({ message: 'Invalid account role' });
          }
          if (roleChanged && String(user._id) === String(req.authUser._id)) {
            return res.status(403).json({ message: 'You cannot change your own account role' });
          }
          if (roleChanged && user.role === 'admin' && user.status !== 'disabled' && req.body.role !== 'admin') {
            const activeAdmins = await User.countDocuments({ role: 'admin', status: { $ne: 'disabled' } });
            if (activeAdmins <= 1) {
              return res.status(409).json({ message: 'The last active admin account cannot be demoted' });
            }
          }
          update.role = req.body.role;
          if (['staff', 'customer'].includes(req.body.role)) {
            const permissions = req.body.permissions !== undefined
              ? req.body.permissions
              : ['staff', 'customer'].includes(user.role) ? user.permissions : {};
            update.permissions = normalizeStaffPermissions(permissions || {});
          } else {
            update.permissions = {};
          }
        }
        if (req.body.status !== undefined) {
          if (!['active', 'disabled'].includes(req.body.status)) {
            return res.status(400).json({ message: 'Invalid status' });
          }
          if (req.body.status === 'disabled' && String(user._id) === String(req.authUser._id)) {
            return res.status(403).json({ message: 'You cannot disable your own account' });
          }
          if (user.role === 'admin' && req.body.status === 'disabled') {
            const activeAdmins = await User.countDocuments({ role: 'admin', status: { $ne: 'disabled' } });
            if (activeAdmins <= 1) {
              return res.status(409).json({ message: 'The last active admin account cannot be disabled' });
            }
          }
          update.status = req.body.status;
        }
        const effectiveRole = req.body.role ?? user.role;
        const grantsAdminAccess = (roleChanged && effectiveRole === 'admin') ||
          (effectiveRole === 'admin' && user.status === 'disabled' && req.body.status === 'active');
        if (grantsAdminAccess) {
          const codeFailure = await checkAdminCode(
            req,
            String(req.authUser._id),
            req.body.adminCode,
            'user.admin_role_grant_failed'
          );
          if (codeFailure) {
            return res.status(codeFailure.status).json({ message: codeFailure.message });
          }
        }
        if (req.body.permissions !== undefined) {
          if (effectiveRole === 'admin') {
            return res.status(400).json({ message: 'Admin accounts always have full access' });
          }
          if (req.body.role === undefined) {
            update.permissions = normalizeStaffPermissions(req.body.permissions);
          }
        }
        if (Object.keys(update).length === 0) {
          return res.status(400).json({ message: 'No account changes provided' });
        }
        const updatedUser = await User.findOneAndUpdate(
          { _id: req.params.id, is_locked: 1, locked_by: req.authUser.username },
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
        if (!updatedUser) {
          return res.status(409).json({
            code: EDIT_LOCK_CONFLICT_CODE,
            message: EDIT_LOCK_CONFLICT_MESSAGE,
          });
        }
        await audit(req, {
          userId: updatedUser._id,
          action: 'user.access_updated',
          description: `Updated access for ${updatedUser.email}`,
          entityType: 'user',
          entityId: updatedUser._id,
          metadata: {
            role: roleChanged ? { from: previousRole, to: update.role } : undefined,
            status: statusChanged ? { from: previousStatus, to: update.status } : undefined,
            permissionsChanged: update.permissions !== undefined,
            permissions: update.permissions,
          },
        });
        res.json(toManagedUser(updatedUser));
      } catch (err) {
        if (err.message?.startsWith('Staff permissions') || err.message?.startsWith('Unknown permission') || err.message?.startsWith('Invalid permissions')) {
          return res.status(400).json({ message: err.message });
        }
        console.error('Could not update user:', err);
        res.status(500).json({ message: 'Could not update account' });
      }
    }
  };
};
