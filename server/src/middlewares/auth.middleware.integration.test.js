const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { testOrganization, cleanupTestOrganizations } = require('../testHelpers/organizations');
const User = require('../models/User.model');
const Event = require('../models/Event.model');
const Organization = require('../models/Organization.model');
const { createUser, updateUser, deleteUser } = require('../controllers/user.controller');
const { authenticate, optionalAuthenticate } = require('./auth.middleware');
const { signAccessToken, signTwoFactorPendingToken } = require('../utils/token.util');
const { ACCESS_COOKIE } = require('../utils/cookie.util');

function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test('access token uses current DB role and rejects disabled users and 2FA pending tokens', async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_auth' });
  let user;
  let organization;
  try {
    organization = await Organization.create({ name: 'Auth fixture', slug: `auth-${new mongoose.Types.ObjectId()}` });
    user = await User.create({
      organizationId: organization._id,
      name: 'Security test', email: `auth-${Date.now()}@example.test`,
      passwordHash: 'test-only', role: 'super_admin', isActive: true
    });
    const token = signAccessToken({ userId: String(user._id), role: 'super_admin', organizationId: String(user.organizationId) });
    await User.updateOne({ _id: user._id }, { $set: { role: 'scanner_staff' } });
    const req = { cookies: { [ACCESS_COOKIE]: token } };
    let called = false;
    await authenticate(req, response(), error => { if (error) throw error; called = true; });
    assert.equal(called, true);
    assert.equal(req.user.role, 'scanner_staff');

    const pending = signTwoFactorPendingToken({ userId: String(user._id), stage: 'login' });
    const pendingRes = response();
    await authenticate({ cookies: { [ACCESS_COOKIE]: pending } }, pendingRes, () => assert.fail('pending 2FA token accepted'));
    assert.equal(pendingRes.statusCode, 401);
    let publicCalled = false;
    const publicReq = { cookies: { [ACCESS_COOKIE]: pending } };
    await optionalAuthenticate(publicReq, response(), error => { if (error) throw error; publicCalled = true; });
    assert.equal(publicCalled, true);
    assert.equal(publicReq.user, undefined);

    await Organization.updateOne({ _id: organization._id }, { $set: { status: 'locked' } });
    const locked = response();
    await authenticate({ cookies: { [ACCESS_COOKIE]: token } }, locked, () => assert.fail('locked organization accepted'));
    assert.equal(locked.statusCode, 403);
    await Organization.updateOne({ _id: organization._id }, { $set: { status: 'active' } });

    await User.updateOne({ _id: user._id }, { $set: { isActive: false } });
    const disabledRes = response();
    await authenticate({ cookies: { [ACCESS_COOKIE]: token } }, disabledRes, () => assert.fail('disabled user accepted'));
    assert.equal(disabledRes.statusCode, 401);
  } finally {
    if (user) await User.deleteOne({ _id: user._id });
    if (organization) await Organization.deleteOne({ _id: organization._id });
    await cleanupTestOrganizations();
    await mongoose.disconnect();
  }
});

test('organizer cannot promote an account or assign events from another organization', async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_user_rbac' });
  const orgId = new mongoose.Types.ObjectId();
  const otherOrgId = new mongoose.Types.ObjectId();
  let staff, admin, foreignEvent;
  try {
    await testOrganization(orgId); await testOrganization(otherOrgId);
    foreignEvent = await Event.create({ organizationId: otherOrgId, name: 'Foreign event', startAt: new Date(Date.now() + 3600000), endAt: new Date(Date.now() + 7200000) });
    staff = await User.create({ organizationId: orgId, name: 'Staff', email: `rbac-staff-${Date.now()}@example.test`, passwordHash: 'test-only', role: 'scanner_staff' });
    admin = await User.create({ organizationId: orgId, name: 'Admin', email: `rbac-admin-${Date.now()}@example.test`, passwordHash: 'test-only', role: 'super_admin' });
    const actor = { id: String(new mongoose.Types.ObjectId()), role: 'organizer', organizationId: String(orgId) };
    const promotion = response();
    await updateUser({ params: { id: String(staff._id) }, user: actor, body: { role: 'super_admin' } }, promotion, error => { throw error; });
    assert.equal(promotion.statusCode, 403);
    const assignment = response();
    await updateUser({ params: { id: String(staff._id) }, user: actor, body: { assignedEvents: [String(foreignEvent._id)] } }, assignment, error => { throw error; });
    assert.equal(assignment.statusCode, 403);
    const creation = response();
    await createUser({ user: actor, body: { name: 'New staff', email: `new-${Date.now()}@example.test`, password: 'testpass', role: 'scanner_staff', assignedEvents: [String(foreignEvent._id)] } }, creation, error => { throw error; });
    assert.equal(creation.statusCode, 403);
    const deletion = response();
    await deleteUser({ params: { id: String(admin._id) }, user: actor }, deletion, error => { throw error; });
    assert.equal(deletion.statusCode, 403);
    assert.equal((await User.findById(staff._id)).role, 'scanner_staff');
    assert.equal((await User.findById(admin._id)).isActive, true);
  } finally {
    if (staff) await User.deleteOne({ _id: staff._id });
    if (admin) await User.deleteOne({ _id: admin._id });
    if (foreignEvent) await Event.deleteOne({ _id: foreignEvent._id });
    await cleanupTestOrganizations();
    await mongoose.disconnect();
  }
});
