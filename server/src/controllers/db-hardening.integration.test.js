const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { testOrganization, cleanupTestOrganizations } = require('../testHelpers/organizations');
const XLSX = require('xlsx');
const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');
const Attendee = require('../models/Attendee.model');
const Announcement = require('../models/Announcement.model');
const CheckInLog = require('../models/CheckInLog.model');
const { importAuditLogs } = require('./auditImport.controller');
const { exportAuditReport } = require('./report.controller');
const { listAnnouncements, getAnnouncementById } = require('./announcement.controller');
const { updateTicketTypeById } = require('./ticketType.controller');
const { scanCheckIn, manualCheckIn } = require('./checkin.controller');
const { deleteAttendee } = require('./attendee.controller');
const { updateEventById } = require('./event.controller');

const events = [];
const user = { id: new mongoose.Types.ObjectId(), role: 'super_admin' };
const next = error => { throw error; };
function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }, set() { return this; }, send(body) { this.body = body; return this; } };
}
function workbook(rows) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Logs');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}
async function fixture(status = 'ongoing') {
  const event = await Event.create({ organizationId: await testOrganization(), name: 'DB hardening ' + new mongoose.Types.ObjectId(),
    startAt: new Date(Date.now() - 3600000), endAt: new Date(Date.now() + 3600000), status, reviewStatus: status === 'draft' ? 'draft' : 'approved',
    settings: { allowMultipleCheckIn: true, requireGeoFence: false } });
  events.push(event._id);
  const ticket = await TicketType.create({ eventId: event._id, name: 'Free', quantityLimit: 20 });
  const attendee = await Attendee.create({ eventId: event._id, ticketTypeId: ticket._id,
    fullName: 'Guest [literal]', email: `db-${event._id}@example.test` });
  return { event, attendee, ticket };
}
test.before(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_db_hardening' });
  await CheckInLog.init();
});
test.after(async () => {
  for (const model of [CheckInLog, Announcement, Attendee, TicketType]) await model.deleteMany({ eventId: { $in: events } });
  await Event.deleteMany({ _id: { $in: events } });
  await cleanupTestOrganizations();
  await mongoose.disconnect();
});

test('audit import keeps provenance, retry skips duplicates, export filters the selected event', async () => {
  const { event, attendee } = await fixture();
  const foreign = await fixture();
  const file = { buffer: workbook([{ 'Event ID': String(event._id), 'Attendee ID': String(attendee._id), Result: 'success', Timestamp: new Date().toISOString() }]) };
  const first = response();
  await importAuditLogs({ file, user }, first, next);
  assert.equal(first.body.data.imported, 1);
  const retry = response();
  await importAuditLogs({ file, user }, retry, next);
  assert.equal(retry.body.data.imported, 0);
  assert.equal(retry.body.data.skipped, 1);
  const saved = await CheckInLog.findOne({ eventId: event._id });
  assert.equal(saved.source, 'audit_import');
  assert.equal(String(saved.importedBy), String(user.id));
  assert.equal(saved.scannedBy, undefined);
  assert.equal((await Attendee.findById(attendee._id)).status, 'registered');
  await CheckInLog.create({ eventId: foreign.event._id, attendeeId: foreign.attendee._id, result: 'success' });
  const exported = response();
  await exportAuditReport({ user, query: { eventId: String(event._id), format: 'xlsx', search: '[literal]' } }, exported, next);
  const book = XLSX.read(exported.body, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]['Event ID'], String(event._id));
  assert.equal(rows[0].Source, 'audit_import');
});

test('public announcements cannot expose draft events', async () => {
  const { event } = await fixture('draft');
  const announcement = await Announcement.create({ eventId: event._id, title: 'Private draft', body: 'Not published', createdBy: user.id });
  const list = response();
  await listAnnouncements({ query: {} }, list, next);
  assert.equal(list.body.data.data.some(item => String(item._id) === String(announcement._id)), false);
  const detail = response();
  await getAnnouncementById({ params: { id: String(announcement._id) } }, detail, next);
  assert.equal(detail.statusCode, 404);
});

test('changing ticket capacity cannot go below a concurrent ticket reservation', async () => {
  const { event, ticket } = await fixture('draft');
  const original = TicketType.findOneAndUpdate;
  TicketType.findOneAndUpdate = async function (...args) {
    await TicketType.updateOne({ _id: ticket._id }, { $set: { quantitySold: 2 } });
    return original.apply(this, args);
  };
  try {
    const result = response();
    await updateTicketTypeById({ user: { ...user, role: 'organizer', organizationId: event.organizationId }, params: { id: String(ticket._id) }, body: { quantityLimit: 1 } }, result, next);
    assert.equal(result.statusCode, 409);
    assert.equal((await TicketType.findById(ticket._id)).quantityLimit, 20);
  } finally { TicketType.findOneAndUpdate = original; }
});

test('repeat QR/manual visits count one person and cancelling retains attendance history', async () => {
  const { event, attendee } = await fixture();
  for (let index = 0; index < 2; index++) {
    const result = response();
    await scanCheckIn({ user, body: { token: attendee.qrCode, eventId: String(event._id), clientScanId: `db-${attendee._id}-${index}` } }, result, next);
    assert.equal(result.statusCode, 200);
  }
  await manualCheckIn({ user, body: { attendeeId: String(attendee._id), reason: 'Returning guest' } }, response(), next);
  assert.equal((await Event.findById(event._id)).stats.totalCheckedIn, 1);
  assert.equal(await CheckInLog.countDocuments({ attendeeId: attendee._id, result: 'success' }), 3);
  await deleteAttendee({ user, params: { id: String(attendee._id) } }, response(), next);
  const cancelled = await Attendee.findById(attendee._id);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.checkIn.isCheckedIn, true);
  assert.ok(cancelled.cancelledAt);
  assert.equal(String(cancelled.cancelledBy), String(user.id));
  const blocked = response();
  await scanCheckIn({ user, body: { token: attendee.qrCode } }, blocked, next);
  assert.equal(blocked.statusCode, 403);
});

test('concurrent event cancellation cannot be undone by an edit or commit a check-in', async () => {
  const { event, attendee } = await fixture();
  const original = Event.findOneAndUpdate;
  let cancelled = false;
  Event.findOneAndUpdate = async function (...args) {
    if (!cancelled) {
      cancelled = true;
      await Event.updateOne({ _id: event._id }, { $set: { status: 'cancelled' } });
    }
    return original.apply(this, args);
  };
  try {
    let error;
    await scanCheckIn({ user, body: { token: attendee.qrCode } }, response(), value => { error = value; });
    assert.equal(error.code, 'EVENT_NOT_OPEN');
    assert.equal((await Attendee.findById(attendee._id)).status, 'registered');
    assert.equal((await Event.findById(event._id)).stats.totalCheckedIn, 0);
    assert.equal(await CheckInLog.countDocuments({ attendeeId: attendee._id, result: 'success' }), 0);
    const edit = response();
    await updateEventById({ user, params: { id: String(event._id) }, body: { name: 'Edited name' } }, edit, next);
    assert.equal(edit.statusCode, 409);
    assert.equal((await Event.findById(event._id)).status, 'cancelled');
  } finally { Event.findOneAndUpdate = original; }
});
