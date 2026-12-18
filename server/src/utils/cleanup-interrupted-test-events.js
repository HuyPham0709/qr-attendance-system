// Removes only fixtures leaked by event-attendee-flow.test.js before its
// finally block. Dry-run by default; aborts if any record is not a fixture.
require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  const apply = process.argv.includes('--apply');
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, serverSelectionTimeoutMS: 5000 });
  try {
    const db = mongoose.connection.db;
    const events = db.collection('events');
    const attendees = db.collection('attendees');
    const tickets = db.collection('tickettypes');
    const logs = db.collection('checkinlogs');
    const candidates = await events.find({ name: 'Review Event Slug', slug: /^review-event-slug-[a-f0-9]{12}$/ }).toArray();
    let verified = 0;
    for (const event of candidates) {
      const eventId = String(event._id);
      const [org, user, announcement, sync, attendeeRows, ticketRows, logRows] = await Promise.all([
        db.collection('organizations').findOne({ _id: event.organizationId }),
        db.collection('users').findOne({ assignedEvents: event._id }),
        db.collection('announcements').findOne({ eventId: event._id }),
        db.collection('syncqueues').findOne({ eventId: event._id }),
        attendees.find({ eventId: event._id }, { projection: { _id: 1, email: 1 } }).toArray(),
        tickets.find({ eventId: event._id }, { projection: { name: 1 } }).toArray(),
        logs.find({ eventId: event._id }, { projection: { attendeeId: 1 } }).toArray()
      ]);
      const emailPattern = new RegExp(`^(flow|free)-${eventId}(-[0-9]+)?@example\\.test$`);
      const attendeeIds = new Set(attendeeRows.map(x => String(x._id)));
      if (org || user || announcement || sync ||
          !attendeeRows.every(x => emailPattern.test(x.email)) ||
          !ticketRows.every(x => ['Vé miễn phí', 'Vé trả phí cũ'].includes(x.name)) ||
          !logRows.every(x => attendeeIds.has(String(x.attendeeId)))) {
        throw new Error(`Fixture guard failed for event ${eventId.slice(-6)}`);
      }
      verified++;
      if (apply) {
        await logs.deleteMany({ eventId: event._id });
        await attendees.deleteMany({ eventId: event._id });
        await tickets.deleteMany({ eventId: event._id });
        await events.deleteOne({ _id: event._id, name: 'Review Event Slug' });
      }
    }
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', verifiedFixtureEvents: verified }));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
