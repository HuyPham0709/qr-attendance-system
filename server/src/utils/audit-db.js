// Read-only consistency audit. Prints counts and issue totals, never personal data or tokens.
require('dotenv').config();
const mongoose = require('mongoose');

const id = value => value == null ? '' : String(value);
const countBy = (rows, key) => rows.reduce((acc, row) => {
  const value = key(row);
  acc[value] = (acc[value] || 0) + 1;
  return acc;
}, {});

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/qr_attendance', {
    autoIndex: false,
    serverSelectionTimeoutMS: 5000
  });
  try {
    const db = mongoose.connection.db;
    const present = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(x => x.name));
    const collections = ['organizations', 'users', 'events', 'tickettypes', 'attendees', 'checkinlogs', 'syncqueues', 'refreshtokens', 'announcements'];
    const rows = {};
    const indexes = {};
    for (const name of collections) {
      rows[name] = present.has(name) ? await db.collection(name).find({}).toArray() : [];
      indexes[name] = present.has(name) ? (await db.collection(name).listIndexes().toArray()).map(x => ({
        key: x.key, unique: !!x.unique, sparse: !!x.sparse, ttl: x.expireAfterSeconds ?? null
      })) : [];
    }
    const orgs = new Map(rows.organizations.map(x => [id(x._id), x]));
    const users = new Map(rows.users.map(x => [id(x._id), x]));
    const events = new Map(rows.events.map(x => [id(x._id), x]));
    const tickets = new Map(rows.tickettypes.map(x => [id(x._id), x]));
    const attendees = new Map(rows.attendees.map(x => [id(x._id), x]));
    const perEvent = countBy(rows.attendees, x => id(x.eventId));
    const checkedByEvent = countBy(rows.attendees.filter(x => x.status === 'checked_in'), x => id(x.eventId));
    const perTicket = countBy(rows.attendees.filter(x => x.ticketTypeId), x => id(x.ticketTypeId));
    const issues = {
      userWithoutOrg: rows.users.filter(x => !orgs.has(id(x.organizationId))).length,
      eventWithoutOrg: rows.events.filter(x => !orgs.has(id(x.organizationId))).length,
      eventMissingSlug: rows.events.filter(x => !x.slug).length,
      eventInvalidDates: rows.events.filter(x => !x.startAt || !x.endAt || +new Date(x.startAt) >= +new Date(x.endAt)).length,
      cancelledEventMissingAudit: rows.events.filter(x => x.status === 'cancelled' && (!x.cancelledAt || !x.cancelledBy)).length,
      ticketWithoutEvent: rows.tickettypes.filter(x => !events.has(id(x.eventId))).length,
      ticketInvalidQuantity: rows.tickettypes.filter(x => x.quantitySold < 0 || (x.quantityLimit != null && (x.quantityLimit < 0 || x.quantitySold > x.quantityLimit))).length,
      ticketSoldMismatch: rows.tickettypes.filter(x => (x.quantitySold || 0) !== (perTicket[id(x._id)] || 0)).length,
      attendeeWithoutEvent: rows.attendees.filter(x => !events.has(id(x.eventId))).length,
      attendeeWithoutTicket: rows.attendees.filter(x => !x.ticketTypeId).length,
      attendeeWithoutValidTicket: rows.attendees.filter(x => x.ticketTypeId && (!tickets.has(id(x.ticketTypeId)) || id(tickets.get(id(x.ticketTypeId)).eventId) !== id(x.eventId))).length,
      attendeeStatusCheckInMismatch: rows.attendees.filter(x => (x.status === 'checked_in') !== !!x.checkIn?.isCheckedIn).length,
      checkedInWithoutTime: rows.attendees.filter(x => x.status === 'checked_in' && !x.checkIn?.checkInAt).length,
      eventRegisteredCountMismatch: rows.events.filter(x => (x.stats?.totalRegistered || 0) !== (perEvent[id(x._id)] || 0)).length,
      eventCheckedInCountMismatch: rows.events.filter(x => (x.stats?.totalCheckedIn || 0) !== (checkedByEvent[id(x._id)] || 0)).length,
      checkInLogWithoutEvent: rows.checkinlogs.filter(x => x.eventId && !events.has(id(x.eventId))).length,
      checkInLogWithoutAttendee: rows.checkinlogs.filter(x => x.attendeeId && !attendees.has(id(x.attendeeId))).length,
      checkInLogWrongEvent: rows.checkinlogs.filter(x => x.eventId && x.attendeeId && attendees.has(id(x.attendeeId)) && id(attendees.get(id(x.attendeeId)).eventId) !== id(x.eventId)).length,
      announcementWithoutEvent: rows.announcements.filter(x => !events.has(id(x.eventId))).length,
      announcementWithoutCreator: rows.announcements.filter(x => !users.has(id(x.createdBy))).length,
      refreshTokenWithoutUser: rows.refreshtokens.filter(x => !users.has(id(x.userId))).length,
      syncQueueWithoutEvent: rows.syncqueues.filter(x => x.eventId && !events.has(id(x.eventId))).length,
      syncQueueWithoutOwner: rows.syncqueues.filter(x => x.ownerUserId && !users.has(id(x.ownerUserId))).length,
    };
    const emailKeys = countBy(rows.attendees, x => `${id(x.eventId)}:${String(x.email || '').trim().toLowerCase()}`);
    issues.duplicateAttendeeEmailCaseInsensitive = Object.values(emailKeys).filter(n => n > 1).length;
    const gateCodes = rows.events.flatMap(x => (x.gates || []).map(g => g.code).filter(Boolean));
    issues.duplicateGateCodes = Object.values(countBy(gateCodes, x => x)).filter(n => n > 1).length;
    console.log(JSON.stringify({ database: db.databaseName, counts: Object.fromEntries(collections.map(x => [x, rows[x].length])), statusCounts: countBy(rows.attendees, x => x.status || '(missing)'), issues, indexes }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => { console.error('DB audit failed:', error.message); process.exitCode = 1; });
