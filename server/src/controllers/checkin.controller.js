// server/src/controllers/checkin.controller.js
//
// Lớp orchestrator nối evaluateCheckIn() với DB thật:
//   1. Kiểm tra idempotency theo clientScanId (nếu đã xử lý, trả lại kết quả cũ, không tăng stats/log trùng)
//   2. decode token thô -> fetch attendee (+qrSecret) + event
//   3. gọi evaluateCheckIn() để LẤY QUYẾT ĐỊNH
//   4. nếu outcome !== success: ghi CheckInLog, trả lỗi tương ứng
//   5. nếu outcome === success: thực thi transaction MongoDB (Attendee + Event.stats + CheckInLog)
//      Khi deployment không có replica set (standalone), áp dụng cơ chế Compensating Rollback/Reconciliation.

const mongoose = require('mongoose');
const Attendee = require('../models/Attendee.model');
const Event = require('../models/Event.model');
const CheckInLog = require('../models/CheckInLog.model');
const { ok, fail } = require('../utils/apiResponse');
const { ensureEventAccess } = require('../middlewares/auth.middleware');
const { getIO } = require('../config/socket');
const { withTransaction } = require('../utils/mongoTransaction');
const {
  OUTCOMES,
  MESSAGES,
  decodeAttendeeIdFromToken,
  evaluateCheckIn
} = require('../services/checkin.service');

/**
 * Emit real-time cho dashboard Organizer.
 */
function emitCheckInUpdate(eventId, payload) {
  try {
    getIO().to(`event:${eventId}`).emit('checkin:new', payload);
  } catch (err) {
    console.error('[socket] Lỗi emit checkin:new:', err);
  }
}

const OUTCOME_HTTP_STATUS = {
  [OUTCOMES.SUCCESS]: 200,
  [OUTCOMES.DUPLICATE]: 409,
  [OUTCOMES.INVALID_QR]: 400,
  [OUTCOMES.EXPIRED_QR]: 400,
  [OUTCOMES.WRONG_GEO]: 403,
  [OUTCOMES.REVOKED]: 403
};

/**
 * Ghi audit CheckInLog — KHÔNG nuốt lỗi.
 * Nhận optional session để commit nguyên tử cùng transaction.
 */
async function writeLog({
  eventId,
  attendeeId,
  clientScanId,
  result,
  method = 'qr_scan',
  req,
  gate,
  deviceId,
  clientTimestamp,
  errorMessage,
  session = null
}) {
  const logDoc = new CheckInLog({
    eventId: eventId && mongoose.Types.ObjectId.isValid(eventId) ? eventId : undefined,
    attendeeId: attendeeId && mongoose.Types.ObjectId.isValid(attendeeId) ? attendeeId : undefined,
    clientScanId: clientScanId || undefined,
    result,
    method,
    scannedBy: req?.user?.id,
    gate,
    deviceId,
    clientTimestamp,
    serverReceivedAt: new Date(),
    errorMessage
  });

  const saveOpts = session ? { session } : {};
  await logDoc.save(saveOpts);
  return logDoc;
}

/**
 * Kiểm tra xem clientScanId đã được ghi nhận trước đó hay chưa (Idempotency).
 * @returns {Promise<boolean>} Trả về true nếu đã phản hồi kết quả cũ cho client.
 */
async function handleIdempotency(clientScanId, res) {
  if (!clientScanId) return false;

  const existingLog = await CheckInLog.findOne({ clientScanId });
  if (!existingLog) return false;

  if (existingLog.result === OUTCOMES.SUCCESS && existingLog.attendeeId) {
    const existingAttendee = await Attendee.findById(existingLog.attendeeId);
    if (existingAttendee) {
      ok(res, {
        attendeeId: existingAttendee._id,
        fullName: existingAttendee.fullName,
        status: existingAttendee.status,
        checkIn: existingAttendee.checkIn,
        isRetry: true
      });
      return true;
    }
  }

  // Nếu kết quả cũ là lỗi nghiệp vụ (duplicate, invalid_qr, revoked...)
  const httpStatus = OUTCOME_HTTP_STATUS[existingLog.result] || 400;
  fail(
    res,
    httpStatus,
    existingLog.errorMessage || MESSAGES[existingLog.result] || 'Yêu cầu quét đã được xử lý trước đó',
    (existingLog.result || 'REQUEST_ALREADY_PROCESSED').toUpperCase(),
    { isRetry: true }
  );
  return true;
}

/**
 * POST /api/checkin/scan
 * Body: { clientScanId?, token, gate?, deviceId?, geo?, clientTimestamp? }
 * Role: scanner_staff, organizer, super_admin
 */
async function scanCheckIn(req, res, next) {
  try {
    const { clientScanId, token, gate, deviceId, geo, clientTimestamp } = req.body;

    // 1. Kiểm tra Idempotency
    if (await handleIdempotency(clientScanId, res)) {
      return;
    }

    const routing = decodeAttendeeIdFromToken(token);
    if (!routing || !mongoose.Types.ObjectId.isValid(routing.attendeeId)) {
      await writeLog({
        eventId: null,
        attendeeId: null,
        clientScanId,
        result: OUTCOMES.INVALID_QR,
        method: 'qr_scan',
        req,
        gate,
        deviceId,
        clientTimestamp,
        errorMessage: MESSAGES[OUTCOMES.INVALID_QR]
      });
      return fail(res, 400, MESSAGES[OUTCOMES.INVALID_QR], 'INVALID_QR');
    }

    const attendee = await Attendee.findById(routing.attendeeId).select('+qrSecret');
    const event = attendee ? await Event.findById(attendee.eventId) : null;

    if (attendee && !(await ensureEventAccess(req.user, attendee.eventId))) {
      return fail(
        res,
        403,
        'Bạn không được gán vào sự kiện này, không thể check-in.',
        'EVENT_NOT_ASSIGNED'
      );
    }

    const result = evaluateCheckIn({ token, attendee, event, geo, now: Date.now() });

    if (result.outcome !== OUTCOMES.SUCCESS) {
      await writeLog({
        eventId: result.eventId,
        attendeeId: result.attendeeId,
        clientScanId,
        result: result.outcome,
        method: 'qr_scan',
        req,
        gate,
        deviceId,
        clientTimestamp,
        errorMessage: result.message
      });
      return fail(res, OUTCOME_HTTP_STATUS[result.outcome], result.message, result.outcome.toUpperCase());
    }

    // --- Bước commit transaction nguyên tử ---
    const allowMultipleCheckIn = Boolean(event?.settings?.allowMultipleCheckIn);
    const updateFilter = { _id: attendee._id };
    if (!allowMultipleCheckIn) {
      updateFilter['checkIn.isCheckedIn'] = { $ne: true };
    }

    let updatedAttendee = null;
    let duplicateOccurred = false;

    await withTransaction(async (session) => {
      const opts = session ? { session, returnDocument: 'after' } : { returnDocument: 'after' };

      const updated = await Attendee.findOneAndUpdate(
        updateFilter,
        {
          $set: {
            ...result.patch,
            'checkIn.checkInBy': req.user?.id,
            'checkIn.gate': gate,
            'checkIn.deviceInfo': deviceId
          },
          $inc: { version: 1 }
        },
        opts
      );

      if (!updated) {
        duplicateOccurred = true;
        return;
      }

      let statsIncremented = false;
      try {
        await Event.findByIdAndUpdate(
          event._id,
          { $inc: { 'stats.totalCheckedIn': 1 } },
          session ? { session } : {}
        );
        statsIncremented = true;

        await writeLog({
          eventId: result.eventId,
          attendeeId: result.attendeeId,
          clientScanId,
          result: OUTCOMES.SUCCESS,
          method: 'qr_scan',
          req,
          gate,
          deviceId,
          clientTimestamp,
          session
        });
      } catch (err) {
        // Compensating rollback nếu không có transaction session
        if (!session) {
          if (statsIncremented) {
            await Event.findByIdAndUpdate(event._id, { $inc: { 'stats.totalCheckedIn': -1 } }).catch(() => {});
          }
          await Attendee.findByIdAndUpdate(attendee._id, {
            $set: {
              status: attendee.status,
              checkIn: attendee.checkIn
            },
            $inc: { version: 1 }
          }).catch(() => {});
        }
        throw err;
      }

      updatedAttendee = updated;
    });

    if (duplicateOccurred || !updatedAttendee) {
      // Thua race condition hoặc đã check-in trước đó
      await writeLog({
        eventId: result.eventId,
        attendeeId: result.attendeeId,
        clientScanId,
        result: OUTCOMES.DUPLICATE,
        method: 'qr_scan',
        req,
        gate,
        deviceId,
        clientTimestamp,
        errorMessage: MESSAGES[OUTCOMES.DUPLICATE]
      });
      return fail(res, 409, MESSAGES[OUTCOMES.DUPLICATE], 'DUPLICATE_CHECKIN');
    }

    // Emit real-time cho dashboard Organizer
    emitCheckInUpdate(result.eventId, {
      attendeeId: updatedAttendee._id,
      fullName: updatedAttendee.fullName,
      status: updatedAttendee.status,
      checkIn: updatedAttendee.checkIn,
      gate
    });

    return ok(res, {
      attendeeId: updatedAttendee._id,
      fullName: updatedAttendee.fullName,
      status: updatedAttendee.status,
      checkIn: updatedAttendee.checkIn
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/checkin/manual
 * Body: { clientScanId?, attendeeId, gate?, reason, deviceId?, clientTimestamp? }
 * Role: scanner_staff, organizer, super_admin
 */
async function manualCheckIn(req, res, next) {
  try {
    const { clientScanId, attendeeId, gate, reason, deviceId, clientTimestamp } = req.body;

    // 1. Kiểm tra Idempotency
    if (await handleIdempotency(clientScanId, res)) {
      return;
    }

    const attendee = await Attendee.findById(attendeeId);
    if (!attendee) {
      return fail(res, 404, 'Không tìm thấy attendee', 'ATTENDEE_NOT_FOUND');
    }

    const event = await Event.findById(attendee.eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy event của attendee này', 'EVENT_NOT_FOUND');
    }

    if (!(await ensureEventAccess(req.user, event._id))) {
      return fail(
        res,
        403,
        'Bạn không được gán vào sự kiện này, không thể check-in.',
        'EVENT_NOT_ASSIGNED'
      );
    }

    if (attendee.status === 'cancelled' || event.status === 'cancelled') {
      await writeLog({
        eventId: event._id,
        attendeeId: attendee._id,
        clientScanId,
        result: OUTCOMES.REVOKED,
        method: 'manual',
        req,
        gate,
        deviceId,
        clientTimestamp,
        errorMessage: event.status === 'cancelled' ? 'Sự kiện đã bị hủy.' : 'Vé này đã bị huỷ.'
      });
      return fail(res, 403, event.status === 'cancelled' ? 'Sự kiện đã bị hủy.' : 'Vé này đã bị huỷ.', 'REVOKED');
    }

    const allowMultipleCheckIn = Boolean(event.settings?.allowMultipleCheckIn);
    const updateFilter = { _id: attendee._id };
    if (!allowMultipleCheckIn) {
      updateFilter['checkIn.isCheckedIn'] = { $ne: true };
    }

    let updatedAttendee = null;
    let duplicateOccurred = false;

    await withTransaction(async (session) => {
      const opts = session ? { session, returnDocument: 'after' } : { returnDocument: 'after' };

      const updated = await Attendee.findOneAndUpdate(
        updateFilter,
        {
          $set: {
            status: 'checked_in',
            'checkIn.isCheckedIn': true,
            'checkIn.checkInAt': new Date(),
            'checkIn.checkInBy': req.user?.id,
            'checkIn.gate': gate,
            'checkIn.method': 'manual',
            'checkIn.manualReason': reason,
            'checkIn.deviceInfo': deviceId
          },
          $inc: { version: 1 }
        },
        opts
      );

      if (!updated) {
        duplicateOccurred = true;
        return;
      }

      let statsIncremented = false;
      try {
        await Event.findByIdAndUpdate(
          event._id,
          { $inc: { 'stats.totalCheckedIn': 1 } },
          session ? { session } : {}
        );
        statsIncremented = true;

        await writeLog({
          eventId: event._id,
          attendeeId: attendee._id,
          clientScanId,
          result: OUTCOMES.SUCCESS,
          method: 'manual',
          req,
          gate,
          deviceId,
          clientTimestamp,
          session
        });
      } catch (err) {
        if (!session) {
          if (statsIncremented) {
            await Event.findByIdAndUpdate(event._id, { $inc: { 'stats.totalCheckedIn': -1 } }).catch(() => {});
          }
          await Attendee.findByIdAndUpdate(attendee._id, {
            $set: {
              status: attendee.status,
              checkIn: attendee.checkIn
            },
            $inc: { version: 1 }
          }).catch(() => {});
        }
        throw err;
      }

      updatedAttendee = updated;
    });

    if (duplicateOccurred || !updatedAttendee) {
      await writeLog({
        eventId: event._id,
        attendeeId: attendee._id,
        clientScanId,
        result: OUTCOMES.DUPLICATE,
        method: 'manual',
        req,
        gate,
        deviceId,
        clientTimestamp,
        errorMessage: MESSAGES[OUTCOMES.DUPLICATE]
      });
      return fail(res, 409, MESSAGES[OUTCOMES.DUPLICATE], 'DUPLICATE_CHECKIN');
    }

    emitCheckInUpdate(String(event._id), {
      attendeeId: updatedAttendee._id,
      fullName: updatedAttendee.fullName,
      status: updatedAttendee.status,
      checkIn: updatedAttendee.checkIn,
      gate
    });

    return ok(res, {
      attendeeId: updatedAttendee._id,
      fullName: updatedAttendee.fullName,
      status: updatedAttendee.status,
      checkIn: updatedAttendee.checkIn
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { scanCheckIn, manualCheckIn, writeLog };
