const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const User = require('../models/User.model');
const Event = require('../models/Event.model');
const Organization = require('../models/Organization.model');
const { signAccessToken, signTwoFactorPendingToken } = require('../utils/token.util');
const { initSocket, emitAuthorizedCheckInUpdate } = require('../config/socket');

let server, io, event, staff, base, organization;
// Exercise the actual Engine.IO polling transport with native fetch so server
// tests do not depend on a frontend's installed socket.io-client package.
async function connect(token) {
  const headers = token ? { Cookie: `accessToken=${token}` } : {};
  const opening = await fetch(`${base}?EIO=4&transport=polling`, { headers });
  const sid = JSON.parse((await opening.text()).slice(1)).sid;
  const url = `${base}?EIO=4&transport=polling&sid=${sid}`;
  async function send(packet) {
    const result = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'text/plain' }, body: packet });
    assert.equal(result.status, 200);
  }
  async function read() {
    return (await fetch(url, { headers, signal: AbortSignal.timeout(3000) })).text();
  }
  await send('40');
  return { send, read, sid, opening: await read() };
}
test.before(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_sockets' });
  organization = await Organization.create({ name: 'Socket fixture', slug: `socket-${new mongoose.Types.ObjectId()}` });
  const organizationId = organization._id;
  event = await Event.create({ organizationId, name: 'Socket security fixture', status: 'published',
    startAt: new Date(Date.now() + 3600000), endAt: new Date(Date.now() + 7200000) });
  staff = await User.create({ organizationId, email: `socket-${event._id}@example.test`, passwordHash: 'test-only', role: 'scanner_staff', assignedEvents: [event._id] });
  server = http.createServer();
  io = initSocket(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/socket.io/`;
});
test.after(async () => {
  if (io) await new Promise(resolve => { io.close(resolve); server.closeAllConnections(); });
  if (staff) await User.deleteOne({ _id: staff._id });
  if (event) await Event.deleteOne({ _id: event._id });
  if (organization) await Organization.deleteOne({ _id: organization._id });
  await mongoose.disconnect();
});
test('socket handshake rejects anonymous and 2FA pending tokens', async () => {
  for (const token of [null, signTwoFactorPendingToken({ userId: String(staff._id), stage: 'login' })]) {
    const client = await connect(token);
    assert.match(client.opening, /UNAUTHENTICATED/);
  }
});
test('realtime delivery stops immediately after staff assignment or account is revoked', async () => {
  const token = signAccessToken({ userId: String(staff._id), role: staff.role, organizationId: String(staff.organizationId) });
  const client = await connect(token);
  assert.match(client.opening, /^40/);
  await client.send(`421["event:join","${event._id}"]`);
  assert.match(await client.read(), /"ok":true/);
  await emitAuthorizedCheckInUpdate(String(event._id), { attendeeId: 'test-only', fullName: 'First delivery' });
  assert.match(await client.read(), /First delivery/);
  await User.updateOne({ _id: staff._id }, { $set: { assignedEvents: [] } });
  await emitAuthorizedCheckInUpdate(String(event._id), { fullName: 'MUST_NOT_LEAK' });
  assert.equal((await io.in(`event:${event._id}`).fetchSockets()).length, 0);
  // A sentinel makes the next read deterministic without waiting for a ping.
  const socket = [...io.sockets.sockets.values()][0];
  socket.emit('test:sentinel');
  const received = await client.read();
  assert.match(received, /test:sentinel/);
  assert.doesNotMatch(received, /MUST_NOT_LEAK/);
  await User.updateOne({ _id: staff._id }, { $set: { assignedEvents: [event._id] } });
  await client.send(`422["event:join","${event._id}"]`);
  assert.match(await client.read(), /"ok":true/);
  await User.updateOne({ _id: staff._id }, { $set: { isActive: false } });
  await emitAuthorizedCheckInUpdate(String(event._id), { fullName: 'DISABLED_MUST_NOT_LEAK' });
  assert.doesNotMatch(await client.read(), /DISABLED_MUST_NOT_LEAK/);
  assert.equal(io.sockets.sockets.size, 0);
});
