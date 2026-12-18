const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const Organization = require('../models/Organization.model');
const User = require('../models/User.model');
const Event = require('../models/Event.model');
const Attendee = require('../models/Attendee.model');
const CheckInLog = require('../models/CheckInLog.model');
const { scanCheckIn, manualCheckIn } = require('./checkin.controller');
const { getOrganizerStats } = require('./dashboard.controller');
const { processOneRecord } = require('../services/sync.service');
const { generateQrSecret, generateQRToken } = require('../services/qrEngine.service');
const { signAccessToken } = require('../utils/token.util');
const { initSocket } = require('../config/socket');

let server, io, base, organization, organizer, activeGate;
const eventIds = [];
const next = error => { throw error; };
function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; } };
}
async function fixture(settings = {}) {
  activeGate = `GATE-${randomUUID()}`;
  const event = await Event.create({ organizationId: organization._id, name: `Dispatch fixture ${randomUUID()}`,
    startAt: new Date(Date.now() - 3600000), endAt: new Date(Date.now() + 3600000),
    status: 'ongoing', reviewStatus: 'approved', gates: [{ name: 'A', code: activeGate }],
    settings: { allowMultipleCheckIn: false, ...settings }, stats: { totalRegistered: 1, totalCheckedIn: 0 } });
  eventIds.push(event._id);
  const qrSecret = generateQrSecret();
  const attendeeId = new mongoose.Types.ObjectId();
  const token = generateQRToken({ attendeeId: String(attendeeId), eventId: String(event._id), qrSecret, version: 1 });
  const attendee = await Attendee.create({ _id: attendeeId, eventId: event._id, fullName: 'Dispatch guest',
    email: `${event._id}@example.test`, qrSecret, qrCode: token });
  return { event, attendee, token };
}

// Exercise the real Socket.IO transport and its authorization with native fetch.
async function connect(eventId) {
  const token = signAccessToken({ userId: String(organizer._id), role: 'organizer', organizationId: String(organization._id) });
  const headers = { Cookie: `accessToken=${token}` };
  const opening = await fetch(`${base}?EIO=4&transport=polling`, { headers });
  const sid = JSON.parse((await opening.text()).slice(1)).sid;
  const url = `${base}?EIO=4&transport=polling&sid=${sid}`;
  const send = packet => fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'text/plain' }, body: packet });
  const read = async () => (await fetch(url, { headers, signal: AbortSignal.timeout(3000) })).text();
  await send('40');
  assert.match(await read(), /^40/);
  await send(`421["event:join","${eventId}"]`);
  assert.match(await read(), /"ok":true/);
  return { send, read, async activity() {
    const packet = (await read()).split('\x1e').find(p => p.startsWith('42["checkin:new"'));
    assert.ok(packet, 'persisted scan result must reach the dashboard');
    return JSON.parse(packet.slice(2))[1];
  } };
}

async function act(handler, body) {
  const res = response();
  await handler({ body: { clientScanId: randomUUID(), gate: activeGate, ...body },
    user: { id: String(organizer._id), role: 'organizer', organizationId: organization._id } }, res, next);
  return res;
}

test.before(async () => {
  process.env.CHECKIN_IGNORE_TIME_WINDOW = 'false';
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_dashboard_activity' });
  await CheckInLog.init();
  organization = await Organization.create({ name: 'Dispatch fixture', slug: `dispatch-${randomUUID()}`, status: 'active' });
  organizer = await User.create({ organizationId: organization._id, email: `dispatch-${randomUUID()}@example.test`,
    passwordHash: 'test-only', role: 'organizer' });
  server = http.createServer();
  io = initSocket(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/socket.io/`;
});
test.after(async () => {
  if (io) await new Promise(resolve => { io.close(resolve); server.closeAllConnections(); });
  if (mongoose.connection.readyState !== 1) return;
  for (const model of [CheckInLog, Attendee]) await model.deleteMany({ eventId: { $in: eventIds } });
  await Event.deleteMany({ _id: { $in: eventIds } });
  if (organizer) await User.deleteOne({ _id: organizer._id });
  if (organization) await Organization.deleteOne({ _id: organization._id });
  await mongoose.disconnect();
});

test('dispatch preserves closed, successful and duplicate scan outcomes in realtime and after reload', async () => {
  const { event, attendee, token } = await fixture({ checkInOpensAt: new Date(Date.now() + 600000) });
  const client = await connect(event._id);
  try {
    const closed = await act(scanCheckIn, { token, eventId: String(event._id) });
    assert.equal(closed.statusCode, 409);
    const closedUpdate = await client.activity();
    assert.equal(closedUpdate.result, 'event_not_open');
    assert.equal(closedUpdate.errorMessage, closed.body.message);
    assert.equal(closedUpdate.checkedInDelta, 0);
    await Event.updateOne({ _id: event._id }, { $set: { 'settings.checkInOpensAt': new Date(Date.now() - 60000) } });
    const scanId = randomUUID();
    assert.equal((await act(scanCheckIn, { token, clientScanId: scanId })).statusCode, 200);
    const success = await client.activity();
    assert.equal(success.result, 'success');
    assert.equal(success.checkedInDelta, 1);
    assert.equal((await act(scanCheckIn, { token })).statusCode, 409);
    const duplicate = await client.activity();
    assert.equal(duplicate.result, 'duplicate');
    assert.equal(duplicate.status, 'checked_in');
    assert.equal(duplicate.checkedInDelta, 0);
    assert.equal((await act(manualCheckIn, { attendeeId: String(attendee._id), reason: 'Fixture' })).statusCode, 409);
    const manualDuplicate = await client.activity();
    assert.equal(manualDuplicate.result, 'duplicate');
    assert.equal(manualDuplicate.checkedInDelta, 0);

    const stats = response();
    await getOrganizerStats({ query: { eventId: String(event._id) }, user: { organizationId: organization._id } }, stats, next);
    assert.equal(stats.body.data.totalCheckedIn, 1);
    assert.equal(stats.body.data.recentActivity.length, 4);
    const byId = new Map(stats.body.data.recentActivity.map(log => [log.logId, log]));
    for (const update of [closedUpdate, success, duplicate, manualDuplicate]) {
      const log = byId.get(update.logId);
      assert.equal(log.result, update.result);
      assert.equal(log.errorMessage, update.errorMessage);
      assert.equal(log.gate, update.gate);
      assert.equal(new Date(log.createdAt).toISOString(), update.createdAt);
    }
    // Retry of a committed scan must neither add a row nor publish another increment.
    assert.equal((await act(scanCheckIn, { token, clientScanId: scanId })).body.data.isRetry, true);
    for (const socket of await io.in(`event:${event._id}`).fetchSockets()) socket.emit('test:sentinel');
    assert.doesNotMatch(await client.read(), /checkin:new/);
    assert.equal(await CheckInLog.countDocuments({ eventId: event._id }), 4);
  } finally { await client.send('41'); }
});

test('successful manual re-entry is logged without increasing unique attendance twice', async () => {
  const { event, attendee } = await fixture({ allowMultipleCheckIn: true });
  const client = await connect(event._id);
  try {
    for (const delta of [1, 0]) {
      assert.equal((await act(manualCheckIn, { attendeeId: String(attendee._id), reason: 'Fixture' })).statusCode, 200);
      const update = await client.activity();
      assert.equal(update.result, 'success');
      assert.equal(update.checkedInDelta, delta);
      assert.equal(update.gate, event.gates[0].code);
    }
    assert.equal((await Event.findById(event._id)).stats.totalCheckedIn, 1);
  } finally { await client.send('41'); }
});

test('offline synchronization publishes success, duplicate, closed and invalid outcomes from saved logs', async () => {
  const { event, token } = await fixture();
  const client = await connect(event._id);
  try {
    const record = () => ({ eventId: event._id, token, clientScanId: randomUUID(), gate: event.gates[0].code, clientTimestamp: new Date() });
    for (const [outcome, delta] of [['success', 1], ['duplicate', 0]]) {
      assert.equal((await processOneRecord(record(), { scannedBy: organizer._id })).outcome, outcome);
      const update = await client.activity();
      assert.equal(update.result, outcome);
      assert.equal(update.checkedInDelta, delta);
      assert.equal(update.source, 'offline_sync');
    }
    await Event.updateOne({ _id: event._id }, { $set: { 'settings.checkInClosesAt': new Date(Date.now() - 60000) } });
    assert.equal((await processOneRecord(record(), { scannedBy: organizer._id })).outcome, 'event_not_open');
    assert.equal((await client.activity()).result, 'event_not_open');
    assert.equal((await processOneRecord({ ...record(), token: 'malformed' }, { scannedBy: organizer._id })).outcome, 'invalid_qr');
    const invalid = await client.activity();
    assert.equal(invalid.result, 'invalid_qr');
    assert.equal(invalid.checkedInDelta, 0);
    assert.equal(invalid.attendeeId, '');
    assert.equal((await Event.findById(event._id)).stats.totalCheckedIn, 1);
  } finally { await client.send('41'); }
});
