const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const User = require('../models/User.model');
const RefreshToken = require('../models/RefreshToken.model');
const Organization = require('../models/Organization.model');
const { signRefreshToken, hashToken } = require('../utils/token.util');
const { refresh } = require('./auth.service');

test('refresh rotation claims old token once and persists the replacement', async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_refresh' });
  let user;
  let organization;
  const family = new mongoose.Types.ObjectId().toString();
  try {
    organization = await Organization.create({ name: 'Refresh fixture', slug: `refresh-${new mongoose.Types.ObjectId()}` });
    user = await User.create({ organizationId: organization._id, name: 'Refresh test', email: `refresh-${Date.now()}@example.test`, passwordHash: 'test-only', role: 'scanner_staff' });
    const original = signRefreshToken({ userId: String(user._id), family, expiresInSeconds: 3600 });
    await RefreshToken.create({ userId: user._id, tokenHash: hashToken(original.jti), family, familyExpiresAt: new Date(Date.now() + 86400000), expiresAt: new Date(Date.now() + 3600000) });
    const result = await refresh({ refreshToken: original.token, ip: '127.0.0.1', userAgent: 'integration-test' });
    assert.ok(result.accessToken);
    assert.ok(result.refreshToken);
    const records = await RefreshToken.find({ family });
    assert.equal(records.length, 2);
    assert.equal(records.filter(record => !!record.revokedAt).length, 1);
    assert.ok(records.find(record => record.tokenHash === hashToken(original.jti)).replacedByHash);
  } finally {
    await RefreshToken.deleteMany({ family });
    if (user) await User.deleteOne({ _id: user._id });
    if (organization) await Organization.deleteOne({ _id: organization._id });
    await mongoose.disconnect();
  }
});
