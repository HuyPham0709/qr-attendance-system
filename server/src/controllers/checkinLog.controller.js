const mongoose = require('mongoose');
const CheckInLog = require('../models/CheckInLog.model');
const Event = require('../models/Event.model');
const Attendee = require('../models/Attendee.model');
const { ok, fail } = require('../utils/apiResponse');
const { authenticate, authorize, ensureEventAccess } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { listCheckInLogsSchema } = require('../validators/checkinLog.validator');

async function listCheckInLogs(req, res, next) {
  try {
    const parsed = listCheckInLogsSchema.parse(req.query);
    const page = parsed.page;
    const limit = parsed.limit;
    const skip = (page - 1) * limit;
    const { eventId, result, attendeeId, search } = parsed;

    const filter = {};

    // LỖ HỔNG ĐÃ VÁ: bản trước dùng filter.eventId = {$in: orgEventIds} cho
    // organizer rồi NGAY SAU ĐÓ lại ghi đè vô điều kiện bằng
    // "if (eventId) filter.eventId = eventId" — nghĩa là organizer (và đặc
    // biệt scanner_staff, vốn hoàn toàn không có nhánh xử lý riêng) có thể
    // truyền eventId bất kỳ để xem log check-in (kèm tên/email người tham
    // dự) của sự kiện KHÔNG thuộc quyền quản lý/không được gán cho mình.
    if (req.user.role === 'organizer') {
      const orgEventIds = await Event.find({ organizationId: req.user.organizationId }).distinct('_id');
      if (eventId) {
        if (!orgEventIds.some((id) => id.toString() === eventId)) {
          return fail(res, 403, 'Bạn không có quyền xem log của event này', 'FORBIDDEN');
        }
        filter.eventId = eventId;
      } else {
        filter.eventId = { $in: orgEventIds };
      }
    } else if (req.user.role === 'scanner_staff') {
      if (!eventId) {
        return fail(res, 400, 'Thiếu eventId', 'MISSING_EVENT_ID');
      }
      if (!mongoose.Types.ObjectId.isValid(eventId)) {
        return fail(res, 400, 'eventId không hợp lệ', 'INVALID_ID');
      }
      if (!(await ensureEventAccess(req.user, eventId))) {
        return fail(res, 403, 'Bạn không được gán vào sự kiện này', 'EVENT_NOT_ASSIGNED');
      }
      filter.eventId = eventId;
    } else if (eventId) {
      // super_admin: được lọc theo eventId bất kỳ, không giới hạn.
      filter.eventId = eventId;
    }

    if (result) {
      filter.result = result;
    }

    if (attendeeId) {
      filter.attendeeId = attendeeId;
    }
    if (search) {
      const literal = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const Attendee = require('../models/Attendee.model');
      const User = require('../models/User.model');
      const [attendeeIds, userIds] = await Promise.all([
        Attendee.find({ eventId: filter.eventId || { $exists: true }, $or: [{ fullName: { $regex: literal, $options: 'i' } }, { email: { $regex: literal, $options: 'i' } }] }).distinct('_id'),
        User.find({ $or: [{ name: { $regex: literal, $options: 'i' } }, { email: { $regex: literal, $options: 'i' } }] }).distinct('_id')
      ]);
      filter.$or = [{ attendeeId: { $in: attendeeIds } }, { scannedBy: { $in: userIds } }];
    }

    const [logs, total] = await Promise.all([
      CheckInLog.find(filter)
        .populate('eventId', 'name')
        .populate('attendeeId', 'fullName email')
        .populate('scannedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      CheckInLog.countDocuments(filter)
    ]);

    const safeLogs = logs.map(log => ({
      ...log,
      eventName: log.eventId?.name || 'Unknown Event',
      attendeeName: log.attendeeId?.fullName || 'Unknown',
      attendeeEmail: log.attendeeId?.email || '',
      scannedByName: log.scannedBy?.name || 'Unknown',
      scannedByEmail: log.scannedBy?.email || ''
    }));

    return ok(res, {
      data: safeLogs,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    if (err.name === 'ZodError') {
      return fail(res, 400, 'Tham số không hợp lệ', 'VALIDATION_ERROR');
    }
    next(err);
  }
}

module.exports = { listCheckInLogs };
