// server/src/services/sync.service.js
//
// Xử lý hàng đợi SyncQueue cho offline-first check-in.
// Đảm bảo:
// - Transaction MongoDB đồng bộ Attendee, Event.stats, CheckInLog.
// - Không nuốt lỗi audit log.
// - Phân loại rõ ràng trạng thái: processed, rejected (terminal) vs retryable, dead_letter (lỗi hạ tầng).
// - Idempotency theo clientScanId.

const mongoose = require('mongoose');
const SyncQueue = require('../models/SyncQueue.model');
const Attendee = require('../models/Attendee.model');
const Event = require('../models/Event.model');
const CheckInLog = require('../models/CheckInLog.model');
const { emitCheckInActivity } = require('./checkinActivity.service');
const { withTransaction } = require('../utils/mongoTransaction');
const { organizationIsActive, checkInEventFilter } = require('./eventPolicy.service');
const { OUTCOMES, decodeAttendeeIdFromToken, evaluateCheckIn } = require('./checkin.service');

const MAX_RETRY_ATTEMPTS = 5;
const { randomUUID } = require('crypto');

/**
 * Ghi CheckInLog — KHÔNG nuốt lỗi.
 */
async function writeLog({
  eventId,
  attendeeId,
  clientScanId,
  result,
  method = 'offline_sync',
  gate,
  deviceId,
  clientTimestamp,
  scannedBy,
  errorMessage,
  session = null
}) {
  const logDoc = new CheckInLog({
    eventId: eventId && mongoose.Types.ObjectId.isValid(eventId) ? eventId : undefined,
    attendeeId: attendeeId && mongoose.Types.ObjectId.isValid(attendeeId) ? attendeeId : undefined,
    clientScanId: clientScanId || undefined,
    result,
    method,
    scannedBy,
    gate,
    deviceId,
    clientTimestamp,
    serverReceivedAt: new Date(),
    errorMessage
  });

  const saveOpts = session ? { session } : {};
  await logDoc.save(saveOpts);
  if (!session && result !== OUTCOMES.SUCCESS) void emitCheckInActivity(logDoc);
  return logDoc;
}

/**
 * Xử lý ĐÚNG 1 bản ghi SyncQueue — cùng logic quyết định + cùng bước ghi
 * transaction với luồng online.
 *
 * @returns {Promise<{status: 'processed'|'rejected', outcome: string, terminal: boolean, message: string}>}
 */
async function processOneRecord(record, { scannedBy } = {}) {
  // 1. Kiểm tra idempotency nếu có clientScanId
  if (record.clientScanId) {
    const existingLog = await CheckInLog.findOne({ clientScanId: record.clientScanId });
    if (existingLog) {
      if (String(existingLog.eventId || '') !== String(record.eventId || '')) {
        return { status: 'rejected', outcome: OUTCOMES.INVALID_QR, terminal: true, message: 'Mã lượt quét thuộc sự kiện khác.' };
      }
      if (existingLog.result === OUTCOMES.SUCCESS) {
        return {
          status: 'processed',
          outcome: OUTCOMES.SUCCESS,
          terminal: true,
          message: 'Đã check-in thành công ở lần thử trước (idempotent).'
        };
      }
      return {
        status: 'rejected',
        outcome: existingLog.result,
        terminal: true,
        message: existingLog.errorMessage || 'Đã bị từ chối ở lần thử trước.'
      };
    }
  }

  const routing = decodeAttendeeIdFromToken(record.token);
  if (!routing || !mongoose.Types.ObjectId.isValid(routing.attendeeId)) {
    await writeLog({
      eventId: record.eventId,
      attendeeId: null,
      clientScanId: record.clientScanId,
      result: OUTCOMES.INVALID_QR,
      gate: record.gate,
      deviceId: record.deviceId,
      clientTimestamp: record.clientTimestamp,
      scannedBy,
      errorMessage: 'Token không decode được (malformed).'
    });
    return {
      status: 'rejected',
      outcome: OUTCOMES.INVALID_QR,
      terminal: true,
      message: 'Token không decode được (malformed).'
    };
  }

  const attendee = await Attendee.findById(routing.attendeeId).select('+qrSecret');
  // Authorize the queued event before touching the event encoded in the QR.
  // A foreign attendee must never be mutated or referenced in this event's log.
  if (attendee && String(attendee.eventId) !== String(record.eventId)) {
    await writeLog({ eventId: record.eventId, clientScanId: record.clientScanId,
      result: OUTCOMES.INVALID_QR, scannedBy, gate: record.gate,
      errorMessage: 'Vé thuộc sự kiện khác.' });
    return { status: 'rejected', outcome: OUTCOMES.INVALID_QR, terminal: true, message: 'Vé thuộc sự kiện khác.' };
  }
  const event = attendee ? await Event.findById(attendee.eventId) : null;

  const result = evaluateCheckIn({
    token: record.token,
    attendee,
    event,
    geo: record.geo,
    now: Date.now()
  });
  if (result.outcome === OUTCOMES.SUCCESS && !await organizationIsActive(event.organizationId)) {
    result.outcome = OUTCOMES.EVENT_NOT_OPEN;
    result.message = 'Tổ chức đã bị khóa hoặc chưa được kích hoạt.';
  }

  if (result.outcome !== OUTCOMES.SUCCESS) {
    await writeLog({
      eventId: result.eventId || record.eventId,
      attendeeId: result.attendeeId,
      clientScanId: record.clientScanId,
      result: result.outcome,
      gate: record.gate,
      deviceId: record.deviceId,
      clientTimestamp: record.clientTimestamp,
      scannedBy,
      errorMessage: result.message
    });
    return {
      status: 'rejected',
      outcome: result.outcome,
      terminal: true,
      message: result.message
    };
  }

  // Bước ghi transaction nguyên tử
  const allowMultipleCheckIn = Boolean(event?.settings?.allowMultipleCheckIn);
  const updateFilter = { _id: attendee._id, status: { $ne: 'cancelled' }, qrVersion: attendee.qrVersion, version: attendee.version };
  if (!allowMultipleCheckIn) {
    updateFilter['checkIn.isCheckedIn'] = { $ne: true };
  }

  let updatedAttendee = null;
  let duplicateOccurred = false;
  let committedLog = null;

  try {
  await withTransaction(async (session) => {
      if (!await organizationIsActive(event.organizationId, session)) throw Object.assign(new Error('Tổ chức đã bị khóa trong lúc điểm danh.'), { status: 409, code: 'EVENT_NOT_OPEN' });
    const opts = session ? { session, returnDocument: 'after' } : { returnDocument: 'after' };

    const updated = await Attendee.findOneAndUpdate(
      updateFilter,
      {
        $set: {
          ...result.patch,
          'checkIn.checkInBy': scannedBy,
          'checkIn.gate': record.gate,
          'checkIn.deviceInfo': record.deviceId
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
        const currentEvent = await Event.findOneAndUpdate(
          { _id: event._id, ...checkInEventFilter(event) },
          { $inc: { 'stats.totalCheckedIn': attendee.checkIn?.isCheckedIn ? 0 : 1 } },
          session ? { session } : {}
        );
        if (!currentEvent) throw Object.assign(new Error('Sự kiện không còn mở điểm danh.'), { status: 409, code: 'EVENT_NOT_OPEN' });
        statsIncremented = !attendee.checkIn?.isCheckedIn;

        committedLog = await writeLog({
          eventId: result.eventId,
          attendeeId: result.attendeeId,
          clientScanId: record.clientScanId,
          result: OUTCOMES.SUCCESS,
          method: 'offline_sync',
          gate: record.gate,
          deviceId: record.deviceId,
          clientTimestamp: record.clientTimestamp,
          scannedBy,
          session
        });
      } catch (err) {
        if (!session) {
          if (statsIncremented) {
            await Event.findByIdAndUpdate(event._id, { $inc: { 'stats.totalCheckedIn': -1 } }).catch(() => {});
          }
          await Attendee.findOneAndUpdate({ _id: attendee._id, version: updated.version, status: 'checked_in' }, {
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
  } catch (error) {
    if (error.code !== 'EVENT_NOT_OPEN') throw error;
    await writeLog({ eventId: record.eventId, attendeeId: attendee._id,
      clientScanId: record.clientScanId, result: OUTCOMES.EVENT_NOT_OPEN, scannedBy,
      errorMessage: error.message });
    return { status: 'rejected', outcome: OUTCOMES.EVENT_NOT_OPEN, terminal: true, message: error.message };
  }

  if (duplicateOccurred || !updatedAttendee) {
    await writeLog({
      eventId: result.eventId || record.eventId,
      attendeeId: result.attendeeId,
      clientScanId: record.clientScanId,
      result: OUTCOMES.DUPLICATE,
      gate: record.gate,
      deviceId: record.deviceId,
      clientTimestamp: record.clientTimestamp,
      scannedBy,
      errorMessage: 'Đã được check-in ở nơi khác trước khi đồng bộ kịp.'
    });
    return {
      status: 'rejected',
      outcome: OUTCOMES.DUPLICATE,
      terminal: true,
      message: 'Đã được check-in ở nơi khác trước khi đồng bộ kịp.'
    };
  }

  void emitCheckInActivity(committedLog, updatedAttendee, attendee.checkIn?.isCheckedIn ? 0 : 1);

  return {
    status: 'processed',
    outcome: OUTCOMES.SUCCESS,
    terminal: true,
    message: 'OK'
  };
}

/**
 * Duyệt tuần tự toàn bộ bản ghi 'pending' hoặc 'retryable' của 1 event.
 * Phân biệt rõ terminal (processed / rejected) và non-terminal (retryable / dead_letter).
 *
 * @param {string} eventId
 * @param {{ scannedBy?: string, recordIds?: Array }} [opts]
 * @returns {Promise<{ total:number, processed:number, rejected:number, retryable:number, failed:number, results:Array }>}
 */
async function processPendingRecords(eventId, { scannedBy, recordIds } = {}) {
  const query = { eventId };

  if (Array.isArray(recordIds) && recordIds.length > 0) {
    query._id = { $in: recordIds };
  } else {
    query.status = { $in: ['pending', 'retryable'] };
  }

  const pending = await SyncQueue.find(query).sort({
    clientTimestamp: 1,
    createdAt: 1
  });

  const summary = {
    total: pending.length,
    processed: 0,
    rejected: 0,
    retryable: 0,
    failed: 0,
    results: []
  };

  for (let record of pending) {
    let outcome;

    // Nếu record đã ở trạng thái terminal từ trước (processed hoặc rejected do retry response)
    if (['processed', 'rejected', 'dead_letter'].includes(record.status)) {
      outcome = {
        status: record.status,
        outcome: record.outcome || 'already_processed',
        terminal: record.status !== 'dead_letter',
        message: record.resultMessage || 'Đã hoàn tất trước đó.'
      };
    } else {
      const leaseId = randomUUID();
      const claimed = await SyncQueue.findOneAndUpdate({
        _id: record._id,
        $or: [
          { status: 'pending' },
          { status: 'retryable', nextRetryAt: { $lte: new Date() } },
          { status: 'retryable', nextRetryAt: null },
          { status: 'processing', leaseUntil: { $lte: new Date() } }
        ]
      }, { $set: { status: 'processing', leaseId, leaseUntil: new Date(Date.now() + 120000) },
        $inc: { attemptCount: 1 } }, { returnDocument: 'after' });
      if (!claimed) {
        summary.retryable += 1;
        summary.results.push({ syncQueueId: record._id, clientScanId: record.clientScanId || '',
          status: 'retryable', outcome: 'processing_or_backoff', terminal: false, retryable: true,
          message: 'Lượt quét đang được xử lý hoặc đang chờ thử lại.' });
        continue;
      }
      record = claimed;

      try {
        outcome = await processOneRecord(record, { scannedBy });
        record.status = outcome.status; // 'processed' hoặc 'rejected'
        record.outcome = outcome.outcome;
        record.resultMessage = outcome.message;
        record.processResult = `${outcome.outcome}: ${outcome.message}`;
        record.processedAt = new Date();
      } catch (err) {
        // Lỗi hạ tầng (DB error, mạng, v.v.) -> retryable hoặc dead_letter
        console.error(`[sync.service] Lỗi hạ tầng khi xử lý record ${record._id}:`, err);
        const isDeadLetter = record.attemptCount >= MAX_RETRY_ATTEMPTS;
        record.status = isDeadLetter ? 'dead_letter' : 'retryable';
        record.outcome = 'infrastructure_error';
        record.lastErrorCode = err.code || err.name || 'INTERNAL_ERROR';
        record.resultMessage = err.message;
        record.processResult = `infrastructure_error: ${err.message}`;
        if (!isDeadLetter) {
          const backoffMs = Math.min(60000, 1000 * Math.pow(2, record.attemptCount)) + Math.floor(Math.random() * 500);
          record.nextRetryAt = new Date(Date.now() + backoffMs);
        }

        outcome = {
          status: record.status,
          outcome: 'infrastructure_error',
          terminal: false,
          retryable: !isDeadLetter,
          message: isDeadLetter ? 'Không thể xử lý sau nhiều lần thử. Cần nhà tổ chức kiểm tra hàng đợi.' : 'Lỗi hệ thống. Lượt quét được giữ lại để thử lại.'
        };
      }

      const changes = record.toObject();
      delete changes._id;
      delete changes.__v;
      delete changes.leaseId;
      delete changes.leaseUntil;
      await SyncQueue.updateOne({ _id: record._id, leaseId },
        { $set: changes, $unset: { leaseId: 1, leaseUntil: 1 } });
    }

    if (outcome.status === 'processed') {
      summary.processed += 1;
    } else if (outcome.status === 'rejected') {
      summary.rejected += 1;
      summary.failed += 1;
    } else if (outcome.status === 'retryable') {
      summary.retryable += 1;
    } else if (outcome.status === 'dead_letter') {
      summary.failed += 1;
    }

    summary.results.push({
      syncQueueId: record._id,
      clientScanId: record.clientScanId || '',
      status: outcome.status,
      outcome: outcome.outcome,
      terminal: outcome.terminal,
      retryable: outcome.retryable || false,
      message: outcome.message
    });
  }

  return summary;
}

module.exports = { processOneRecord, processPendingRecords, writeLog };
