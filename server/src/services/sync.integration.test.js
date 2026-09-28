// server/src/services/sync.integration.test.js
//
// Integration test cho Offline Sync:
// 1. Batch sync thành công nhiều attendee
// 2. Phân loại terminal vs retryable (reject mã giả mạo/malformed là terminal, client xoá queue)
// 3. Idempotent retry: gửi lại batch cũ không tăng stats lần 2
// 4. Time drift & Gate validation
// 5. Batch quá lớn (> 1000) bị từ chối bởi validator

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Attendee = require('../models/Attendee.model');
const Event = require('../models/Event.model');
const SyncQueue = require('../models/SyncQueue.model');
const CheckInLog = require('../models/CheckInLog.model');
const { syncBatch } = require('../controllers/sync.controller');
const { syncBatchSchema } = require('../validators/checkin.validator');
const { generateQrSecret, generateQRToken } = require('./qrEngine.service');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/qr-attendance';

test.before(async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(MONGODB_URI);
  }
});

test.after(async () => {
  const testOrgId = new mongoose.Types.ObjectId('222222222222222222222222');
  const events = await Event.find({ organizationId: testOrgId });
  const eventIds = events.map((e) => e._id);
  await Attendee.deleteMany({ eventId: { $in: eventIds } });
  await SyncQueue.deleteMany({ eventId: { $in: eventIds } });
  await CheckInLog.deleteMany({ eventId: { $in: eventIds } });
  await Event.deleteMany({ _id: { $in: eventIds } });
  await mongoose.disconnect();
});

function makeMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
  return res;
}

async function createSyncTestEvent(overrides = {}) {
  const orgId = new mongoose.Types.ObjectId('222222222222222222222222');
  const uniqueSuffix = Date.now() + '-' + Math.random().toString(36).slice(2);
  const gateCodeA = 'GATE-A-' + uniqueSuffix;
  const gateCodeB = 'GATE-B-' + uniqueSuffix;
  const event = await Event.create({
    organizationId: orgId,
    name: 'Sync Test Event ' + uniqueSuffix,
    slug: 'sync-test-' + uniqueSuffix,
    startAt: new Date(Date.now() - 3600000),
    endAt: new Date(Date.now() + 3600000),
    status: 'ongoing',
    gates: [{ name: 'Cổng A', code: gateCodeA }, { name: 'Cổng B', code: gateCodeB }],
    settings: {
      allowMultipleCheckIn: false,
      requireGeoFence: false
    },
    stats: {
      totalRegistered: 20,
      totalCheckedIn: 0
    },
    ...overrides
  });
  return { event, gateCodeA, gateCodeB };
}

async function createSyncTestAttendee(event) {
  const qrSecret = generateQrSecret();
  const attendeeId = new mongoose.Types.ObjectId();
  const token = generateQRToken({
    attendeeId: String(attendeeId),
    eventId: String(event._id),
    qrSecret,
    version: 1
  });

  const attendee = await Attendee.create({
    _id: attendeeId,
    eventId: event._id,
    fullName: 'Sync Attendee ' + Date.now(),
    email: `sync_${Date.now()}_${Math.random()}@test.local`,
    qrCode: token,
    qrSecret,
    qrVersion: 1,
    status: 'registered',
    checkIn: { isCheckedIn: false }
  });

  return { attendee, token };
}

test('Offline Sync: 1. Batch sync thành công nhiều bản ghi', async () => {
  const { event, gateCodeA } = await createSyncTestEvent();
  const a1 = await createSyncTestAttendee(event);
  const a2 = await createSyncTestAttendee(event);

  const scanId1 = 'offline-scan-' + Date.now() + '-1';
  const scanId2 = 'offline-scan-' + Date.now() + '-2';

  const req = {
    body: {
      eventId: String(event._id),
      gate: gateCodeA,
      deviceId: 'DEVICE-SCANNER-01',
      records: [
        { clientScanId: scanId1, token: a1.token, clientTimestamp: new Date(Date.now() - 60000) },
        { clientScanId: scanId2, token: a2.token, clientTimestamp: new Date(Date.now() - 30000) }
      ]
    },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res = makeMockRes();

  await syncBatch(req, res, () => {});

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.processed, 2);
  assert.deepEqual(res.body.data.terminalClientScanIds.sort(), [scanId1, scanId2].sort());

  const eventAfter = await Event.findById(event._id);
  assert.equal(eventAfter.stats.totalCheckedIn, 2);
});

test('Offline Sync: 2. Phân loại terminal vs retryable cho token sai/malformed', async () => {
  const { event, gateCodeA } = await createSyncTestEvent();
  const a1 = await createSyncTestAttendee(event);

  const scanIdSuccess = 'offline-ok-' + Date.now();
  const scanIdMalformed = 'offline-malformed-' + Date.now();

  const req = {
    body: {
      eventId: String(event._id),
      gate: gateCodeA,
      deviceId: 'DEVICE-SCANNER-01',
      records: [
        { clientScanId: scanIdSuccess, token: a1.token, clientTimestamp: new Date() },
        { clientScanId: scanIdMalformed, token: 'invalid.token.content', clientTimestamp: new Date() }
      ]
    },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res = makeMockRes();

  await syncBatch(req, res, () => {});

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.processed, 1);
  assert.equal(res.body.data.rejected, 1);
  // Cả hai bản ghi đều đạt trạng thái terminal (một processed, một rejected) để client an tâm xoá khỏi IndexedDB
  assert.ok(res.body.data.terminalClientScanIds.includes(scanIdSuccess));
  assert.ok(res.body.data.terminalClientScanIds.includes(scanIdMalformed));

  // CheckInLog được ghi nhận cho cả hai (không nuốt log malformed)
  const malformedLog = await CheckInLog.findOne({ clientScanId: scanIdMalformed });
  assert.ok(malformedLog);
  assert.equal(malformedLog.result, 'invalid_qr');
});

test('Offline Sync: 3. Idempotent Retry — gửi lại batch không tăng stats lần 2', async () => {
  const { event, gateCodeA } = await createSyncTestEvent();
  const a1 = await createSyncTestAttendee(event);
  const scanId = 'offline-retry-' + Date.now();

  const req = {
    body: {
      eventId: String(event._id),
      gate: gateCodeA,
      deviceId: 'DEVICE-SCANNER-01',
      records: [{ clientScanId: scanId, token: a1.token, clientTimestamp: new Date() }]
    },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };

  // Lần 1
  const res1 = makeMockRes();
  await syncBatch(req, res1, () => {});
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.body.data.processed, 1);

  const eventMid = await Event.findById(event._id);
  assert.equal(eventMid.stats.totalCheckedIn, 1);

  // Lần 2 (Client bị mất mạng lúc nhận response nên retry)
  const res2 = makeMockRes();
  await syncBatch(req, res2, () => {});
  assert.equal(res2.statusCode, 200);
  assert.ok(res2.body.data.terminalClientScanIds.includes(scanId));

  // Stats KHÔNG tăng lên 2
  const eventEnd = await Event.findById(event._id);
  assert.equal(eventEnd.stats.totalCheckedIn, 1);
});

test('Offline Sync: 4. Validator từ chối batch vượt quá giới hạn cấu hình', () => {
  const overRecords = Array.from({ length: 1001 }).map((_, i) => ({
    clientScanId: 'id-' + i,
    token: 'some-token'
  }));

  const validation = syncBatchSchema.safeParse({
    eventId: new mongoose.Types.ObjectId().toString(),
    records: overRecords
  });

  assert.equal(validation.success, false);
  assert.match(validation.error.issues[0].message, /Tối đa 1000 bản ghi/);
});
