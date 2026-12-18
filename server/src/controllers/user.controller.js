const mongoose = require('mongoose');
const User = require('../models/User.model');
const Event = require('../models/Event.model');
const Organization = require('../models/Organization.model');
const { ok, fail } = require('../utils/apiResponse');
const bcrypt = require('bcryptjs');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { createUserSchema, updateUserSchema } = require('../validators/user.validator');

async function assignedEventsBelongToOrganization(eventIds, organizationId) {
  if (!Array.isArray(eventIds)) return false;
  if (eventIds.length === 0) return true;
  const valid = await Event.find({ _id: { $in: eventIds }, organizationId }).distinct('_id');
  return valid.length === new Set(eventIds.map(String)).size;
}

async function listUsers(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;
    const { role, search } = req.query;

    const filter = req.query.includeInactive === 'true' ? {} : { isActive: { $ne: false } };

    if (req.user.role === 'organizer') {
      filter.organizationId = req.user.organizationId;
    } else if (req.query.organizationId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.organizationId)) return fail(res, 400, 'Tổ chức không hợp lệ', 'INVALID_ORGANIZATION');
      filter.organizationId = req.query.organizationId;
    }

    if (role) {
      filter.role = role;
    }

    if (search) {
      const safeSearch = String(search).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-passwordHash -twoFactorSecret -twoFactorTempSecret')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter)
    ]);

    const safeUsers = users.map(u => ({
      ...u,
      status: u.isActive ? 'Active' : 'Inactive'
    }));

    return ok(res, {
      data: safeUsers,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
}

async function getUser(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'User ID không hợp lệ', 'INVALID_ID');
    }

    const user = await User.findById(id)
      .select('-passwordHash -twoFactorSecret -twoFactorTempSecret')
      .lean();

    if (!user) {
      return fail(res, 404, 'Không tìm thấy user', 'USER_NOT_FOUND');
    }

    if (req.user.role === 'organizer' && user.organizationId?.toString() !== req.user.organizationId?.toString()) {
      return fail(res, 403, 'Bạn không có quyền xem user này', 'FORBIDDEN');
    }

    return ok(res, { ...user, status: user.isActive ? 'Active' : 'Inactive' });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const payload = req.body;

    if (req.user.role === 'organizer') {
      payload.organizationId = req.user.organizationId;
      if (payload.role !== 'scanner_staff') {
        return fail(res, 403, 'Organizer chỉ được tạo tài khoản nhân viên soát vé.', 'FORBIDDEN');
      }
      if (!(await assignedEventsBelongToOrganization(payload.assignedEvents || [], req.user.organizationId))) {
        return fail(res, 403, 'Không thể gán sự kiện ngoài tổ chức', 'FORBIDDEN');
      }
    }

    if (payload.role !== 'super_admin' && (!payload.organizationId || !await Organization.exists({ _id: payload.organizationId, isActive: { $ne: false } }))) {
      return fail(res, 400, 'Cần tổ chức hợp lệ cho tài khoản này.', 'INVALID_ORGANIZATION');
    }
    if (payload.role !== 'scanner_staff' && payload.assignedEvents?.length) return fail(res, 400, 'Chỉ nhân viên soát vé được phân công sự kiện.', 'INVALID_ROLE');
    if (payload.assignedEvents?.length && !await assignedEventsBelongToOrganization(payload.assignedEvents, payload.organizationId)) return fail(res, 403, 'Sự kiện không thuộc tổ chức của tài khoản.', 'FORBIDDEN');

    const existing = await User.findOne({ email: payload.email });
    if (existing) {
      return fail(res, 409, 'Email đã tồn tại', 'DUPLICATE_EMAIL');
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);
    const user = await User.create({
      ...payload,
      passwordHash
    });

    const safeUser = user.toObject();
    delete safeUser.passwordHash;
    delete safeUser.twoFactorSecret;
    delete safeUser.twoFactorTempSecret;

    return ok(res, { ...safeUser, status: safeUser.isActive ? 'Active' : 'Inactive' }, 201);
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'User ID không hợp lệ', 'INVALID_ID');
    }

    const user = await User.findById(id);
    if (!user) {
      return fail(res, 404, 'Không tìm thấy user', 'USER_NOT_FOUND');
    }

    if (req.user.role === 'organizer' && user.organizationId?.toString() !== req.user.organizationId?.toString()) {
      return fail(res, 403, 'Bạn không có quyền sửa user này', 'FORBIDDEN');
    }
    if (req.user.role === 'organizer' && (user.role !== 'scanner_staff' || (req.body.role && req.body.role !== 'scanner_staff'))) {
      return fail(res, 403, 'Organizer chỉ được quản lý nhân viên soát vé; quyền Organizer do Admin cấp.', 'FORBIDDEN');
    }
    if (String(user._id) === String(req.user.id) && (req.body.isActive === false || (req.body.role && req.body.role !== user.role))) return fail(res, 400, 'Không thể tự khóa hoặc đổi vai trò của mình.', 'CANNOT_CHANGE_SELF');
    const targetRole = req.body.role || user.role;
    if (targetRole !== 'super_admin' && (!user.organizationId || !await Organization.exists({ _id: user.organizationId }))) return fail(res, 400, 'Tài khoản thiếu tổ chức hợp lệ.', 'INVALID_ORGANIZATION');
    if (req.body.assignedEvents && (targetRole !== 'scanner_staff' || !await assignedEventsBelongToOrganization(req.body.assignedEvents, user.organizationId))) return fail(res, 403, 'Phân công chỉ dành cho Staff và sự kiện trong tổ chức.', 'FORBIDDEN');
    if (req.body.role && targetRole !== 'scanner_staff') req.body.assignedEvents = [];
    if (req.user.role === 'organizer' && req.body.assignedEvents &&
        !(await assignedEventsBelongToOrganization(req.body.assignedEvents, req.user.organizationId))) {
      return fail(res, 403, 'Không thể gán sự kiện ngoài tổ chức', 'FORBIDDEN');
    }

    if (req.body.password) {
      req.body.passwordHash = await bcrypt.hash(req.body.password, 10);
      delete req.body.password;
    }

    const updated = await User.findByIdAndUpdate(id, req.body, { new: true, runValidators: true })
      .select('-passwordHash -twoFactorSecret -twoFactorTempSecret')
      .lean();

    return ok(res, { ...updated, status: updated.isActive ? 'Active' : 'Inactive' });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'User ID không hợp lệ', 'INVALID_ID');
    }

    if (id === req.user.id) {
      return fail(res, 400, 'Không thể xóa tài khoản của chính mình', 'CANNOT_DELETE_SELF');
    }

    const user = await User.findById(id);
    if (!user) {
      return fail(res, 404, 'Không tìm thấy user', 'USER_NOT_FOUND');
    }

    if (req.user.role === 'organizer' && user.organizationId?.toString() !== req.user.organizationId?.toString()) {
      return fail(res, 403, 'Bạn không có quyền xóa user này', 'FORBIDDEN');
    }
    if (req.user.role === 'organizer' && user.role !== 'scanner_staff') {
      return fail(res, 403, 'Organizer chỉ được vô hiệu hóa nhân viên soát vé.', 'FORBIDDEN');
    }

    await User.findByIdAndUpdate(id, { isActive: false });
    return ok(res, { message: 'User đã được vô hiệu hóa' });
  } catch (err) {
    next(err);
  }
}

async function assignEvents(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'User ID không hợp lệ', 'INVALID_ID');
    }

    const user = await User.findById(id);
    if (!user) {
      return fail(res, 404, 'Không tìm thấy user', 'USER_NOT_FOUND');
    }

    if (user.role !== 'scanner_staff') {
      return fail(res, 400, 'Chỉ có thể gán sự kiện cho Scanner Staff', 'INVALID_ROLE');
    }

    if (req.user.role === 'organizer' && user.organizationId?.toString() !== req.user.organizationId?.toString()) {
      return fail(res, 403, 'Bạn không có quyền gán sự kiện cho user này', 'FORBIDDEN');
    }

    const { eventIds } = req.body;

    // ĐÃ VÁ: trước đây eventIds từ body được gán thẳng vào assignedEvents,
    // không check các eventId đó có thuộc organizationId của Organizer hay
    // không. Qua UI thì an toàn (dropdown event đã lọc theo org), nhưng
    // gọi thẳng API thì 1 Organizer có thể gán scanner của mình vào event
    // của tổ chức KHÁC — kết hợp với ensureEventAccess() sẽ khiến scanner
    // đó có quyền check-in cho event ngoài tổ chức mình quản lý.
    if (!(await assignedEventsBelongToOrganization(eventIds, user.organizationId))) {
      return fail(res, 403, 'Một hoặc nhiều sự kiện không thuộc tổ chức của bạn', 'FORBIDDEN');
    }

    user.assignedEvents = eventIds || [];
    await user.save();

    const safeUser = user.toObject();
    delete safeUser.passwordHash;
    delete safeUser.twoFactorSecret;
    delete safeUser.twoFactorTempSecret;

    return ok(res, { ...safeUser, status: safeUser.isActive ? 'Active' : 'Inactive' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  assignEvents
};
