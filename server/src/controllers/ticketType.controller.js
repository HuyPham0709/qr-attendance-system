// server/src/controllers/ticketType.controller.js
//
// Controller cho TicketType CRUD operations
// - Nhà tổ chức chỉnh nội dung vé; Admin đọc hồ sơ để kiểm duyệt.

const mongoose = require('mongoose');
const TicketType = require('../models/TicketType.model');
const Event = require('../models/Event.model');
const User = require('../models/User.model');
const { ensureEventAccess } = require('../middlewares/auth.middleware');
const { ok, fail } = require('../utils/apiResponse');
const { withTransaction } = require('../utils/mongoTransaction');
const { publicEventFilter, organizationIsActive } = require('../services/eventPolicy.service');

async function mutateTicket(eventId, user, operation, { stopSales = false } = {}) {
  let result;
  await withTransaction(async session => {
    const event = await Event.findById(eventId).session(session);
    if (!event) throw Object.assign(new Error('Không tìm thấy sự kiện'), { status: 404, code: 'EVENT_NOT_FOUND' });
    if (!await organizationIsActive(event.organizationId, session)) throw Object.assign(new Error('Tổ chức đã bị khóa.'), { status: 409, code: 'ORGANIZATION_LOCKED' });
    if (user.role !== 'organizer' || String(event.organizationId) !== String(user.organizationId)) throw Object.assign(new Error('Chỉ nhà tổ chức sở hữu sự kiện được quản lý vé'), { status: 403, code: 'FORBIDDEN' });
    if (['cancelled', 'completed'].includes(event.status) || +event.endAt <= Date.now() || event.reviewStatus === 'pending' || (event.reviewStatus === 'approved' && !stopSales)) {
      throw Object.assign(new Error('Hạng vé đã gửi duyệt không thể chỉnh sửa. Rút hồ sơ chưa phát vé để sửa; vẫn có thể ngừng bán vé đã duyệt.'), { status: 409, code: 'EVENT_REVIEW_LOCKED' });
    }
    const touched = await Event.updateOne({ _id: event._id, __v: event.__v, updatedAt: event.updatedAt, status: event.status, reviewStatus: event.reviewStatus }, { $inc: { __v: 1 } }, { session });
    if (!touched.matchedCount) throw Object.assign(new Error('Hồ sơ vừa thay đổi. Hãy tải lại.'), { status: 409, code: 'EVENT_CHANGED' });
    result = await operation(session);
  });
  return result;
}

/**
 * POST /api/ticket-types
 * Tạo loại vé mới
 */
async function createTicketType(req, res, next) {
  try {
    const payload = req.body;
    const { eventId } = payload;

    // Kiểm tra event có tồn tại không
    const event = await Event.findById(eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
    }

    // Organizer chỉ được tạo vé cho event của mình
    if (req.user.role === 'organizer' && 
        event.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền tạo vé cho sự kiện này', 'FORBIDDEN');
    }

    if ((payload.price ?? 0) !== 0) return fail(res, 409, 'Hiện chỉ hỗ trợ vé miễn phí.', 'PAYMENT_NOT_AVAILABLE');
    const ticketType = await mutateTicket(eventId, req.user, async session => (await TicketType.create([payload], { session }))[0]);
    return ok(res, ticketType, 201);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/ticket-types
 * Lấy danh sách vé (filter theo eventId query param)
 */
async function listTicketTypes(req, res, next) {
  try {
    const { eventId } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;

    const filter = { isActive: { $ne: false } };
    const publicView = !req.user || req.query.public === '1';
    if (publicView) filter.price = 0;

    let allowedEventIds;
    if (publicView) {
      allowedEventIds = await Event.find(await publicEventFilter()).distinct('_id');
    } else if (req.user?.role === 'organizer') {
      allowedEventIds = await Event.find({ organizationId: req.user.organizationId }).distinct('_id');
    } else if (req.user?.role === 'scanner_staff') {
      const staff = await User.findById(req.user.id).select('assignedEvents').lean();
      allowedEventIds = staff?.assignedEvents || [];
    }
    if (allowedEventIds) filter.eventId = { $in: allowedEventIds };

    if (eventId) {
      if (!mongoose.Types.ObjectId.isValid(eventId)) {
        return fail(res, 400, 'eventId không hợp lệ', 'INVALID_ID');
      }
      if (allowedEventIds && !allowedEventIds.some(id => String(id) === String(eventId))) {
        return fail(res, req.user ? 403 : 404, 'Không tìm thấy vé của sự kiện này', 'FORBIDDEN');
      }
      filter.eventId = eventId;
    }

    const ticketTypes = await TicketType.find(filter)
      .populate('eventId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await TicketType.countDocuments(filter);

    return ok(res, {
      data: ticketTypes,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/ticket-types/:id
 * Lấy chi tiết 1 loại vé
 */
async function getTicketTypeById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Ticket Type ID không hợp lệ', 'INVALID_ID');
    }

    const ticketType = await TicketType.findOne({ _id: id, isActive: { $ne: false } }).populate('eventId', 'name organizationId status').lean();
    if (!ticketType) {
      return fail(res, 404, 'Không tìm thấy loại vé', 'TICKET_TYPE_NOT_FOUND');
    }
    if (!req.user || req.query?.public === '1') {
      if (ticketType.price > 0 || !await Event.exists({ _id: ticketType.eventId?._id, ...await publicEventFilter() })) return fail(res, 404, 'Không tìm thấy loại vé', 'TICKET_TYPE_NOT_FOUND');
    }

    // Organizer: check quyền
    if (req.user && req.user.role === 'organizer' && 
        ticketType.eventId.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền xem vé này', 'FORBIDDEN');
    }
    if (req.user?.role === 'scanner_staff' && !(await ensureEventAccess(req.user, ticketType.eventId?._id))) {
      return fail(res, 403, 'Bạn không được gán vào sự kiện này', 'FORBIDDEN');
    }

    return ok(res, ticketType);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/ticket-types/:id
 * Cập nhật loại vé
 */
async function updateTicketTypeById(req, res, next) {
  try {
    const { id } = req.params;
    const payload = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Ticket Type ID không hợp lệ', 'INVALID_ID');
    }

    const ticketType = await TicketType.findById(id).populate('eventId', 'organizationId');
    if (!ticketType) {
      return fail(res, 404, 'Không tìm thấy loại vé', 'TICKET_TYPE_NOT_FOUND');
    }

    // Organizer: check quyền
    if (req.user.role === 'organizer' && 
        ticketType.eventId.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền sửa vé này', 'FORBIDDEN');
    }

    // Không cho sửa eventId
    delete payload.eventId;
    if (payload.quantityLimit != null && payload.quantityLimit < ticketType.quantitySold) {
      return fail(res, 409, 'Giới hạn vé không thể thấp hơn số vé đã phát', 'LIMIT_BELOW_SOLD');
    }

    const updateFilter = { _id: id };
    if (payload.quantityLimit != null) updateFilter.quantitySold = { $lte: payload.quantityLimit };
    if (payload.price != null && payload.price !== 0) return fail(res, 409, 'Hiện chỉ hỗ trợ vé miễn phí.', 'PAYMENT_NOT_AVAILABLE');
    const updated = await mutateTicket(ticketType.eventId._id, req.user, session => TicketType.findOneAndUpdate(updateFilter, { $set: payload }, { session, returnDocument: 'after', runValidators: true }));
    if (!updated) return fail(res, 409, 'Số vé vừa thay đổi; giới hạn mới thấp hơn số vé đã phát', 'LIMIT_BELOW_SOLD');
    return ok(res, updated);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/ticket-types/:id
 * Xóa loại vé
 */
async function deleteTicketTypeById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Ticket Type ID không hợp lệ', 'INVALID_ID');
    }

    const ticketType = await TicketType.findById(id).populate('eventId', 'organizationId');
    if (!ticketType) {
      return fail(res, 404, 'Không tìm thấy loại vé', 'TICKET_TYPE_NOT_FOUND');
    }

    // Organizer: check quyền
    if (req.user.role === 'organizer' && 
        ticketType.eventId.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền xóa vé này', 'FORBIDDEN');
    }

    await mutateTicket(ticketType.eventId._id, req.user, session => TicketType.findByIdAndUpdate(id, { isActive: false }, { session }), { stopSales: true });
    return ok(res, { message: 'Loại vé đã được vô hiệu hóa' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createTicketType,
  listTicketTypes,
  getTicketTypeById,
  updateTicketTypeById,
  deleteTicketTypeById
};
