// Legacy events are never silently approved. Preserve business status/history;
// queue previously public, still upcoming events for a real Admin decision.
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const Event = require('../src/models/Event.model');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  try {
    const collection = mongoose.connection.db.collection('events');
    const legacy = await collection.find({ $or: [{ reviewStatus: { $exists: false } }, { reviewStatus: 'pending', status: { $in: ['published', 'ongoing'] } }] }).toArray();
    const pending = legacy.filter(event => ['published', 'ongoing'].includes(event.status) && +new Date(event.endAt) > Date.now());
    const plan = { database: mongoose.connection.name, legacyEvents: legacy.length, toPending: pending.length, toDraft: legacy.length - pending.length, autoApproved: 0 };
    console.log(JSON.stringify(plan));
    if (!process.argv.includes('--apply') || !legacy.length) return;
    const backupRoot = path.resolve(__dirname, '../../.db-backups');
    fs.mkdirSync(backupRoot, { recursive: true });
    const backup = path.join(backupRoot, `event-review-${Date.now()}.json`);
    fs.writeFileSync(backup, JSON.stringify(legacy, null, 2), { flag: 'wx' });
    const pendingIds = new Set(pending.map(event => String(event._id)));
    for (const event of legacy) {
      await collection.updateOne({ _id: event._id, status: event.status, __v: event.__v, updatedAt: event.updatedAt }, {
        $set: { reviewStatus: pendingIds.has(String(event._id)) ? 'pending' : 'draft', ...(pendingIds.has(String(event._id)) ? { status: 'draft' } : {}), reviewHistory: event.reviewHistory || [], updatedAt: new Date() },
        $inc: { __v: 1 }
      });
    }
    await Event.createIndexes();
    console.log(JSON.stringify({ applied: true, backup, pendingRemainingHumanReview: pending.length }));
  } finally { await mongoose.disconnect(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
