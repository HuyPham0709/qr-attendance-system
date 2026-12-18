const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { testOrganization, cleanupTestOrganizations } = require('../testHelpers/organizations');
const crypto = require('node:crypto');
const XLSX = require('xlsx');
// Keep this integration test local: ticket delivery is a separate SMTP flow.
process.env.SMTP_HOST = '';
const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');
const Attendee = require('../models/Attendee.model');
const CheckInLog = require('../models/CheckInLog.model');
const User = require('../models/User.model');
const RegistrationChallenge = require('../models/RegistrationChallenge.model');
const { importAttendees, listAttendees, getAttendee, registerAttendee, createAttendee, lookupTickets, resendQrEmail } = require('./attendee.controller');
const { updateAttendeeSchema, lookupTicketsSchema, resendQrEmailSchema } = require('../validators/attendee.validator');
const { revokeAttendeeQr } = require('./qr.controller');
const { verifyQRToken } = require('../services/qrEngine.service');

function response() {
  return {
    statusCode: 200, body: null,
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; }
  };
}

async function verifiedBody(payload) {
  const _id = new mongoose.Types.ObjectId();
  const verificationCode = '123456';
  const codeHash = crypto.createHmac('sha256', process.env.JWT_ACCESS_SECRET)
    .update(`${_id}:${verificationCode}`).digest('hex');
  await RegistrationChallenge.create({ _id, ...payload, codeHash, expiresAt: new Date(Date.now() + 600000) });
  return { challengeId: String(_id), verificationCode };
}

test('event slug and Excel import preserve all attendee states and totals', async () => {
  const organizationId = new mongoose.Types.ObjectId();
  let event;
  let staff;
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_events' });
  try {
    await testOrganization(organizationId);
    event = await Event.create({
      organizationId, name: 'Review Event Slug',
      startAt: new Date(Date.now() + 3600000), endAt: new Date(Date.now() + 7200000),
      status: 'draft'
    });
    assert.match(event.slug, /^review-event-slug-[a-f0-9]{12}$/);
    const ticket = await TicketType.create({ eventId: event._id, name: 'Vé miễn phí', price: 0 });
    const statuses = ['registered', 'checked_in', 'cancelled', 'no_show'];
    const rows = statuses.map((status, index) => ({
      'Họ và tên': `Kiểm thử ${status}`,
      Email: `flow-${event._id}-${index}@example.test`,
      'Số điện thoại': '0900000000',
      'Loại vé': ticket.name,
      'Trạng thái': status,
      'Phiên bản QR': 1,
      'Thời gian điểm danh': status === 'checked_in' ? new Date().toISOString() : '',
      'Cổng soát vé': status === 'checked_in' ? 'TEST_GATE' : ''
    }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Attendees');
    const req = {
      file: { buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) },
      body: { eventId: String(event._id) }, query: {},
      user: { role: 'super_admin' }
    };
    const res = response();
    await importAttendees(req, res, error => { throw error; });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.imported, 4);
    assert.equal(res.body.data.failed, 0);
    const saved = await Attendee.find({ eventId: event._id });
    assert.deepEqual(saved.map(item => item.status).sort(), statuses.sort());
    assert.equal(saved.find(item => item.status === 'checked_in').checkIn.isCheckedIn, true);
    assert.equal(await CheckInLog.countDocuments({ eventId: event._id, result: 'success' }), 1);
    const updated = await Event.findById(event._id);
    assert.equal(updated.stats.totalRegistered, 4);
    assert.equal(updated.stats.totalCheckedIn, 1);
    assert.equal((await TicketType.findById(ticket._id)).quantitySold, 4);
    for (const status of statuses) {
      const filtered = response();
      await listAttendees({ user: { role: 'super_admin' }, query: { eventId: String(event._id), status } }, filtered, error => { throw error; });
      assert.equal(filtered.body.data.pagination.total, 1, status);
    }
    const all = response();
    await listAttendees({ user: { role: 'super_admin' }, query: { eventId: String(event._id) } }, all, error => { throw error; });
    assert.equal(all.body.data.pagination.total, 4);
    assert.equal(all.body.data.data[0].qrCode, undefined);
    staff = await User.create({ organizationId, email: `staff-${event._id}@example.test`, passwordHash: 'test-only', role: 'scanner_staff', assignedEvents: [] });
    const forbiddenDetail = response();
    await getAttendee({ params: { id: String(saved[0]._id) }, user: { id: String(staff._id), role: 'scanner_staff' } }, forbiddenDetail, error => { throw error; });
    assert.equal(forbiddenDetail.statusCode, 403);
    await User.updateOne({ _id: staff._id }, { $set: { assignedEvents: [event._id] } });
    const allowedDetail = response();
    await getAttendee({ params: { id: String(saved[0]._id) }, user: { id: String(staff._id), role: 'scanner_staff' } }, allowedDetail, error => { throw error; });
    assert.equal(allowedDetail.statusCode, 200);
    assert.equal(allowedDetail.body.data.qrCode, undefined);

    await TicketType.findByIdAndUpdate(ticket._id, { quantityLimit: 4 });
    const createResult = response();
    await createAttendee({ user: { role: 'super_admin' }, body: {
      eventId: String(event._id), ticketTypeId: String(ticket._id),
      fullName: 'Vé vượt giới hạn', email: `extra-${event._id}@example.test`, status: 'registered'
    } }, createResult, error => { throw error; });
    assert.equal(createResult.statusCode, 409);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 4);

    const paidTicket = await TicketType.create({ eventId: event._id, name: 'Vé trả phí cũ', price: 100000 });
    await Event.findByIdAndUpdate(event._id, { status: 'published', reviewStatus: 'approved' });
    const paidResult = response();
    await registerAttendee({ body: await verifiedBody({
      eventId: String(event._id), ticketTypeId: String(paidTicket._id),
      fullName: 'Không phát vé trả phí', email: `paid-${event._id}@example.test`
    }) }, paidResult, error => { throw error; });
    assert.equal(paidResult.statusCode, 409);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 4);

    await TicketType.findByIdAndUpdate(ticket._id, { quantityLimit: 5 });
    const freeResult = response();
    const freeBody = await verifiedBody({
      eventId: String(event._id), ticketTypeId: String(ticket._id),
      fullName: 'Vé miễn phí mới', email: `free-${event._id}@example.test`
    });
    const wrongCode = response();
    await registerAttendee({ body: { ...freeBody, verificationCode: '000000' } }, wrongCode, error => { throw error; });
    assert.equal(wrongCode.statusCode, 400);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 4);
    await registerAttendee({ body: freeBody }, freeResult, error => { throw error; });
    assert.equal(freeResult.statusCode, 201);
    assert.ok((await RegistrationChallenge.findById(freeBody.challengeId)).usedAt);
    assert.match(freeResult.body.data.attendee.ticketCode, /^[2-9A-HJ-NP-Z]{6}$/);
    assert.equal((await TicketType.findById(ticket._id)).quantitySold, 5);
    assert.equal((await Event.findById(event._id)).stats.totalRegistered, 5);
    assert.equal(updateAttendeeSchema.safeParse({ status: 'checked_in' }).success, false);
    assert.equal(updateAttendeeSchema.safeParse({ ticketTypeId: String(ticket._id) }).success, false);
    const attendeeId = String(freeResult.body.data.attendee.id);
    const ticketCode = freeResult.body.data.attendee.ticketCode;
    assert.equal(lookupTicketsSchema.safeParse({ email: `free-${event._id}@example.test` }).success, false);
    assert.equal(resendQrEmailSchema.safeParse({ attendeeId }).success, false);
    const wrongLookup = response();
    await lookupTickets({ query: { email: `free-${event._id}@example.test`, ticketCode: 'AAAAAA' } }, wrongLookup, error => { throw error; });
    assert.equal(wrongLookup.body.data.length, 0);
    const validLookup = response();
    await lookupTickets({ query: { email: `free-${event._id}@example.test`, ticketCode } }, validLookup, error => { throw error; });
    assert.equal(validLookup.body.data.length, 1);
    assert.equal(validLookup.body.data[0].qrDataUrl, null);
    const wrongResend = response();
    await resendQrEmail({ body: { attendeeId, ticketCode: 'AAAAAA' } }, wrongResend, error => { throw error; });
    assert.equal(wrongResend.statusCode, 404);
    const validResend = response();
    await resendQrEmail({ body: { attendeeId, ticketCode } }, validResend, error => { throw error; });
    assert.equal(validResend.body.data.qrDataUrl, undefined);
    const revokeResponses = [response(), response()];
    await Promise.all(revokeResponses.map(res => revokeAttendeeQr({ params: { id: attendeeId }, user: { role: 'super_admin' } }, res)));
    assert.deepEqual(revokeResponses.map(res => res.statusCode), [200, 200]);
    const afterRevoke = await Attendee.findById(attendeeId).select('+qrSecret');
    assert.equal(afterRevoke.qrVersion, 3);
    assert.equal(verifyQRToken(afterRevoke.qrCode, { qrSecret: afterRevoke.qrSecret }).version, 3);
    await Event.findByIdAndUpdate(event._id, { endAt: new Date(Date.now() - 1000) });
    const endedResult = response();
    await registerAttendee({ body: await verifiedBody({
      eventId: String(event._id), ticketTypeId: String(ticket._id),
      fullName: 'Vé muộn', email: `late-${event._id}@example.test`
    }) }, endedResult, error => { throw error; });
    assert.equal(endedResult.statusCode, 409);
    assert.equal(endedResult.body.code, 'EVENT_ENDED');
  } finally {
    if (event) {
      if (staff) await User.deleteOne({ _id: staff._id });
      await CheckInLog.deleteMany({ eventId: event._id });
      await RegistrationChallenge.deleteMany({ eventId: event._id });
      await Attendee.deleteMany({ eventId: event._id });
      await TicketType.deleteMany({ eventId: event._id });
      await Event.deleteOne({ _id: event._id });
    }
    await cleanupTestOrganizations();
    await mongoose.disconnect();
  }
});
