// server/src/controllers/event.controller.js
//
// Controller cho Event CRUD operations
// Organizer owns the content; Super Admin independently reviews publication.

const mongoose = require('mongoose');
const Event = require('../models/Event.model');
const User = require('../models/User.model');
const TicketType = require('../models/TicketType.model');
const Organization = require('../models/Organization.model');
const Attendee = require('../models/Attendee.model');
const { withTransaction } = require('../utils/mongoTransaction');
const { publicEventFilter, organizationIsActive, publicEvent } = require('../services/eventPolicy.service');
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
    if (payload.status && payload.status !== 'draft') return fail(res, 409, 'Lưu bản nháp và gửi Admin duyệt trước khi công khai.', 'EVENT_REVIEW_REQUIRED');
    payload.status = 'draft';
    payload.reviewStatus = 'draft';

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
      filter = await publicEventFilter();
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
      filter.reviewStatus = 'approved';
      filter.organizationId = req.user.organizationId;
      filter.endAt = { $gt: new Date() };
    }

    if (req.user?.role === 'super_admin' && req.query.reviewStatus) filter.reviewStatus = req.query.reviewStatus;
    if (filter.reviewStatus === 'pending') filter.$and = [{ status: { $nin: ['cancelled', 'completed'] } }];
    const events = await Event.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Event.countDocuments(filter);

    const isPublic = !req.user || !['organizer', 'super_admin', 'scanner_staff'].includes(req.user.role);
    const orgs = !isPublic ? await Organization.find({ _id: { $in: events.map(event => event.organizationId) } }).select('name').lean() : [];
    const orgNames = new Map(orgs.map(org => [String(org._id), org.name]));
    return ok(res, {
      data: isPublic ? events.map(publicEvent) : events.map(event => ({ ...event, organizationName: orgNames.get(String(event.organizationId)) })),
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

    if (!req.user || !['organizer', 'super_admin', 'scanner_staff'].includes(req.user.role)) {
      if (!await Event.exists({ _id: id, ...await publicEventFilter() })) return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
      return ok(res, publicEvent(event));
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
    if (['pending', 'approved'].includes(event.reviewStatus)) return fail(res, 409, 'Hồ sơ đã gửi duyệt. Rút về nháp trước khi sửa; sự kiện đã phát vé chỉ có thể hủy.', 'EVENT_REVIEW_LOCKED');
    if (event.status === 'completed' || +event.endAt <= Date.now()) return fail(res, 409, 'Sự kiện đã kết thúc, không thể chỉnh sửa; hãy tạo bản sao.', 'EVENT_CLOSED');
    if (event.stats.totalRegistered > 0 || await Attendee.exists({ eventId: event._id })) return fail(res, 409, 'Sự kiện đã phát vé, không thể thay đổi thông tin cam kết với khách.', 'EVENT_HAS_TICKETS');
    if (payload.status && payload.status !== 'draft') return fail(res, 409, 'Chỉ Admin được công khai sau khi duyệt.', 'EVENT_REVIEW_REQUIRED');
    if (payload.status === 'cancelled') return fail(res, 400, 'Hãy dùng thao tác Hủy để lưu dấu vết', 'USE_CANCEL_ACTION');
    if (+new Date(payload.startAt || event.startAt) >= +new Date(payload.endAt || event.endAt)) {
      return fail(res, 400, 'Thời gian kết thúc phải sau thời gian bắt đầu', 'INVALID_EVENT_DATES');
    }
    if ((payload.settings?.requireGeoFence ?? event.settings?.requireGeoFence) && !(payload.location?.geo ?? event.location?.geo)) {
      return fail(res, 400, 'Geo-fence cần tọa độ sự kiện', 'GEO_REQUIRED');
    }

    delete payload.organizationId;

    const changes = { ...payload, status: 'draft', reviewStatus: 'draft' };
    for (const field of ['settings', 'location', 'organizerInfo']) {
      if (!payload[field]) continue;
      delete changes[field];
      for (const [key, value] of Object.entries(payload[field])) changes[`${field}.${key}`] = value;
    }

    const updated = await Event.findOneAndUpdate({ _id: id, status: { $ne: 'cancelled' }, updatedAt: event.updatedAt, __v: event.__v },
      { $set: changes, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
    if (!updated) return fail(res, 409, 'Sự kiện vừa thay đổi. Hãy tải lại trước khi chỉnh sửa.', 'EVENT_CHANGED');
    return ok(res, updated);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/events/:id/checkin-window
 * Chỉnh giờ mở/đóng cổng check-in. Khác PATCH /:id: không đổi hồ sơ đã duyệt, không đổi
 * startAt/endAt đã công bố, nên được phép khi sự kiện đã duyệt hoặc đã phát vé.
 */
async function updateCheckInWindow(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return fail(res, 400, 'Event ID không hợp lệ', 'INVALID_ID');

    const event = await Event.findById(id);
    if (!event) return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
    if (req.user.role === 'organizer' &&
        (!req.user.organizationId || String(event.organizationId) !== String(req.user.organizationId))) {
      return fail(res, 403, 'Bạn không có quyền sửa sự kiện này', 'FORBIDDEN');
    }
    if (['cancelled', 'completed'].includes(event.status)) return fail(res, 409, 'Sự kiện đã đóng, không thể chỉnh giờ check-in.', 'EVENT_CLOSED');

    const body = req.body;
    const set = {};
    const unset = {};
    if (body.checkInWindowMinutes !== undefined) set['settings.checkInWindowMinutes'] = body.checkInWindowMinutes;
    for (const key of ['checkInOpensAt', 'checkInClosesAt']) {
      if (body[key] === undefined) continue;
      if (body[key] === null) unset[`settings.${key}`] = '';
      else set[`settings.${key}`] = body[key];
    }

    // Kiểm tra khung giờ sau khi áp thay đổi: đóng phải sau mở.
    const next = {
      opens: body.checkInOpensAt !== undefined ? body.checkInOpensAt : event.settings?.checkInOpensAt,
      closes: body.checkInClosesAt !== undefined ? body.checkInClosesAt : event.settings?.checkInClosesAt
    };
    const windowMinutes = body.checkInWindowMinutes ?? event.settings?.checkInWindowMinutes ?? 60;
    const opens = next.opens ? +new Date(next.opens) : +event.startAt - windowMinutes * 60000;
    const closes = next.closes ? +new Date(next.closes) : +event.endAt;
    if (closes <= opens) return fail(res, 400, 'Giờ đóng cổng phải sau giờ mở cổng.', 'INVALID_CHECKIN_WINDOW');

    const update = { $inc: { __v: 1 } };
    if (Object.keys(set).length) update.$set = set;
    if (Object.keys(unset).length) update.$unset = unset;

    const updated = await Event.findOneAndUpdate(
      { _id: id, status: { $nin: ['cancelled', 'completed'] }, updatedAt: event.updatedAt, __v: event.__v },
      update, { returnDocument: 'after', runValidators: true });
    if (!updated) return fail(res, 409, 'Sự kiện vừa thay đổi. Hãy tải lại rồi thử lại.', 'EVENT_CHANGED');
    return ok(res, updated);
  } catch (err) {
    next(err);
  }
}

function policyError(message, code = 'EVENT_CHANGED', status = 409) {
  return Object.assign(new Error(message), { publicCode: code, status });
}

async function reviewReady(event, session) {
  if (!await organizationIsActive(event.organizationId, session)) throw policyError('Tổ chức chưa hoạt động hoặc đã bị khóa.', 'ORGANIZATION_LOCKED');
  if (+event.endAt <= Date.now() || !event.location?.address?.trim() || !event.gates?.length || event.gates.some(gate => !gate.code)) {
    throw policyError('Cần địa điểm, thời gian chưa kết thúc và ít nhất một cổng có mã.', 'EVENT_NOT_READY');
  }
  if (!await TicketType.exists({ eventId: event._id, isActive: { $ne: false }, price: 0,
    $or: [{ quantityLimit: null }, { $expr: { $lt: ['$quantitySold', '$quantityLimit'] } }] }).session(session)) {
    throw policyError('Cần ít nhất một hạng vé miễn phí còn chỗ.', 'EVENT_NOT_READY');
  }
}

// All review actions require the version actually displayed to the reviewer.
// Ticket edits also write this Event, so a simultaneous edit cannot slip past review.
async function changeReview(req, res, next, action) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, 'Event ID không hợp lệ', 'INVALID_ID');
    let updated;
    await withTransaction(async session => {
      const event = await Event.findById(req.params.id).session(session);
      if (!event) throw policyError('Không tìm thấy sự kiện', 'EVENT_NOT_FOUND', 404);
      if (req.user.role === 'organizer' && String(event.organizationId) !== String(req.user.organizationId)) throw policyError('Không có quyền thao tác sự kiện này', 'FORBIDDEN', 403);
      if (['cancelled', 'completed'].includes(event.status)) throw policyError('Sự kiện đã đóng.', 'EVENT_CLOSED');
      if (+event.updatedAt !== +new Date(req.body.expectedUpdatedAt) || event.__v !== req.body.expectedVersion) throw policyError('Hồ sơ vừa thay đổi. Hãy tải lại trước khi thao tác.');
      const at = new Date();
      const changes = {};
      let historyAction = action;
      if (action === 'submitted') {
        if (!['draft', 'rejected'].includes(event.reviewStatus)) throw policyError('Hồ sơ không ở trạng thái có thể gửi duyệt.');
        await reviewReady(event, session);
        Object.assign(changes, { status: 'draft', reviewStatus: 'pending', submittedAt: at, submittedBy: req.user.id, reviewReason: '' });
      } else if (action === 'withdrawn') {
        if (!['pending', 'approved'].includes(event.reviewStatus)) throw policyError('Hồ sơ không ở trạng thái có thể rút.');
        if (event.stats.totalRegistered > 0 || await Attendee.exists({ eventId: event._id }).session(session)) throw policyError('Sự kiện đã phát vé. Không thể rút hồ sơ để thay đổi nội dung đã duyệt.', 'EVENT_HAS_TICKETS');
        Object.assign(changes, { status: 'draft', reviewStatus: 'draft', reviewReason: '' });
      } else {
        if (event.reviewStatus !== 'pending') throw policyError('Hồ sơ không còn chờ duyệt.');
        historyAction = req.body.decision;
        if (historyAction === 'approved') await reviewReady(event, session);
        Object.assign(changes, { reviewStatus: historyAction, status: historyAction === 'approved' ? 'published' : 'draft', reviewedAt: at, reviewedBy: req.user.id, reviewReason: req.body.reason || '' });
      }
      updated = await Event.findOneAndUpdate({ _id: event._id, __v: event.__v, updatedAt: event.updatedAt, reviewStatus: event.reviewStatus, status: event.status }, {
        $set: changes, $inc: { __v: 1 }, $push: { reviewHistory: { action: historyAction, actorId: req.user.id, at, reason: req.body.reason || '' } }
      }, { session, returnDocument: 'after', runValidators: true });
      if (!updated) throw policyError('Hồ sơ vừa thay đổi. Hãy tải lại.');
    });
    return ok(res, updated);
  } catch (error) {
    if (error.publicCode) return fail(res, error.status, error.message, error.publicCode);
    next(error);
  }
}

const submitEvent = (req, res, next) => changeReview(req, res, next, 'submitted');
const withdrawEvent = (req, res, next) => changeReview(req, res, next, 'withdrawn');
const reviewEvent = (req, res, next) => changeReview(req, res, next, 'reviewed');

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

    const deleted = await Event.findOneAndUpdate(
      { _id: id, status: { $ne: 'cancelled' } },
      { $set: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: req.user.id }, $inc: { __v: 1 } },
      { returnDocument: 'after' }
    );

    if (!deleted) return ok(res, { message: 'Sự kiện đã được hủy trước đó' });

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
  updateCheckInWindow,
  deleteEventById,
  submitEvent, withdrawEvent, reviewEvent
};
