const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { testOrganization, cleanupTestOrganizations } = require('../testHelpers/organizations');
const nodemailer = require('nodemailer');

// Capture outbound email without contacting a real mailbox. This tests the
// request/confirm API flow while keeping the test database isolated.
process.env.SMTP_HOST = 'smtp.test.local';
let delivered = null;
const originalTransport = nodemailer.createTransport;
nodemailer.createTransport = () => ({ sendMail: async message => { delivered = message; return { messageId: 'test-only' }; } });

const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');
const Attendee = require('../models/Attendee.model');
const RegistrationChallenge = require('../models/RegistrationChallenge.model');
const { requestRegistrationCode, registerAttendee, lookupTickets } = require('./attendee.controller');

function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test('email challenge issues ticket only after the mailbox code is confirmed', async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_registration' });
  let event;
  try {
    event = await Event.create({
      organizationId: await testOrganization(), name: 'Mail verification test',
      startAt: new Date(Date.now() + 3600000), endAt: new Date(Date.now() + 7200000), status: 'published', reviewStatus: 'approved'
    });
    const ticket = await TicketType.create({ eventId: event._id, name: 'Free', price: 0, quantityLimit: 1 });
    const email = `verified-${event._id}@example.test`;
    const requestResult = response();
    await requestRegistrationCode({ body: { eventId: String(event._id), ticketTypeId: String(ticket._id), fullName: 'Verified Guest', email } }, requestResult, error => { throw error; });
    assert.equal(requestResult.statusCode, 202);
    assert.equal(delivered.to, email);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 0);
    assert.equal((await TicketType.findById(ticket._id)).quantitySold, 0);
    const match = /\b([0-9]{6})\b/.exec(delivered.text);
    assert.ok(match);
    const challengeId = String(requestResult.body.data.challengeId);
    const wrong = response();
    await registerAttendee({ body: { challengeId, verificationCode: match[1] === '000000' ? '111111' : '000000' } }, wrong, error => { throw error; });
    assert.equal(wrong.statusCode, 400);
    const confirmed = response();
    await registerAttendee({ body: { challengeId, verificationCode: match[1] } }, confirmed, error => { throw error; });
    assert.equal(confirmed.statusCode, 201);
    assert.match(confirmed.body.data.qrDataUrl, /^data:image\/png;base64,/);
    assert.equal(delivered.attachments.length, 1);
    assert.equal(delivered.attachments[0].filename, 'ma-qr-checkin.png');
    assert.equal(delivered.attachments[0].contentDisposition, 'inline');
    assert.match(delivered.html, new RegExp(`cid:${delivered.attachments[0].cid}`));
    assert.equal(delivered.attachments[0].contentType, 'image/png');
    assert.ok(Buffer.isBuffer(delivered.attachments[0].content));
    assert.ok(delivered.attachments[0].content.length > 100);
    assert.match(delivered.html, /Tệp PNG đó chính là mã QR hợp lệ của vé/);
    assert.doesNotMatch(delivered.html, /data-qr-render="html-table"/);
    assert.ok(delivered.html.length < 100 * 1024, `Email HTML phải dưới ngưỡng Gmail clip 100 KB (đang ${delivered.html.length} ký tự)`);
    assert.ok((await Attendee.findOne({ eventId: event._id })).emailVerifiedAt);
    assert.equal((await TicketType.findById(ticket._id)).quantitySold, 1);
    const lookup = response();
    await lookupTickets({ query: { email, ticketCode: confirmed.body.data.attendee.ticketCode } }, lookup, error => { throw error; });
    assert.equal(lookup.body.data[0].qrDataUrl, null);
    const reuse = response();
    await registerAttendee({ body: { challengeId, verificationCode: match[1] } }, reuse, error => { throw error; });
    assert.equal(reuse.statusCode, 410);
  } finally {
    if (event) {
      await RegistrationChallenge.deleteMany({ eventId: event._id });
      await Attendee.deleteMany({ eventId: event._id });
      await TicketType.deleteMany({ eventId: event._id });
      await Event.deleteOne({ _id: event._id });
    }
    await cleanupTestOrganizations();
    await mongoose.disconnect();
    nodemailer.createTransport = originalTransport;
  }
});

test('registration cooldown, failed challenge commit and concurrent confirmation preserve quota and stats', async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_registration' });
  await RegistrationChallenge.init();
  let event;
  const originalUpdate = RegistrationChallenge.updateOne;
  try {
    event = await Event.create({ organizationId: await testOrganization(), name: 'Registration race test',
      startAt: new Date(Date.now() + 3600000), endAt: new Date(Date.now() + 7200000), status: 'published', reviewStatus: 'approved' });
    const ticket = await TicketType.create({ eventId: event._id, name: 'Free', quantityLimit: 1 });
    const body = { eventId: String(event._id), ticketTypeId: String(ticket._id), fullName: 'Race Guest', email: `race-${event._id}@example.test` };
    const requests = [response(), response()];
    await Promise.all(requests.map(res => requestRegistrationCode({ body }, res, error => { throw error; })));
    assert.deepEqual(requests.map(res => res.statusCode).sort(), [202, 429]);
    const challengeId = String(requests.find(res => res.statusCode === 202).body.data.challengeId);
    const code = /\b([0-9]{6})\b/.exec(delivered.text)[1];
    RegistrationChallenge.updateOne = async function (...args) {
      if (args[1]?.$set?.usedAt) return { matchedCount: 0 };
      return originalUpdate.apply(this, args);
    };
    let injectedError;
    await registerAttendee({ body: { challengeId, verificationCode: code } }, response(), error => { injectedError = error; });
    assert.ok(injectedError);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 0);
    assert.equal((await Event.findById(event._id)).stats.totalRegistered, 0);
    assert.equal((await TicketType.findById(ticket._id)).quantitySold, 0);
    assert.equal((await RegistrationChallenge.findById(challengeId)).usedAt, null);
    RegistrationChallenge.updateOne = originalUpdate;
    const confirmations = [response(), response()];
    await Promise.all(confirmations.map(res => registerAttendee({ body: { challengeId, verificationCode: code } }, res, error => { throw error; })));
    assert.equal(confirmations.filter(res => res.statusCode === 201).length, 1);
    assert.equal(await Attendee.countDocuments({ eventId: event._id }), 1);
    assert.equal((await Event.findById(event._id)).stats.totalRegistered, 1);
    assert.equal((await TicketType.findById(ticket._id)).quantitySold, 1);
    assert.ok((await RegistrationChallenge.findById(challengeId)).usedAt);
  } finally {
    RegistrationChallenge.updateOne = originalUpdate;
    if (event) {
      for (const model of [RegistrationChallenge, Attendee, TicketType]) await model.deleteMany({ eventId: event._id });
      await Event.deleteOne({ _id: event._id });
    }
    await cleanupTestOrganizations();
    await mongoose.disconnect();
  }
});
