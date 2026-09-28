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
const { getIO } = require('../config/socket');
const { withTransaction } = require('../utils/mongoTransaction');
const { OUTCOMES, decodeAttendeeIdFromToken, evaluateCheckIn } = require('./checkin.service');

const MAX_RETRY_ATTEMPTS = 5;

/**
 * Emit real-time cho dashboard Organizer.
 */
function emitCheckInUpdate(eventId, payload) {
  try {
    getIO().to(`event:${eventId}`).emit('checkin:new', payload);
  } catch (err) {
    console.error('[sync.service] Lỗi emit checkin:new:', err);
  }
}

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
  const event = attendee ? await Event.findById(attendee.eventId) : null;

  const result = evaluateCheckIn({
    token: record.token,
    attendee,
    event,
    now: record.clientTimestamp ? new Date(record.clientTimestamp).getTime() : Date.now()
  });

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
        await Event.findByIdAndUpdate(
          event._id,
          { $inc: { 'stats.totalCheckedIn': 1 } },
          session ? { session } : {}
        );
        statsIncremented = true;

        await writeLog({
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

  emitCheckInUpdate(String(event._id), {
    attendeeId: updatedAttendee._id,
    fullName: updatedAttendee.fullName,
    status: updatedAttendee.status,
    checkIn: updatedAttendee.checkIn,
    gate: record.gate,
    source: 'offline_sync'
  });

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

  for (const record of pending) {
    let outcome;

    // Nếu record đã ở trạng thái terminal từ trước (processed hoặc rejected do retry response)
    if (record.status === 'processed' || record.status === 'rejected') {
      outcome = {
        status: record.status,
        outcome: record.outcome || 'already_processed',
        terminal: true,
        message: record.resultMessage || 'Đã hoàn tất trước đó.'
      };
    } else {
      record.attemptCount = (record.attemptCount || 0) + 1;
      record.status = 'processing';
      await record.save();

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
          message: `Lỗi hệ thống: ${err.message}. ${isDeadLetter ? 'Đã đưa vào dead-letter queue.' : 'Sẽ tự động retry.'}`
        };
      }

      await record.save();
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
