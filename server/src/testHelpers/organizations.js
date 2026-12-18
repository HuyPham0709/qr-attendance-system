const mongoose = require('mongoose');
const Organization = require('../models/Organization.model');
const createdIds = [];

async function testOrganization(id = new mongoose.Types.ObjectId()) {
  if (!mongoose.connection.name?.startsWith('qr_attendance_test_')) throw new Error('Fixtures must use an isolated test database');
  await Organization.updateOne({ _id: id }, { $setOnInsert: { name: 'Test organization', slug: `fixture-${id}`, status: 'active', isActive: true } }, { upsert: true });
  createdIds.push(id);
  return id;
}
async function cleanupTestOrganizations() {
  if (createdIds.length) await Organization.deleteMany({ _id: { $in: createdIds } });
}
module.exports = { testOrganization, cleanupTestOrganizations };
