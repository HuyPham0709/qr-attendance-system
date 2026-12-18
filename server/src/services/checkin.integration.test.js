// server/src/services/checkin.integration.test.js
//
// Integration tests cho tính nhất quán và audit của check-in:
// 1. Commit hoàn chỉnh: Attendee + Event.stats + CheckInLog
// 2. Rollback khi Log thất bại: không tăng stats, không đổi status attendee
// 3. Rollback khi Stats thất bại: không đổi status attendee, không tạo log success
// 4. Retry sau khi server commit nhưng response mất (cùng clientScanId)
// 5. Hai request cùng clientScanId: idempotent
// 6. Hai request check-in đồng thời cùng 1 attendee: chống race condition, stats tăng đúng 1

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { testOrganization, cleanupTestOrganizations } = require('../testHelpers/organizations');

const Attendee = require('../models/Attendee.model');
const Event = require('../models/Event.model');
const CheckInLog = require('../models/CheckInLog.model');
const { scanCheckIn } = require('../controllers/checkin.controller');
const { generateQrSecret, generateQRToken } = require('./qrEngine.service');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/qr-attendance';

test.before(async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(MONGODB_URI, { dbName: 'qr_attendance_test_checkin' });
  }
});

test.after(async () => {
  // Dọn dẹp các bản ghi test
  const testOrgId = new mongoose.Types.ObjectId('111111111111111111111111');
  const events = await Event.find({ organizationId: testOrgId });
  const eventIds = events.map((e) => e._id);
  await Attendee.deleteMany({ eventId: { $in: eventIds } });
  await CheckInLog.deleteMany({ eventId: { $in: eventIds } });
  await Event.deleteMany({ _id: { $in: eventIds } });
  await cleanupTestOrganizations();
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

async function createTestEvent(overrides = {}) {
  const orgId = new mongoose.Types.ObjectId('111111111111111111111111');
  const uniqueSuffix = Date.now() + '-' + Math.random().toString(36).slice(2);
  return await Event.create({
    organizationId: await testOrganization(orgId),
    name: 'Integration Test Event ' + uniqueSuffix,
    slug: 'int-test-' + uniqueSuffix,
    startAt: new Date(Date.now() - 3600000),
    endAt: new Date(Date.now() + 3600000),
    status: 'ongoing', reviewStatus: 'approved',
    settings: {
      allowMultipleCheckIn: false,
      requireGeoFence: false
    },
    stats: {
      totalRegistered: 10,
      totalCheckedIn: 0
    },
    ...overrides
  });
}

async function createTestAttendee(event, overrides = {}) {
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
    fullName: 'Test Attendee ' + Date.now(),
    email: `attendee_${Date.now()}_${Math.random()}@test.local`,
    qrCode: token,
    qrSecret,
    qrVersion: 1,
    status: 'registered',
    checkIn: { isCheckedIn: false },
    ...overrides
  });

  return { attendee, token };
}

test('Integration: quét vé của sự kiện khác không ghi nhận check-in', async () => {
  const ticketEvent = await createTestEvent();
  const selectedEvent = await createTestEvent();
  const { attendee, token } = await createTestAttendee(ticketEvent);
  const req = {
    body: { token, eventId: String(selectedEvent._id), gate: 'GATE-A', clientScanId: 'scan-wrong-event-' + Date.now() },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res = makeMockRes();
  let nextErr = null;

  await scanCheckIn(req, res, (err) => { nextErr = err; });

  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'WRONG_EVENT');
  assert.equal((await Attendee.findById(attendee._id)).checkIn.isCheckedIn, false);
  assert.equal((await Event.findById(ticketEvent._id)).stats.totalCheckedIn, 0);
});

test('Integration: 1. Commit hoàn chỉnh — Attendee + Stats + CheckInLog', async () => {
  const event = await createTestEvent();
  const { attendee, token } = await createTestAttendee(event);

  const req = {
    body: {
      token,
      clientScanId: 'scan-commit-' + Date.now(),
      gate: 'GATE-A',
      deviceId: 'DEV-01'
    },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res = makeMockRes();
  let nextErr = null;

  await scanCheckIn(req, res, (err) => { nextErr = err; });

  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);

  // 1. Kiểm tra Attendee
  const updatedAttendee = await Attendee.findById(attendee._id);
  assert.equal(updatedAttendee.status, 'checked_in');
  assert.equal(updatedAttendee.checkIn.isCheckedIn, true);
  assert.equal(updatedAttendee.checkIn.gate, 'GATE-A');

  // 2. Kiểm tra Stats
  const updatedEvent = await Event.findById(event._id);
  assert.equal(updatedEvent.stats.totalCheckedIn, 1);

  // 3. Kiểm tra CheckInLog
  const log = await CheckInLog.findOne({ clientScanId: req.body.clientScanId });
  assert.ok(log);
  assert.equal(log.result, 'success');
  assert.equal(String(log.attendeeId), String(attendee._id));
});

test('Integration: 2. Rollback khi Log thất bại — không đổi status attendee, không tăng stats', async () => {
  const event = await createTestEvent();
  const { attendee, token } = await createTestAttendee(event);

  // Giả lập lỗi DB khi ghi log
  const originalSave = CheckInLog.prototype.save;
  CheckInLog.prototype.save = async function (...args) {
    throw new Error('MOCK_DATABASE_LOG_FAILURE');
  };

  const req = {
    body: {
      token,
      clientScanId: 'scan-fail-log-' + Date.now(),
      gate: 'GATE-A',
      deviceId: 'DEV-01'
    },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res = makeMockRes();
  let nextErr = null;

  try {
    await scanCheckIn(req, res, (err) => { nextErr = err; });
  } finally {
    CheckInLog.prototype.save = originalSave;
  }

  assert.ok(nextErr, 'Phải ném lỗi ra next(err)');
  assert.match(nextErr.message, /MOCK_DATABASE_LOG_FAILURE/);

  // Kiểm tra rollback
  const attendeeAfter = await Attendee.findById(attendee._id);
  assert.equal(attendeeAfter.checkIn.isCheckedIn, false);
  assert.equal(attendeeAfter.status, 'registered');

  const eventAfter = await Event.findById(event._id);
  assert.equal(eventAfter.stats.totalCheckedIn, 0);
});

test('Integration: 3. Rollback khi Stats thất bại — không đổi status attendee', async () => {
  const event = await createTestEvent();
  const { attendee, token } = await createTestAttendee(event);

  // Giả lập lỗi khi update stats
  const originalFindByIdAndUpdate = Event.findOneAndUpdate;
  Event.findOneAndUpdate = async function (...args) {
    throw new Error('MOCK_EVENT_STATS_FAILURE');
  };

  const req = {
    body: {
      token,
      clientScanId: 'scan-fail-stats-' + Date.now(),
      gate: 'GATE-A',
      deviceId: 'DEV-01'
    },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res = makeMockRes();
  let nextErr = null;

  try {
    await scanCheckIn(req, res, (err) => { nextErr = err; });
  } finally {
    Event.findOneAndUpdate = originalFindByIdAndUpdate;
  }

  assert.ok(nextErr, 'Phải ném lỗi ra next(err)');
  assert.match(nextErr.message, /MOCK_EVENT_STATS_FAILURE/);

  const attendeeAfter = await Attendee.findById(attendee._id);
  assert.equal(attendeeAfter.checkIn.isCheckedIn, false);

  const eventAfter = await Event.findById(event._id);
  assert.equal(eventAfter.stats.totalCheckedIn, 0);
});

test('Integration: 4 & 5. Retry sau khi server commit (Idempotency cùng clientScanId)', async () => {
  const event = await createTestEvent();
  const { attendee, token } = await createTestAttendee(event);
  const clientScanId = 'idemp-scan-' + Date.now();

  const req1 = {
    body: { token, clientScanId, gate: 'GATE-B', deviceId: 'DEV-02' },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res1 = makeMockRes();
  await scanCheckIn(req1, res1, () => {});

  assert.equal(res1.statusCode, 200);

  const eventMid = await Event.findById(event._id);
  assert.equal(eventMid.stats.totalCheckedIn, 1);

  // Lần 2: client gửi lại cùng clientScanId do mất response
  const req2 = {
    body: { token, clientScanId, gate: 'GATE-B', deviceId: 'DEV-02' },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const res2 = makeMockRes();
  await scanCheckIn(req2, res2, () => {});

  // Kết quả idempotent
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.body.data.isRetry, true);

  // Thống kê KHÔNG được tăng lần 2
  const eventEnd = await Event.findById(event._id);
  assert.equal(eventEnd.stats.totalCheckedIn, 1);

  // Số lượng log duy nhất 1
  const logsCount = await CheckInLog.countDocuments({ clientScanId });
  assert.equal(logsCount, 1);
});

test('Integration: 6. Hai request check-in đồng thời cùng attendee (Race condition)', async () => {
  const event = await createTestEvent();
  const { attendee, token } = await createTestAttendee(event);

  const reqA = {
    body: { token, clientScanId: 'concurrent-A-' + Date.now(), gate: 'GATE-1', deviceId: 'DEV-A' },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const resA = makeMockRes();

  const reqB = {
    body: { token, clientScanId: 'concurrent-B-' + Date.now(), gate: 'GATE-2', deviceId: 'DEV-B' },
    user: { id: new mongoose.Types.ObjectId(), role: 'super_admin' }
  };
  const resB = makeMockRes();

  // Gọi đồng thời 2 request
  await Promise.all([
    scanCheckIn(reqA, resA, () => {}),
    scanCheckIn(reqB, resB, () => {})
  ]);

  const statuses = [resA.statusCode, resB.statusCode].sort();
  assert.deepEqual(statuses, [200, 409], 'Một request phải 200 và một request phải 409');

  // Stats chỉ tăng đúng 1
  const eventAfter = await Event.findById(event._id);
  assert.equal(eventAfter.stats.totalCheckedIn, 1);
});
