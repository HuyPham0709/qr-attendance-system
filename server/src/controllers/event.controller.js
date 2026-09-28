// server/src/controllers/event.controller.js
//
// Controller cho Event CRUD operations
// - Chỉ super_admin và organizer được tạo event
// - Organizer chỉ thấy/edit event của chính mình (organizationId)

const mongoose = require('mongoose');
const Event = require('../models/Event.model');
const User = require('../models/User.model');
const { ensureEventAccess } = require('../middlewares/auth.middleware');
const { ok, fail } = require('../utils/apiResponse');

/**
 * POST /api/events
 * Tạo sự kiện mới
 */
async function createEvent(req, res, next) {
  try {
    const payload = req.body;
    if (!req.user.organizationId) return fail(res, 403, 'Organizer chưa được gán tổ chức', 'NO_ORGANIZATION');
    payload.organizationId = req.user.organizationId;

    const event = await Event.create(payload);
    return ok(res, event, 201);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/events
 * Lấy danh sách event (phân trang)
 */
async function listEvents(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;

    // Khách và attendee chỉ được xem sự kiện công khai, kể cả khi tự gửi ?status.
    // Organizer xem tổ chức mình, scanner chỉ xem sự kiện được gán.
    let filter;
    if (!req.user || !['organizer', 'super_admin', 'scanner_staff'].includes(req.user.role)) {
      filter = { status: { $in: ['published', 'ongoing'] } };
    } else if (req.query.status) {
      filter = { status: { $in: String(req.query.status).split(',').map((s) => s.trim()).filter(Boolean) } };
    } else {
      filter = {};
    }

    if (req.user && req.user.role === 'organizer') {
      if (!req.user.organizationId) return fail(res, 403, 'Organizer chưa được gán tổ chức', 'NO_ORGANIZATION');
      filter.organizationId = req.user.organizationId;
    }
    if (req.user?.role === 'scanner_staff') {
      const staff = await User.findById(req.user.id).select('assignedEvents').lean();
      filter._id = { $in: staff?.assignedEvents || [] };
    }

    const events = await Event.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Event.countDocuments(filter);

    return ok(res, {
      data: events,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/events/:id
 * Lấy chi tiết 1 event
 */
async function getEventById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Event ID không hợp lệ', 'INVALID_ID');
    }

    const event = await Event.findById(id).lean();
    if (!event) {
      return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
    }

    if (req.user?.role === 'organizer' &&
        (!req.user.organizationId || String(event.organizationId) !== String(req.user.organizationId))) {
      return fail(res, 403, 'Bạn không có quyền xem sự kiện này', 'FORBIDDEN');
    }
    if (req.user?.role === 'scanner_staff' && !(await ensureEventAccess(req.user, id))) {
      return fail(res, 403, 'Bạn không được gán vào sự kiện này', 'FORBIDDEN');
    }

    if ((!req.user || !['organizer', 'super_admin', 'scanner_staff'].includes(req.user.role)) && !['published', 'ongoing'].includes(event.status)) {
      return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
    }

    return ok(res, event);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/events/:id
 * Cập nhật sự kiện
 */
async function updateEventById(req, res, next) {
  try {
    const { id } = req.params;
    const payload = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Event ID không hợp lệ', 'INVALID_ID');
    }

    const event = await Event.findById(id);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
    }

    if (req.user.role === 'organizer' &&
        (!req.user.organizationId || String(event.organizationId) !== String(req.user.organizationId))) {
      return fail(res, 403, 'Bạn không có quyền sửa sự kiện này', 'FORBIDDEN');
    }

    if (event.status === 'cancelled') return fail(res, 409, 'Sự kiện đã hủy, không thể chỉnh sửa', 'EVENT_CANCELLED');
    if (payload.status === 'cancelled') return fail(res, 400, 'Hãy dùng thao tác Hủy để lưu dấu vết', 'USE_CANCEL_ACTION');
    if ((payload.settings?.requireGeoFence ?? event.settings?.requireGeoFence) && !(payload.location?.geo ?? event.location?.geo)) {
      return fail(res, 400, 'Geo-fence cần tọa độ sự kiện', 'GEO_REQUIRED');
    }

    delete payload.organizationId;

    const updated = await Event.findByIdAndUpdate(id, payload, { returnDocument: 'after', runValidators: true });
    return ok(res, updated);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/events/:id
 * Xóa sự kiện (soft delete: đặt status = 'cancelled')
 */
async function deleteEventById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Event ID không hợp lệ', 'INVALID_ID');
    }

    const event = await Event.findById(id);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
    }

    if (req.user.role === 'organizer' &&
        (!req.user.organizationId || String(event.organizationId) !== String(req.user.organizationId))) {
      return fail(res, 403, 'Bạn không có quyền xóa sự kiện này', 'FORBIDDEN');
    }

    if (event.status === 'cancelled') return ok(res, { message: 'Sự kiện đã được hủy trước đó', data: event });

    const deleted = await Event.findByIdAndUpdate(
      id,
      { status: 'cancelled', cancelledAt: new Date(), cancelledBy: req.user.id },
      { returnDocument: 'after' }
    );

    return ok(res, { message: 'Sự kiện đã bị hủy', data: deleted });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createEvent,
  listEvents,
  getEventById,
  updateEventById,
  deleteEventById
};
