
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const XLSX = require('xlsx');
const Attendee = require('../models/Attendee.model');
const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');
const CheckInLog = require('../models/CheckInLog.model');
const RegistrationChallenge = require('../models/RegistrationChallenge.model');
const { sendTicketQrEmail, sendRegistrationCodeEmail } = require('../services/email.service');
const { ok, fail } = require('../utils/apiResponse');
const { ensureEventAccess } = require('../middlewares/auth.middleware');
const { withTransaction, supportsMongoTransactions } = require('../utils/mongoTransaction');
const { organizationIsActive, bookingEventFilter } = require('../services/eventPolicy.service');

const REGISTRABLE_STATUSES = ['published', 'ongoing'];
const CHALLENGE_TTL_MS = 10 * 60 * 1000;

function hashChallengeCode(challengeId, code) {
  return crypto.createHmac('sha256', process.env.JWT_ACCESS_SECRET)
    .update(`${challengeId}:${code}`).digest('hex');
}

/** Trả về QR dưới dạng data URL từ token đã lưu sẵn trên attendee (không rotating). */
async function toQrDataUrl(qrToken) {
  return QRCode.toDataURL(qrToken, { margin: 1, width: 320 });
}

/** Định dạng lại 1 attendee sang shape an toàn để trả về public (không lộ qrSecret, version nội bộ...). */
function toPublicAttendee(attendee) {
  return {
    id: attendee._id,
    ticketCode: attendee.ticketCode || null,
    fullName: attendee.fullName,
    email: attendee.email,
    phone: attendee.phone || null,
    status: attendee.status,
    isCheckedIn: Boolean(attendee.checkIn?.isCheckedIn),
    checkInAt: attendee.checkIn?.checkInAt || null,
    customFields: attendee.customFields || null,
    event: attendee.eventId && typeof attendee.eventId === 'object'
      ? {
          id: attendee.eventId._id,
          name: attendee.eventId.name,
          startAt: attendee.eventId.startAt,
          endAt: attendee.eventId.endAt,
          address: attendee.eventId.location?.address || null,
          status: attendee.eventId.status
        }
      : { id: attendee.eventId },
    ticketType: attendee.ticketTypeId && typeof attendee.ticketTypeId === 'object'
      ? { id: attendee.ticketTypeId._id, name: attendee.ticketTypeId.name }
      : null
  };
}

// ============================== PUBLIC ==============================

async function requestRegistrationCode(req, res, next) {
  try {
    const { eventId, ticketTypeId, email } = req.body;
    const event = await Event.findById(eventId);
    if (!event || event.reviewStatus !== 'approved' || !REGISTRABLE_STATUSES.includes(event.status) || +new Date(event.endAt) <= Date.now() || !await organizationIsActive(event.organizationId)) {
      return fail(res, 409, 'Sự kiện không mở đăng ký', 'EVENT_NOT_OPEN');
    }
    const ticket = await TicketType.findOne({ _id: ticketTypeId, eventId, isActive: { $ne: false }, price: 0 });
    if (!ticket) return fail(res, 400, 'Vé miễn phí không hợp lệ', 'TICKET_TYPE_NOT_FOUND');
    if (ticket.quantityLimit != null && ticket.quantitySold >= ticket.quantityLimit) {
      return fail(res, 409, 'Vé đã hết chỗ', 'TICKET_SOLD_OUT');
    }
    if (await Attendee.exists({ eventId, email })) {
      return fail(res, 409, 'Email này đã có vé trong sự kiện', 'ALREADY_REGISTERED');
    }
    const recent = await RegistrationChallenge.findOne({ eventId, email, createdAt: { $gt: new Date(Date.now() - 60000) } }).lean();
    if (recent) return fail(res, 429, 'Vui lòng đợi 60 giây trước khi xin mã mới', 'CODE_COOLDOWN');

    const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
    const cooldownKey = `${eventId}:${email.toLowerCase()}`;
    const existing = await RegistrationChallenge.findOne({ cooldownKey });
    const _id = existing?._id || new mongoose.Types.ObjectId();
    const payload = { ...req.body, cooldownKey, codeHash: hashChallengeCode(_id, code),
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS), createdAt: new Date(), attempts: 0, usedAt: null };
    const challenge = existing
      ? await RegistrationChallenge.findOneAndUpdate({ _id, createdAt: { $lte: new Date(Date.now() - 60000) } },
        { $set: payload }, { returnDocument: 'after', timestamps: false })
      : await RegistrationChallenge.create({ _id, ...payload });
    if (!challenge) return fail(res, 429, 'Vui lòng đợi 60 giây trước khi xin mã mới', 'CODE_COOLDOWN');
    try {
      await sendRegistrationCodeEmail({ eventName: event.name, email, code });
    } catch (error) {
      await RegistrationChallenge.deleteOne({ _id: challenge._id });
      return fail(res, 503, 'Không gửi được mã xác minh. Vui lòng thử lại sau.', 'EMAIL_DELIVERY_FAILED');
    }
    return ok(res, { challengeId: challenge._id, expiresAt: challenge.expiresAt }, 202);
  } catch (error) {
    if (error.code === 11000) return fail(res, 429, 'Vui lòng đợi 60 giây trước khi xin mã mới', 'CODE_COOLDOWN');
    next(error);
  }
}

/**
 * POST /api/attendees/register
 * Đăng ký công khai (không cần tài khoản). Body đã qua validate middleware
 * (registerAttendeeSchema): eventId, ticketTypeId?, fullName, email, phone?.
 */
async function registerAttendee(req, res, next) {
  let challenge;
  let eventId, ticketTypeId, fullName, email, phone, customFields;
  let reservedTicketType = null;
  let ticketType = null;
  let attendee = null;
  let registrationCommitted = false;
  let statsUpdated = false;
  let challengeConsumed = false;
  const hasTransactions = supportsMongoTransactions();

  try {
    if (!mongoose.Types.ObjectId.isValid(req.body.challengeId)) return fail(res, 400, 'Mã yêu cầu không hợp lệ', 'INVALID_CHALLENGE');
    challenge = await RegistrationChallenge.findById(req.body.challengeId).select('+codeHash');
    if (!challenge || challenge.usedAt || challenge.expiresAt <= new Date() || challenge.attempts >= 5) {
      return fail(res, 410, 'Mã xác minh hết hạn hoặc đã dùng', 'CHALLENGE_EXPIRED');
    }
    const suppliedHash = hashChallengeCode(challenge._id, req.body.verificationCode);
    if (!crypto.timingSafeEqual(Buffer.from(suppliedHash, 'hex'), Buffer.from(challenge.codeHash, 'hex'))) {
      await RegistrationChallenge.updateOne({ _id: challenge._id, usedAt: null, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } });
      return fail(res, 400, 'Mã xác minh không đúng', 'INVALID_VERIFICATION_CODE');
    }
    ({ eventId, ticketTypeId, fullName, email, phone, customFields } = challenge.toObject());
    const event = await Event.findById(eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy sự kiện', 'EVENT_NOT_FOUND');
    }
    if (event.reviewStatus !== 'approved' || !REGISTRABLE_STATUSES.includes(event.status) || !await organizationIsActive(event.organizationId)) {
      return fail(
        res,
        409,
        'Sự kiện hiện không mở đăng ký (chưa công bố, đã kết thúc hoặc đã huỷ).',
        'EVENT_NOT_OPEN'
      );
    }
    if (new Date(event.endAt).getTime() <= Date.now()) {
      return fail(res, 409, 'Sự kiện đã kết thúc, không thể đăng ký thêm vé.', 'EVENT_ENDED');
    }

    if (ticketTypeId) {
      ticketType = await TicketType.findOne({ _id: ticketTypeId, isActive: { $ne: false } });
      if (!ticketType || String(ticketType.eventId) !== String(eventId)) {
        return fail(res, 400, 'Loại vé không hợp lệ cho sự kiện này', 'TICKET_TYPE_NOT_FOUND');
      }
      if (ticketType.price > 0) return fail(res, 409, 'Vé trả phí chưa mở bán vì chưa tích hợp thanh toán', 'PAYMENT_NOT_AVAILABLE');

    }

    await withTransaction(async (session) => {
      const options = session ? { session } : {};
      if (!await organizationIsActive(event.organizationId, session)) throw Object.assign(new Error('Tổ chức đã bị khóa.'), { publicCode: 'ORGANIZATION_LOCKED', status: 409 });
      const reservationFilter = { _id: ticketTypeId, eventId, isActive: { $ne: false }, price: 0 };
      reservationFilter.$or = [{ quantityLimit: null }, { $expr: { $lt: ['$quantitySold', '$quantityLimit'] } }];
      reservedTicketType = await TicketType.findOneAndUpdate(
        reservationFilter,
        { $inc: { quantitySold: 1 } },
        { ...options, returnDocument: 'after' }
      );
      if (!reservedTicketType) {
        const error = new Error('Loại vé này đã hết chỗ.');
        error.status = 409;
        error.publicCode = 'TICKET_SOLD_OUT';
        throw error;
      }
      [attendee] = await Attendee.create([{
        eventId, ticketTypeId: reservedTicketType._id, fullName, email, phone, customFields,
        emailVerifiedAt: new Date()
      }], options);
      const eventUpdate = await Event.updateOne(
        { _id: eventId, ...bookingEventFilter() },
        { $inc: { 'stats.totalRegistered': 1 } },
        options
      );
      if (!eventUpdate.matchedCount) throw new Error('Sự kiện đã đóng trong lúc đăng ký');
      statsUpdated = true;
      const consumed = await RegistrationChallenge.updateOne(
        { _id: challenge._id, usedAt: null, codeHash: challenge.codeHash, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } },
        { $set: { usedAt: new Date() } }, options
      );
      if (!consumed.matchedCount) throw new Error('Mã xác minh đã dùng hoặc hết hạn trong lúc đăng ký');
      challengeConsumed = true;
    });
    registrationCommitted = true;

    const qrDataUrl = await toQrDataUrl(attendee.qrCode);

    let emailResult = { devMode: true };
    try {
      emailResult = await sendTicketQrEmail({
        event,
        attendee,
        qrDataUrl,
        subjectPrefix: 'Vé tham dự'
      });
    } catch (err) {
      // Đăng ký vẫn coi là THÀNH CÔNG dù gửi email lỗi (vé đã tạo trong
      // DB) — người dùng vẫn thấy QR ngay trên trang kết quả và có thể
      // tự "Gửi lại email" sau. Chỉ log lỗi để Organizer/dev biết SMTP có
      // vấn đề.
      console.error('[attendee.controller] Gửi email QR thất bại:', err);
    }

    return ok(
      res,
      {
        attendee: toPublicAttendee({ ...attendee.toObject(), eventId: event, ticketTypeId: reservedTicketType }),
        qrDataUrl,
        emailSent: !emailResult.devMode
      },
      201
    );
  } catch (err) {
    if (!registrationCommitted && !hasTransactions) {
      if (attendee) await Attendee.deleteOne({ _id: attendee._id }).catch(error => console.error('[register] attendee rollback failed:', error));
      if (reservedTicketType) await TicketType.findByIdAndUpdate(ticketTypeId, { $inc: { quantitySold: -1 } }).catch(error => console.error('[register] quota rollback failed:', error));
      if (statsUpdated) await Event.updateOne({ _id: eventId }, { $inc: { 'stats.totalRegistered': -1 } }).catch(error => console.error('[register] stats rollback failed:', error));
      if (challengeConsumed) await RegistrationChallenge.updateOne({ _id: challenge._id }, { $unset: { usedAt: 1 } }).catch(error => console.error('[register] challenge rollback failed:', error));
    }
    if (err.code === 11000) return fail(res, 409, 'Email này đã đăng ký sự kiện này rồi.', 'ALREADY_REGISTERED');
    if (err.publicCode) return fail(res, err.status, err.message, err.publicCode);
    next(err);
  }
}

/**
 * GET /api/attendees/lookup?email=...&ticketCode=...&eventId=...
 * Cần cả email và mã vé để không lộ QR chỉ bằng cách đoán email.
 */
async function lookupTickets(req, res, next) {
  try {
    const { email, ticketCode, eventId } = req.query;
    const filter = /^[a-f0-9]{24}$/i.test(ticketCode) ? { email, _id: ticketCode } : { email, ticketCode };
    if (eventId) filter.eventId = eventId;

    const attendees = await Attendee.find(filter)
      .populate('eventId', 'name startAt endAt location status')
      .populate('ticketTypeId', 'name')
      .sort({ createdAt: -1 })
      .lean();

    // A short human-readable ticket code is only a lookup reference. QR is
    // delivered to the verified mailbox; never expose a usable bearer token
    // from a public search, including for tickets issued before verification.
    const data = attendees.map(a => ({ ...toPublicAttendee(a), qrDataUrl: null }));

    return ok(res, data);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/attendees/resend
 * Gửi lại email chứa QR (mục 2.1.7: "resend khi gửi thất bại/mất email").
 * Body: { attendeeId, ticketCode }. Mã vé là bằng chứng người gọi đã
 * nhận vé; chỉ gửi tới email chủ vé và không trả QR trong API response.
 */
async function resendQrEmail(req, res, next) {
  try {
    const { attendeeId, ticketCode } = req.body;

    if (!mongoose.Types.ObjectId.isValid(attendeeId)) {
      return fail(res, 400, 'attendeeId không hợp lệ', 'INVALID_ID');
    }

    const codeFilter = /^[a-f0-9]{24}$/i.test(ticketCode) ? { _id: attendeeId } : { _id: attendeeId, ticketCode };
    if (/^[a-f0-9]{24}$/i.test(ticketCode) && String(attendeeId).toLowerCase() !== ticketCode.toLowerCase()) {
      return fail(res, 404, 'Không tìm thấy vé', 'ATTENDEE_NOT_FOUND');
    }
    const attendee = await Attendee.findOne(codeFilter);
    if (!attendee) {
      return fail(res, 404, 'Không tìm thấy vé', 'ATTENDEE_NOT_FOUND');
    }
    if (attendee.status === 'cancelled') {
      return fail(res, 409, 'Vé này đã bị huỷ, không thể gửi lại.', 'TICKET_CANCELLED');
    }

    const event = await Event.findById(attendee.eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy sự kiện của vé này', 'EVENT_NOT_FOUND');
    }

    const qrDataUrl = await toQrDataUrl(attendee.qrCode);
    const emailResult = await sendTicketQrEmail({
      event,
      attendee,
      qrDataUrl,
      subjectPrefix: 'Gửi lại vé'
    });

    return ok(res, { emailSent: !emailResult.devMode });
  } catch (err) {
    next(err);
  }
}

// ============================== ADMIN ==============================

async function listAttendees(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;
    const { eventId, status, search } = req.query;

    const filter = {};

    if (req.user.role === 'organizer') {
      const orgEventIds = await Event.find({ organizationId: req.user.organizationId }).distinct('_id');
      if (eventId) {
        if (!orgEventIds.some((id) => id.toString() === eventId)) {
          return fail(res, 403, 'Bạn không có quyền xem attendee của event này', 'FORBIDDEN');
        }
        filter.eventId = eventId;
      } else {
        filter.eventId = { $in: orgEventIds };
      }
    } else if (req.user.role === 'scanner_staff') {
      // LỖ HỔNG ĐÃ VÁ: trước đây scanner_staff truyền eventId bất kỳ đều
      // được chấp nhận thẳng, không kiểm tra có được Organizer gán vào
      // event đó hay không — nghĩa là 1 nhân viên có thể xem danh sách
      // attendee (tên, email, SĐT) của BẤT KỲ sự kiện nào trong hệ thống,
      // không chỉ sự kiện họ trực. Áp cùng rule ensureEventAccess() đã
      // dùng cho /api/checkin/scan, /manual, /sync.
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
      if (!mongoose.Types.ObjectId.isValid(eventId)) {
        return fail(res, 400, 'eventId không hợp lệ', 'INVALID_ID');
      }
      filter.eventId = eventId;
    }

    const allowedStatuses = new Set(['registered', 'checked_in', 'checked_out', 'cancelled', 'no_show']);
    if (status) {
      if (!allowedStatuses.has(status)) return fail(res, 400, 'Trạng thái không hợp lệ', 'INVALID_STATUS');
      filter.status = status;
    }

    if (search) {
      const safeSearch = String(search).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { fullName: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const [attendees, total] = await Promise.all([
      Attendee.find(filter)
        .populate('eventId', 'name organizationId')
        .populate('ticketTypeId', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Attendee.countDocuments(filter)
    ]);

    const safeAttendees = attendees.map(a => {
      const { qrSecret, qrCode, ...rest } = a;
      return rest;
    });

    return ok(res, {
      data: safeAttendees,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
}

async function getAttendee(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Attendee ID không hợp lệ', 'INVALID_ID');
    }

    const attendee = await Attendee.findById(id)
      .populate('eventId', 'name organizationId')
      .populate('ticketTypeId', 'name')
      .lean();

    if (!attendee) {
      return fail(res, 404, 'Không tìm thấy attendee', 'ATTENDEE_NOT_FOUND');
    }

    if (req.user.role === 'organizer') {
      // ĐÃ VÁ BUG: bản trước lấy attendee.eventId.organizationId (organizationId
      // của event, do đã populate('eventId', 'name organizationId')) rồi đem
      // đi Event.findById(...) — tức tìm 1 Event có _id = organizationId, gần
      // như không bao giờ khớp -> event luôn null -> API này luôn trả 403 cho
      // Organizer, kể cả với attendee đúng tổ chức của họ. So sánh thẳng
      // organizationId đã có sẵn từ populate, không cần query Event lần nữa.
      const eventOrganizationId = attendee.eventId?.organizationId;
      if (!eventOrganizationId || eventOrganizationId.toString() !== req.user.organizationId.toString()) {
        return fail(res, 403, 'Bạn không có quyền xem attendee này', 'FORBIDDEN');
      }
    }

    if (req.user.role === 'scanner_staff' && !(await ensureEventAccess(req.user, attendee.eventId?._id))) {
      return fail(res, 403, 'Bạn không được gán vào sự kiện này', 'EVENT_NOT_ASSIGNED');
    }

    const { qrSecret, qrCode, ...safeAttendee } = attendee;
    return ok(res, safeAttendee);
  } catch (err) {
    next(err);
  }
}

async function createAttendee(req, res, next) {
  let reservedTicket = null;
  let attendee = null;
  let committed = false;
  const hasTransactions = supportsMongoTransactions();
  try {
    const payload = req.body;
    const eventId = payload.eventId;

    const event = await Event.findById(eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy event', 'EVENT_NOT_FOUND');
    }

    if (req.user.role === 'organizer' && event.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền tạo attendee cho event này', 'FORBIDDEN');
    }
    if (req.user.role === 'organizer' && (event.reviewStatus !== 'approved' || !REGISTRABLE_STATUSES.includes(event.status) || +event.endAt <= Date.now())) return fail(res, 409, 'Chỉ phát vé sau khi Admin duyệt và khi sự kiện còn mở đăng ký.', 'EVENT_NOT_OPEN');

    if (payload.email) {
      const existing = await Attendee.findOne({
        eventId,
        email: payload.email.toLowerCase().trim()
      });
      if (existing) {
        return fail(res, 409, 'Email này đã tồn tại trong event', 'DUPLICATE_EMAIL_IN_EVENT');
      }
    }

    const ticket = await TicketType.findOne({ _id: payload.ticketTypeId, eventId, isActive: { $ne: false }, price: 0 });
    if (!ticket) return fail(res, 400, 'Chọn loại vé miễn phí hợp lệ cho sự kiện', 'TICKET_TYPE_NOT_FOUND');
    const ticketFilter = { _id: ticket._id, isActive: { $ne: false }, price: 0 };
    ticketFilter.$or = [{ quantityLimit: null }, { $expr: { $lt: ['$quantitySold', '$quantityLimit'] } }];
    await withTransaction(async (session) => {
      const options = session ? { session } : {};
      if (req.user.role === 'organizer' && !await organizationIsActive(event.organizationId, session)) throw Object.assign(new Error('Tổ chức đã bị khóa.'), { publicCode: 'ORGANIZATION_LOCKED', status: 409 });
      reservedTicket = await TicketType.findOneAndUpdate(ticketFilter, { $inc: { quantitySold: 1 } }, { ...options, returnDocument: 'after' });
      if (!reservedTicket) {
        const error = new Error('Loại vé này đã hết chỗ');
        error.status = 409;
        error.publicCode = 'TICKET_SOLD_OUT';
        throw error;
      }
      [attendee] = await Attendee.create([{ ...payload, ticketTypeId: reservedTicket._id }], options);
      const stats = await Event.updateOne({ _id: eventId, ...(req.user.role === 'organizer' ? bookingEventFilter() : { status: { $ne: 'cancelled' }, reviewStatus: { $ne: 'pending' } }) }, { $inc: { 'stats.totalRegistered': 1 } }, options);
      if (!stats.matchedCount) throw new Error('Sự kiện biến mất trong lúc tạo vé');
    });
    committed = true;
    const { qrSecret, qrCode, ...safeAttendee } = attendee.toObject();
    return ok(res, safeAttendee, 201);
  } catch (err) {
    if (!committed && !hasTransactions) {
      if (attendee) await Attendee.deleteOne({ _id: attendee._id }).catch(error => console.error('[createAttendee] rollback attendee failed:', error));
      if (reservedTicket) await TicketType.findByIdAndUpdate(reservedTicket._id, { $inc: { quantitySold: -1 } }).catch(error => console.error('[createAttendee] rollback quota failed:', error));
    }
    if (err.code === 11000) return fail(res, 409, 'Email đã tồn tại trong sự kiện', 'DUPLICATE_EMAIL_IN_EVENT');
    if (err.publicCode) return fail(res, err.status, err.message, err.publicCode);
    next(err);
  }
}

async function updateAttendee(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Attendee ID không hợp lệ', 'INVALID_ID');
    }

    const attendee = await Attendee.findById(id);
    if (!attendee) {
      return fail(res, 404, 'Không tìm thấy attendee', 'ATTENDEE_NOT_FOUND');
    }

    const event = await Event.findById(attendee.eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy event của attendee', 'EVENT_NOT_FOUND');
    }

    if (req.user.role === 'organizer' && event.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền sửa attendee này', 'FORBIDDEN');
    }

    const updated = await Attendee.findByIdAndUpdate(id, req.body, { new: true, runValidators: true });
    const { qrSecret, qrCode, ...safeAttendee } = updated.toObject();
    return ok(res, safeAttendee);
  } catch (err) {
    next(err);
  }
}

async function deleteAttendee(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Attendee ID không hợp lệ', 'INVALID_ID');
    }

    const attendee = await Attendee.findById(id);
    if (!attendee) {
      return fail(res, 404, 'Không tìm thấy attendee', 'ATTENDEE_NOT_FOUND');
    }

    const event = await Event.findById(attendee.eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy event của attendee', 'EVENT_NOT_FOUND');
    }

    if (req.user.role === 'organizer' && event.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền xóa attendee này', 'FORBIDDEN');
    }

    // Giữ vé và dấu vết người hủy. Không tăng qrVersion: status=cancelled
    // đã chặn check-in, còn tăng version riêng sẽ khiến QR lưu trong DB lệch.
    await Attendee.findOneAndUpdate(
      { _id: id, status: { $ne: 'cancelled' } },
      { $set: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: req.user.id }, $inc: { version: 1 } }
    );
    return ok(res, { message: 'Attendee đã được hủy' });
  } catch (err) {
    next(err);
  }
}

async function importAttendees(req, res, next) {
  try {
    if (!req.file) {
      return fail(res, 400, 'Thiếu file upload', 'MISSING_FILE');
    }

    const eventId = req.body.eventId || req.query.eventId;
    if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
      return fail(res, 400, 'eventId không hợp lệ hoặc thiếu (gửi kèm trong form field eventId)', 'INVALID_EVENT_ID');
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy event', 'EVENT_NOT_FOUND');
    }

    if (req.user.role === 'organizer' && event.organizationId.toString() !== req.user.organizationId.toString()) {
      return fail(res, 403, 'Bạn không có quyền import attendee cho event này', 'FORBIDDEN');
    }
    if (event.reviewStatus === 'pending' || (req.user.role === 'organizer' && (event.reviewStatus !== 'approved' || !REGISTRABLE_STATUSES.includes(event.status) || +event.endAt <= Date.now()))) return fail(res, 409, 'Chỉ nhập người tham dự khi sự kiện đã duyệt và đang mở đăng ký.', 'EVENT_NOT_OPEN');

    let workbook;
    try {
      workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    } catch (err) {
      return fail(res, 400, 'Không thể đọc file Excel/CSV', 'INVALID_FILE');
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

    if (!rawRows.length) {
      return fail(res, 400, 'File không có dữ liệu', 'EMPTY_FILE');
    }

    const existingEmails = await Attendee.find({ eventId })
      .select('email')
      .lean();
    const existingEmailSet = new Set(
      existingEmails.map(e => e.email.toLowerCase().trim())
    );

    const results = [];
    const errors = [];

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNum = i + 2;

      const fullName = getCell(row, ['Họ tên', 'Họ và Tên', 'Họ và tên', 'fullName', 'name', 'Name']).trim();
      const email = getCell(row, ['Email', 'email', 'E-mail']).trim().toLowerCase();
      const phone = getCell(row, ['SĐT', 'Điện thoại', 'Số điện thoại', 'phone', 'Phone']).trim();
      const ticketName = getCell(row, ['Loại vé', 'Loại Vé', 'ticket', 'ticketType', 'Ticket Type']).trim();
      const statusRaw = getCell(row, ['Trạng Thái', 'Trạng thái', 'Status', 'status']).trim();
      const qrVersionRaw = getCell(row, ['Phiên bản QR', 'QR Version', 'qrVersion']);
      const gate = getCell(row, ['Cổng', 'Cổng soát vé', 'Gate', 'gate']).trim();
      const checkInAtRaw = getCell(row, ['Thời gian điểm danh', 'Thời gian check-in', 'checkInAt']).trim();

      if (!fullName) {
        errors.push({ row: rowNum, error: 'Thiếu họ tên', data: row });
        continue;
      }

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: rowNum, error: 'Email không hợp lệ', data: row });
        continue;
      }

      if (existingEmailSet.has(email)) {
        errors.push({ row: rowNum, error: 'Email đã tồn tại trong event', data: row });
        continue;
      }

      const statusMap = {
        'registered': 'registered', 'đã đăng ký': 'registered',
        'checked_in': 'checked_in', 'đã check-in': 'checked_in', 'đã check in': 'checked_in',
        'checked_out': 'checked_out', 'đã ra về': 'checked_out',
        'cancelled': 'cancelled', 'đã hủy': 'cancelled', 'hủy': 'cancelled', 'đã thu hồi': 'cancelled',
        'no_show': 'no_show', 'vắng mặt': 'no_show'
      };
      const status = statusRaw ? statusMap[statusRaw.toLowerCase()] : 'registered';
      if (!status) {
        errors.push({ row: rowNum, error: 'Trạng thái không hợp lệ', data: row });
        continue;
      }
      const qrVersion = qrVersionRaw ? Number(qrVersionRaw) : 1;
      if (!Number.isInteger(qrVersion) || qrVersion < 1) {
        errors.push({ row: rowNum, error: 'Phiên bản QR không hợp lệ', data: row });
        continue;
      }
      const checkedIn = status === 'checked_in' || status === 'checked_out';
      const checkInAt = checkInAtRaw ? new Date(checkInAtRaw) : new Date();
      if (checkedIn && Number.isNaN(checkInAt.getTime())) {
        errors.push({ row: rowNum, error: 'Thời gian điểm danh không hợp lệ', data: row });
        continue;
      }

      const ticketType = ticketName
        ? await TicketType.findOne({ eventId, name: ticketName, price: 0, isActive: { $ne: false } }).lean()
        : (await TicketType.find({ eventId, price: 0, isActive: { $ne: false } }).limit(2).lean()).length === 1
          ? (await TicketType.findOne({ eventId, price: 0, isActive: { $ne: false } }).lean())
          : null;
      if (!ticketType) {
        errors.push({ row: rowNum, error: 'Thiếu hoặc sai loại vé miễn phí', data: row });
        continue;
      }
      const ticketTypeId = ticketType._id;

      const attendeeData = {
        eventId,
        fullName,
        email,
        phone: phone || undefined,
        ticketTypeId,
        status,
        qrVersion,
        checkIn: checkedIn ? { isCheckedIn: true, checkInAt, gate: gate || undefined, method: 'manual',
          checkInBy: req.user.id, manualReason: 'Nhập danh sách điểm danh từ Excel' } : undefined
      };

      let reserved = false;
      let createdAttendee = null;
      let statsUpdated = false;
      try {
        await withTransaction(async (session) => {
          const options = session ? { session } : {};
          if (req.user.role === 'organizer' && !await organizationIsActive(event.organizationId, session)) throw Object.assign(new Error('Tổ chức đã bị khóa.'), { publicCode: 'ORGANIZATION_LOCKED', status: 409 });
          const filter = { _id: ticketTypeId, eventId, price: 0, isActive: { $ne: false } };
          filter.$or = [{ quantityLimit: null }, { $expr: { $lt: ['$quantitySold', '$quantityLimit'] } }];
          const reservation = await TicketType.findOneAndUpdate(filter, { $inc: { quantitySold: 1 } }, options);
          if (!reservation) throw new Error('Loại vé đã hết chỗ');
          reserved = true;
          [createdAttendee] = await Attendee.create([attendeeData], options);
          const stats = await Event.updateOne({ _id: eventId, ...(req.user.role === 'organizer' ? bookingEventFilter() : { status: { $ne: 'cancelled' }, reviewStatus: { $ne: 'pending' } }) }, { $inc: { 'stats.totalRegistered': 1, 'stats.totalCheckedIn': checkedIn ? 1 : 0 } }, options);
          if (!stats.matchedCount) throw new Error('Sự kiện biến mất trong lúc import');
          statsUpdated = true;
          if (checkedIn) await CheckInLog.create([{ eventId, attendeeId: createdAttendee._id,
            result: 'success', method: 'manual', source: 'attendee_import', importedBy: req.user.id,
            manualReason: 'Nhập danh sách điểm danh từ Excel', gate: gate || undefined,
            clientTimestamp: checkInAt }], options);
        });
        existingEmailSet.add(email);
        const { qrSecret, qrCode, ...safe } = createdAttendee.toObject();
        results.push(safe);
      } catch (err) {
        if (!supportsMongoTransactions()) {
          if (createdAttendee) {
            await CheckInLog.deleteMany({ attendeeId: createdAttendee._id });
            await Attendee.deleteOne({ _id: createdAttendee._id });
            existingEmailSet.delete(email);
          }
          if (statsUpdated) await Event.findByIdAndUpdate(eventId, { $inc: { 'stats.totalRegistered': -1, 'stats.totalCheckedIn': checkedIn ? -1 : 0 } });
          if (reserved) await TicketType.findByIdAndUpdate(ticketTypeId, { $inc: { quantitySold: -1 } });
        }
        if (err.code === 11000) {
          errors.push({ row: rowNum, error: 'Email đã tồn tại trong event (race condition)', data: row });
        } else {
          errors.push({ row: rowNum, error: err.message, data: row });
        }
      }
    }

    return ok(res, {
      imported: results.length,
      failed: errors.length,
      data: results,
      errors
    });
  } catch (err) {
    next(err);
  }
}

function getCell(row, keys) {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
      return String(row[key]);
    }
  }
  return '';
}

module.exports = {
  requestRegistrationCode,
  registerAttendee,
  lookupTickets,
  resendQrEmail,
  listAttendees,
  getAttendee,
  createAttendee,
  updateAttendee,
  deleteAttendee,
  importAttendees
};
