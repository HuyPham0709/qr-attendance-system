const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const crypto = require('node:crypto');
process.env.SMTP_HOST = '';
const mail = require('../services/email.service');
const codes = new Map();
mail.sendRegistrationCodeEmail = async ({ email, code }) => { codes.set(email, code); return { devMode: true }; };
const app = require('../app');
const Event = require('../models/Event.model');
const Organization = require('../models/Organization.model');
const User = require('../models/User.model');
const TicketType = require('../models/TicketType.model');
const Attendee = require('../models/Attendee.model');
const CheckInLog = require('../models/CheckInLog.model');
const RegistrationChallenge = require('../models/RegistrationChallenge.model');
const SyncQueue = require('../models/SyncQueue.model');
const { testOrganization, cleanupTestOrganizations } = require('../testHelpers/organizations');
const { signAccessToken } = require('../utils/token.util');

test('actual HTTP journey: Organizer draft → Admin review → free ticket OTP → assigned Staff scan', async t => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_actor_journey' });
  await Promise.all([Event.init(), Attendee.init(), TicketType.init(), CheckInLog.init(), RegistrationChallenge.init()]);
  const org = await testOrganization();
  const foreignOrg = await testOrganization();
  const actors = {};
  let listener, base, event, ticket, guest;
  const eventIds = [];
  const nextVersion = e => ({ expectedUpdatedAt: e.updatedAt, expectedVersion: e.__v });
  async function request(method, path, body, role) {
    const actor = actors[role];
    const cookie = actor ? `accessToken=${signAccessToken({ userId: String(actor._id), role: actor.role, organizationId: actor.organizationId })}` : '';
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, body: await res.json() };
  }
  async function refresh() { event = (await request('GET', `/api/events/${event._id}`, null, 'organizer')).body.data; return event; }
  try {
    for (const [key, role, organizationId] of [['admin', 'super_admin', undefined], ['organizer', 'organizer', org], ['staff', 'scanner_staff', org], ['foreign', 'organizer', foreignOrg]]) {
      actors[key] = await User.create({ name: key, role, organizationId, email: `journey-${key}-${org}@example.test`, passwordHash: 'test-only' });
    }
    listener = app.listen(0, '127.0.0.1');
    await new Promise(resolve => listener.once('listening', resolve));
    base = `http://127.0.0.1:${listener.address().port}`;
    const payload = { name: 'Presentation journey', description: 'Free event under review', startAt: new Date(Date.now() + 5 * 60000).toISOString(), endAt: new Date(Date.now() + 3600000).toISOString(), location: { address: 'Presentation Hall' }, gates: [{ name: 'Main gate', code: `JOURNEY_${org}` }], settings: { checkInWindowMinutes: 60, requireGeoFence: false } };

    await t.test('role boundaries and unpublished content cannot bypass moderation', async () => {
      assert.equal((await request('POST', '/api/events', payload, 'admin')).status, 403);
      assert.equal((await request('POST', '/api/events', payload, 'staff')).status, 403);
      assert.equal((await request('POST', '/api/events', { ...payload, status: 'published' }, 'organizer')).status, 409);
      const created = await request('POST', '/api/events', { ...payload, reviewStatus: 'approved', reviewedBy: String(actors.admin._id) }, 'organizer');
      assert.equal(created.status, 201); event = created.body.data; eventIds.push(event._id);
      assert.equal(event.status, 'draft'); assert.equal(event.reviewStatus, 'draft'); assert.equal(event.reviewedBy, undefined);
      assert.equal((await request('GET', `/api/events/${event._id}`)).status, 404);
      assert.equal((await request('GET', `/api/events/${event._id}`, null, 'foreign')).status, 403);
      assert.equal((await request('PATCH', `/api/events/${event._id}`, { status: 'published' }, 'organizer')).status, 409);
      assert.equal((await request('POST', `/api/events/${event._id}/submit`, nextVersion(event), 'organizer')).status, 409);
      const createdTicket = await request('POST', '/api/ticket-types', { eventId: event._id, name: 'Free admission', price: 0, quantityLimit: 2 }, 'organizer');
      assert.equal(createdTicket.status, 201); ticket = createdTicket.body.data; await refresh();
      assert.equal((await request('POST', '/api/ticket-types', { eventId: event._id, name: 'Admin edits', price: 0 }, 'admin')).status, 403);
      assert.equal((await request('GET', `/api/ticket-types?eventId=${event._id}&public=1`, null, 'organizer')).status, 403);
    });

    await t.test('only Admin reviews; pending event and ticket edits stay locked; rejection has a reason', async () => {
      const submitted = await request('POST', `/api/events/${event._id}/submit`, nextVersion(event), 'organizer');
      assert.equal(submitted.status, 200); event = submitted.body.data;
      assert.equal(event.reviewStatus, 'pending');
      assert.equal((await request('POST', `/api/events/${event._id}/review`, { ...nextVersion(event), decision: 'approved' }, 'organizer')).status, 403);
      assert.equal((await request('POST', `/api/events/${event._id}/review`, { ...nextVersion(event), decision: 'approved' }, 'staff')).status, 403);
      assert.equal((await request('PATCH', `/api/events/${event._id}`, { name: 'After submission' }, 'organizer')).status, 409);
      assert.equal((await request('PATCH', `/api/ticket-types/${ticket._id}`, { quantityLimit: 200 }, 'organizer')).status, 409);
      assert.equal((await request('DELETE', `/api/ticket-types/${ticket._id}`, null, 'organizer')).status, 409);
      assert.equal((await request('POST', `/api/events/${event._id}/review`, { ...nextVersion(event), decision: 'rejected' }, 'admin')).status, 400);
      const rejected = await request('POST', `/api/events/${event._id}/review`, { ...nextVersion(event), decision: 'rejected', reason: 'Bổ sung mô tả mục tiêu' }, 'admin');
      assert.equal(rejected.status, 200); event = rejected.body.data;
      assert.equal(event.reviewReason, 'Bổ sung mô tả mục tiêu'); assert.equal(event.reviewStatus, 'rejected');
      assert.equal(String(event.reviewedBy), String(actors.admin._id));
    });

    await t.test('resubmit, stale review and concurrent opposite decisions keep a single audited decision', async () => {
      const edited = await request('PATCH', `/api/events/${event._id}`, { description: 'Đã bổ sung mục tiêu' }, 'organizer');
      assert.equal(edited.status, 200); event = edited.body.data;
      const stale = nextVersion(event);
      event = (await request('POST', `/api/events/${event._id}/submit`, nextVersion(event), 'organizer')).body.data;
      assert.equal((await request('POST', `/api/events/${event._id}/review`, { ...stale, decision: 'approved' }, 'admin')).status, 409);
      const decisions = await Promise.all(['approved', 'rejected'].map(decision => request('POST', `/api/events/${event._id}/review`, { ...nextVersion(event), decision, reason: 'Independent decision' }, 'admin')));
      assert.deepEqual(decisions.map(result => result.status).sort(), [200, 409]);
      await refresh();
      if (event.reviewStatus === 'rejected') {
        event = (await request('POST', `/api/events/${event._id}/submit`, nextVersion(event), 'organizer')).body.data;
        event = (await request('POST', `/api/events/${event._id}/review`, { ...nextVersion(event), decision: 'approved' }, 'admin')).body.data;
      }
      assert.equal(event.reviewStatus, 'approved'); assert.equal(event.status, 'published');
      const publicDetail = await request('GET', `/api/events/${event._id}`);
      assert.equal(publicDetail.status, 200); assert.equal(publicDetail.body.data.reviewHistory, undefined); assert.equal(publicDetail.body.data.reviewedBy, undefined);
      assert.equal((await request('PATCH', `/api/events/${event._id}`, { status: 'completed' }, 'organizer')).status, 409);
      assert.equal((await request('GET', '/api/events')).body.data.data.some(item => item._id === event._id), true);
    });

    await t.test('approved event can be withdrawn before ticket issue and requires a fresh Admin approval', async () => {
      const withdrawn = await request('POST', `/api/events/${event._id}/withdraw`, nextVersion(event), 'organizer');
      assert.equal(withdrawn.status, 200); event = withdrawn.body.data;
      assert.equal(event.status, 'draft'); assert.equal(event.reviewStatus, 'draft');
      assert.equal((await request('GET', `/api/events/${event._id}`)).status, 404);
      assert.equal((await request('POST', '/api/attendees/register/request-code', {
        eventId: event._id, ticketTypeId: ticket._id, fullName: 'Before approval', email: `before-${org}@example.test`
      })).status, 409);
      event = (await request('POST', `/api/events/${event._id}/submit`, nextVersion(event), 'organizer')).body.data;
      assert.equal(event.reviewStatus, 'pending');
      event = (await request('POST', `/api/events/${event._id}/review`, { ...nextVersion(event), decision: 'approved' }, 'admin')).body.data;
      assert.equal(event.reviewStatus, 'approved');
      assert.equal(event.reviewHistory.filter(entry => entry.action === 'approved').length, 2);
    });

    const registration = { eventId: event._id, ticketTypeId: ticket._id, fullName: 'Demo attendee', email: `journey-guest-${org}@example.test` };
    await t.test('verified email issues one free ticket; sold ticket prevents withdrawing approved promises', async () => {
      const issued = await request('POST', '/api/attendees/register/request-code', registration);
      assert.equal(issued.status, 202);
      assert.equal(await Attendee.countDocuments({ eventId: event._id }), 0);
      const confirmed = await request('POST', '/api/attendees/register', { challengeId: issued.body.data.challengeId, verificationCode: codes.get(registration.email) });
      assert.equal(confirmed.status, 201); guest = confirmed.body.data.attendee;
      assert.match(confirmed.body.data.qrDataUrl, /^data:image\/png;base64,/);
      await refresh(); assert.equal(event.stats.totalRegistered, 1);
      assert.equal((await request('POST', `/api/events/${event._id}/withdraw`, nextVersion(event), 'organizer')).status, 409);
      assert.equal((await request('POST', '/api/attendees/register/request-code', registration)).status, 409);
    });

    await t.test('Staff must be assigned; scan retry and duplicate scan count one attendee', async () => {
      const saved = await Attendee.findById(guest.id);
      const scan = { eventId: event._id, token: saved.qrCode, gate: event.gates[0].code, clientScanId: crypto.randomUUID() };
      assert.equal((await request('POST', '/api/checkin/scan', scan, 'staff')).status, 403);
      assert.equal((await request('PATCH', `/api/users/${actors.staff._id}/assign-events`, { eventIds: [event._id] }, 'organizer')).status, 200);
      assert.equal((await request('POST', '/api/checkin/scan', { ...scan, gate: undefined }, 'staff')).status, 400);
      assert.equal((await request('POST', '/api/checkin/scan', scan, 'staff')).status, 200);
      assert.equal((await request('POST', '/api/checkin/scan', scan, 'staff')).status, 200);
      assert.equal((await request('POST', '/api/checkin/scan', { ...scan, clientScanId: crypto.randomUUID() }, 'staff')).status, 409);
      await refresh(); assert.equal(event.stats.totalCheckedIn, 1);
      assert.equal(await CheckInLog.countDocuments({ eventId: event._id, result: 'success' }), 1);
      assert.equal((await request('PATCH', `/api/users/${actors.staff._id}`, { role: 'organizer' }, 'organizer')).status, 403);
      assert.equal((await request('POST', '/api/users', { name: 'Peer', email: `peer-${org}@example.test`, password: 'testonly', role: 'organizer' }, 'organizer')).status, 403);
    });

    await t.test('locking organization hides public events and stops booking and Staff access immediately', async () => {
      const second = { ...registration, email: `second-${org}@example.test` };
      const challenge = await request('POST', '/api/attendees/register/request-code', second);
      assert.equal(challenge.status, 202);
      assert.equal((await request('PATCH', `/api/organizations/${org}`, { status: 'locked' }, 'admin')).status, 200);
      assert.equal((await request('GET', `/api/events/${event._id}`)).status, 404);
      assert.equal((await request('GET', `/api/ticket-types/${ticket._id}`)).status, 404);
      assert.equal((await request('POST', '/api/attendees/register', { challengeId: challenge.body.data.challengeId, verificationCode: codes.get(second.email) })).status, 409);
      assert.equal((await request('POST', '/api/attendees/register/request-code', second)).status, 409);
      assert.equal((await request('GET', '/api/events', null, 'staff')).body.data.data.some(item => item._id === event._id), false);
      assert.equal((await request('POST', '/api/checkin/manual', { attendeeId: guest.id, reason: 'Test' }, 'staff')).status, 403);
      assert.equal((await TicketType.findById(ticket._id)).quantitySold, 1);
      await request('PATCH', `/api/organizations/${org}`, { status: 'active' }, 'admin');
    });

    await t.test('time window, ended event and Admin cancellation stop admission while preserving history', async () => {
      const saved = await Attendee.findById(guest.id);
      await Event.updateOne({ _id: event._id }, { $set: { 'settings.allowMultipleCheckIn': true, startAt: new Date(Date.now() + 86400000), endAt: new Date(Date.now() + 90000000) } });
      const before = await request('POST', '/api/checkin/scan', { token: saved.qrCode, eventId: event._id, gate: event.gates[0].code }, 'staff');
      assert.equal(before.status, 409); assert.equal(before.body.code, 'EVENT_NOT_OPEN');
      assert.equal((await request('POST', '/api/checkin/manual', { attendeeId: guest.id, reason: 'Bypass time', gate: event.gates[0].code }, 'staff')).status, 409);
      await Event.updateOne({ _id: event._id }, { $set: { startAt: new Date(Date.now() - 7200000), endAt: new Date(Date.now() - 3600000) } });
      assert.equal((await request('POST', '/api/checkin/scan', { token: saved.qrCode, eventId: event._id, gate: event.gates[0].code }, 'staff')).status, 409);
      assert.equal((await request('DELETE', `/api/events/${event._id}`, null, 'admin')).status, 200);
      const cancelled = await Event.findById(event._id);
      assert.equal(cancelled.status, 'cancelled'); assert.equal(String(cancelled.cancelledBy), String(actors.admin._id)); assert.ok(cancelled.cancelledAt);
      assert.equal(await Attendee.countDocuments({ eventId: event._id }), 1);
      assert.equal(await CheckInLog.countDocuments({ eventId: event._id, result: 'success' }), 1);
      assert.equal((await request('GET', `/api/events/${event._id}`)).status, 404);
      const orgList = await request('GET', '/api/organizations', null, 'admin');
      assert.equal(orgList.body.data.data.find(item => item._id === String(org)).eventsCount, 1);
    });
  } finally {
    if (listener) await new Promise(resolve => listener.close(resolve));
    for (const model of [RegistrationChallenge, SyncQueue, CheckInLog, Attendee, TicketType]) await model.deleteMany({ eventId: { $in: eventIds } });
    await Event.deleteMany({ _id: { $in: eventIds } });
    await User.deleteMany({ _id: { $in: Object.values(actors).map(actor => actor._id) } });
    await cleanupTestOrganizations(); await mongoose.disconnect();
  }
});
