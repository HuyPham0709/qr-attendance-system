const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User.model');
const Organization = require('../models/Organization.model');
const { signAccessToken } = require('../utils/token.util');

let server, base, admin, organizer, staff, foreignStaff, org, otherOrg;
const users = [];
const prefix = `directory-${randomUUID()}`;
async function fixture(role, organizationId, isActive = true) {
  const user = await User.create({ name: `${prefix} ${role}`, email: `${randomUUID()}@example.test`,
    passwordHash: 'test-only', role, organizationId, isActive, twoFactorSecret: 'test-secret' });
  users.push(user._id);
  return user;
}
async function request(actor, path, options = {}) {
  const token = signAccessToken({ userId: String(actor._id), role: actor.role, organizationId: actor.organizationId && String(actor.organizationId) });
  const res = await fetch(`${base}${path}`, { method: options.method || 'GET',
    headers: { Cookie: `accessToken=${token}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}) });
  return { status: res.status, body: await res.json() };
}
test.before(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_admin_accounts' });
  org = await Organization.create({ name: prefix, slug: `${prefix}-one`, status: 'active' });
  otherOrg = await Organization.create({ name: prefix, slug: `${prefix}-two`, status: 'active' });
  admin = await fixture('super_admin');
  organizer = await fixture('organizer', org._id);
  staff = await fixture('scanner_staff', org._id);
  foreignStaff = await fixture('scanner_staff', otherOrg._id, false);
  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  if (server) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  if (mongoose.connection.readyState !== 1) return;
  await User.deleteMany({ _id: { $in: users } });
  await Organization.deleteMany({ _id: { $in: [org?._id, otherOrg?._id].filter(Boolean) } });
  await mongoose.disconnect();
});

test('Admin lists all account roles and organizations, including locked accounts, with server-side filters', async () => {
  const query = `search=${encodeURIComponent(prefix)}&includeInactive=true`;
  const all = await request(admin, `/api/users?${query}`);
  assert.equal(all.status, 200);
  assert.equal(all.body.data.pagination.total, 4);
  assert.deepEqual(new Set(all.body.data.data.map(user => user._id)), new Set(users.map(String)));
  for (const user of all.body.data.data) {
    assert.equal(user.passwordHash, undefined);
    assert.equal(user.twoFactorSecret, undefined);
    assert.equal(user.twoFactorTempSecret, undefined);
  }
  const role = await request(admin, `/api/users?${query}&role=scanner_staff&organizationId=${otherOrg._id}`);
  assert.equal(role.body.data.pagination.total, 1);
  assert.equal(role.body.data.data[0]._id, String(foreignStaff._id));
  assert.equal(role.body.data.data[0].isActive, false);
  const paged = await request(admin, `/api/users?${query}&limit=1&page=2`);
  assert.equal(paged.body.data.data.length, 1);
  assert.equal(paged.body.data.pagination.pages, 4);
  const active = await request(admin, `/api/users?search=${encodeURIComponent(prefix)}`);
  assert.equal(active.body.data.pagination.total, 3);
});

test('Admin creates, edits, locks and unlocks Staff and Organizer; Organizer cannot manage foreign or Organizer accounts', async () => {
  for (const role of ['scanner_staff', 'organizer']) {
    const created = await request(admin, '/api/users', { method: 'POST', body: {
      name: `${prefix} new ${role}`, email: `${randomUUID()}@example.test`, password: 'Fixture-only-123',
      role, organizationId: String(otherOrg._id),
    } });
    assert.equal(created.status, 201);
    const account = created.body.data;
    users.push(new mongoose.Types.ObjectId(account._id));
    assert.equal(account.role, role);
    assert.equal(account.passwordHash, undefined);
    const edited = await request(admin, `/api/users/${account._id}`, { method: 'PATCH', body: { name: `${prefix} edited`, email: `${randomUUID()}@example.test` } });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.name, `${prefix} edited`);
    for (const isActive of [false, true]) {
      const changed = await request(admin, `/api/users/${account._id}`, { method: 'PATCH', body: { isActive } });
      assert.equal(changed.status, 200);
      assert.equal(changed.body.data.isActive, isActive);
    }
  }
  const self = await request(admin, `/api/users/${admin._id}`, { method: 'PATCH', body: { isActive: false } });
  assert.equal(self.status, 400);
  assert.equal(self.body.code, 'CANNOT_CHANGE_SELF');
  const scoped = await request(organizer, `/api/users?search=${encodeURIComponent(prefix)}&includeInactive=true&organizationId=${otherOrg._id}`);
  assert.equal(scoped.status, 200);
  assert.equal(scoped.body.data.pagination.total, 2);
  assert.ok(scoped.body.data.data.every(user => user.organizationId === String(org._id)));
  const forbidden = await request(organizer, `/api/users/${foreignStaff._id}`, { method: 'PATCH', body: { isActive: true } });
  assert.equal(forbidden.status, 403);
  const ownOrganizer = await request(organizer, `/api/users/${organizer._id}`, { method: 'PATCH', body: { name: 'Unauthorized' } });
  assert.equal(ownOrganizer.status, 403);
  const scanner = await request(staff, '/api/users?includeInactive=true');
  assert.equal(scanner.status, 403);
});
