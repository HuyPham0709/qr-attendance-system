// server/src/controllers/sync.controller.js
//
// Endpoint xử lý đồng bộ batch check-in offline từ Scanner client:
// - Ghi nhận SyncQueue với ownerUserId, deviceId, serverReceivedAt.
// - Kiểm tra tính hợp lệ của clientTimestamp (không quá tương lai, không quá hạn).
// - Trả về danh sách rõ ràng: terminalClientScanIds (để client xoá local) và retryableClientScanIds.

const mongoose = require('mongoose');
const SyncQueue = require('../models/SyncQueue.model');
const Event = require('../models/Event.model');
const { ok, fail } = require('../utils/apiResponse');
const { ensureEventAccess } = require('../middlewares/auth.middleware');
const { processPendingRecords } = require('../services/sync.service');

// Cửa sổ thời gian hợp lệ cho clientTimestamp: tối đa tương lai 5 phút, tối đa quá khứ 7 ngày
const MAX_FUTURE_DRIFT_MS = 5 * 60 * 1000;
const MAX_PAST_DRIFT_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * POST /api/checkin/sync
 * Body: { eventId, gate?, deviceId?, records: [{ clientScanId?, token, clientTimestamp? }] }
 * Role: scanner_staff, organizer, super_admin
 */
async function syncBatch(req, res, next) {
  try {
    const { eventId, gate, deviceId, records } = req.body;

    if (!(await ensureEventAccess(req.user, eventId))) {
      return fail(
        res,
        403,
        'Bạn không được gán vào sự kiện này, không thể đồng bộ.',
        'EVENT_NOT_ASSIGNED'
      );
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return fail(res, 404, 'Không tìm thấy sự kiện.', 'EVENT_NOT_FOUND');
    }

    // Kiểm tra gateCode nếu event có cấu hình danh sách gates
    if (Array.isArray(event.gates) && event.gates.length > 0) {
      const validGates = event.gates.map((g) => g.code);
      if (!validGates.includes(gate)) {
        return fail(res, 400, `Cổng '${gate}' không thuộc danh sách cổng hợp lệ của sự kiện.`, 'INVALID_GATE');
      }
    }

    const now = Date.now();
    const serverReceivedAt = new Date(now);
    if (records.some(record => record.clientTimestamp && (
      !Number.isFinite(new Date(record.clientTimestamp).getTime()) ||
      +new Date(record.clientTimestamp) > now + MAX_FUTURE_DRIFT_MS ||
      +new Date(record.clientTimestamp) < now - MAX_PAST_DRIFT_MS
    ))) {
      return fail(res, 400, 'Thời điểm quét phải nằm trong 7 ngày qua và không vượt quá 5 phút tương lai.', 'INVALID_SCAN_TIME');
    }

    // Lọc và chuẩn hoá records
    const normalizedRecords = records.map((record) => {
      const clientTs = record.clientTimestamp ? new Date(record.clientTimestamp) : serverReceivedAt;

      return {
        ...record,
        clientTimestamp: clientTs
      };
    });

    const withClientId = normalizedRecords.filter((record) => record.clientScanId);
    const legacyRecords = normalizedRecords.filter((record) => !record.clientScanId);

    if (withClientId.length > 0) {
      await SyncQueue.bulkWrite(
        withClientId.map((record) => ({
          updateOne: {
            filter: { clientScanId: record.clientScanId },
            update: {
              $setOnInsert: {
                clientScanId: record.clientScanId,
                eventId,
                ownerUserId: req.user?.id,
                token: record.token,
                geo: record.geo,
                gate,
                deviceId,
                clientTimestamp: record.clientTimestamp,
                serverReceivedAt,
                status: 'pending'
              }
            },
            upsert: true
          }
        })),
        { ordered: false }
      );
    }

    const legacyDocs =
      legacyRecords.length > 0
        ? await SyncQueue.insertMany(
            legacyRecords.map((record) => ({
              eventId,
              ownerUserId: req.user?.id,
              token: record.token,
              geo: record.geo,
              gate,
              deviceId,
              clientTimestamp: record.clientTimestamp,
              serverReceivedAt,
              status: 'pending'
            }))
          )
        : [];

    const idempotentDocs =
      withClientId.length > 0
        ? await SyncQueue.find({
            clientScanId: { $in: withClientId.map((record) => record.clientScanId) }
          }).select('_id eventId ownerUserId clientScanId token')
        : [];

    // A scan ID is globally unique. A reused ID must not let another user
    // observe or process a record belonging to a different event/device.
    const requestedById = new Map(withClientId.map(record => [record.clientScanId, record]));
    if (idempotentDocs.some(doc =>
      String(doc.eventId) !== String(eventId) ||
      String(doc.ownerUserId) !== String(req.user?.id) ||
      doc.token !== requestedById.get(doc.clientScanId)?.token
    )) {
      return fail(res, 409, 'clientScanId đã thuộc một lượt quét khác', 'CLIENT_SCAN_ID_CONFLICT');
    }

    const recordIds = [...idempotentDocs, ...legacyDocs].map((doc) => doc._id);

    // Xử lý các bản ghi của request này
    const summary = await processPendingRecords(eventId, {
      scannedBy: req.user?.id,
      recordIds
    });

    // Phân loại clientScanId để client xoá hoặc retry
    const terminalClientScanIds = summary.results
      .filter((r) => r.terminal && r.clientScanId)
      .map((r) => r.clientScanId);

    const retryableClientScanIds = summary.results
      .filter((r) => !r.terminal && r.clientScanId)
      .map((r) => r.clientScanId);

    return ok(res, {
      queued: records.length,
      terminalClientScanIds,
      retryableClientScanIds,
      ...summary
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { syncBatch };
