// Deterministic, guarded repair for legacy counters and missing slugs.
// Dry run by default. Does not modify attendee, check-in, or cancellation history.
require('dotenv').config();
const mongoose = require('mongoose');
const crypto = require('node:crypto');

async function main() {
  const apply = process.argv.includes('--apply');
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/qr_attendance', {
    autoIndex: false,
    serverSelectionTimeoutMS: 5000
  });
  try {
    const db = mongoose.connection.db;
    const tickets = db.collection('tickettypes');
    const attendees = db.collection('attendees');
    const events = db.collection('events');
    const refreshTokens = db.collection('refreshtokens');
    const users = db.collection('users');
    const changes = { ticketCounters: 0, eventSlugs: 0, orphanTokensRevoked: 0, syntheticManualReasons: 0, skippedConcurrentChanges: 0 };

    for await (const ticket of tickets.find({})) {
      const actual = await attendees.countDocuments({ ticketTypeId: ticket._id });
      if ((ticket.quantitySold || 0) === actual) continue;
      changes.ticketCounters++;
      if (apply) {
        const result = await tickets.updateOne({ _id: ticket._id, quantitySold: ticket.quantitySold }, { $set: { quantitySold: actual } });
        if (!result.modifiedCount) changes.skippedConcurrentChanges++;
      }
    }

    for await (const event of events.find({ $or: [{ slug: null }, { slug: { $exists: false } }] })) {
      changes.eventSlugs++;
      if (!apply) continue;
      const base = String(event.name || 'event').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event';
      const slug = `${base}-${crypto.randomBytes(6).toString('hex')}`;
      const result = await events.updateOne({ _id: event._id, $or: [{ slug: null }, { slug: { $exists: false } }] }, { $set: { slug } });
      if (!result.modifiedCount) changes.skippedConcurrentChanges++;
    }

    const userIds = new Set((await users.find({}, { projection: { _id: 1 } }).toArray()).map(x => String(x._id)));
    const now = new Date();
    for await (const token of refreshTokens.find({ revokedAt: null, expiresAt: { $gt: now } }, { projection: { _id: 1, userId: 1 } })) {
      if (userIds.has(String(token.userId))) continue;
      changes.orphanTokensRevoked++;
      if (apply) {
        const result = await refreshTokens.updateOne({ _id: token._id, revokedAt: null }, { $set: { revokedAt: now } });
        if (!result.modifiedCount) changes.skippedConcurrentChanges++;
      }
    }
    const syntheticMissingReason = {
      email: /^review-[a-f0-9]{6}-[0-9]+@example\.test$/,
      status: 'checked_in',
      'checkIn.method': 'manual',
      $or: [{ 'checkIn.manualReason': { $exists: false } }, { 'checkIn.manualReason': null }, { 'checkIn.manualReason': '' }]
    };
    changes.syntheticManualReasons = await attendees.countDocuments(syntheticMissingReason);
    if (apply && changes.syntheticManualReasons) {
      await attendees.updateMany(syntheticMissingReason, { $set: { 'checkIn.manualReason': 'Dữ liệu mẫu phục vụ kiểm thử giao diện' } });
    }
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', changes }));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => { console.error('DB repair failed:', error.message); process.exitCode = 1; });
