const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const XLSX = require('xlsx');
const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');
const Attendee = require('../models/Attendee.model');
const CheckInLog = require('../models/CheckInLog.model');
const { importAttendees, listAttendees, registerAttendee, createAttendee } = require('./attendee.controller');

function response() {
  return {
    statusCode: 200, body: null,
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; }
  };
}

test('event slug and Excel import preserve all attendee states and totals', async () => {
  const organizationId = new mongoose.Types.ObjectId();
  let event;
  await mongoose.connect(process.env.MONGODB_URI);
  try {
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

    await TicketType.findByIdAndUpdate(ticket._id, { quantityLimit: 4 });
    const createResult = response();
    await createAttendee({ user: { role: 'super_admin' }, body: {
      eventId: String(event._id), ticketTypeId: String(ticket._id),
      fullName: 'Vé vượt giới hạn', email: `extra-${event._id}@example.test`, status: 'registered'
    } }, createResult, error => { throw error; });
    assert.equal(createResult.statusCode, 409);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 4);

    const paidTicket = await TicketType.create({ eventId: event._id, name: 'Vé trả phí cũ', price: 100000 });
    await Event.findByIdAndUpdate(event._id, { status: 'published' });
    const paidResult = response();
    await registerAttendee({ body: {
      eventId: String(event._id), ticketTypeId: String(paidTicket._id),
      fullName: 'Không phát vé trả phí', email: `paid-${event._id}@example.test`
    } }, paidResult, error => { throw error; });
    assert.equal(paidResult.statusCode, 409);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 4);
  } finally {
    if (event) {
      await CheckInLog.deleteMany({ eventId: event._id });
      await Attendee.deleteMany({ eventId: event._id });
      await TicketType.deleteMany({ eventId: event._id });
      await Event.deleteOne({ _id: event._id });
    }
    await mongoose.disconnect();
  }
});
