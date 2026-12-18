const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { testOrganization, cleanupTestOrganizations } = require('../testHelpers/organizations');
const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');
const { listTicketTypes, getTicketTypeById } = require('./ticketType.controller');

function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test('ticket list and detail never reveal draft or foreign organization tickets', async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qr_attendance_test_ticket_visibility' });
  const ownOrg = new mongoose.Types.ObjectId();
  const foreignOrg = new mongoose.Types.ObjectId();
  const events = [];
  try {
    await testOrganization(ownOrg); await testOrganization(foreignOrg);
    for (const [name, organizationId, status] of [['Public', ownOrg, 'published'], ['Draft', ownOrg, 'draft'], ['Foreign', foreignOrg, 'published']]) {
      events.push(await Event.create({ organizationId, reviewStatus: status === 'draft' ? 'draft' : 'approved', name: `${name} test`, status, startAt: new Date(Date.now() + 3600000), endAt: new Date(Date.now() + 7200000) }));
    }
    const tickets = await TicketType.insertMany(events.map(event => ({ eventId: event._id, name: `${event.name} ticket`, price: 0 })));
    const publicList = response();
    await listTicketTypes({ query: {} }, publicList, error => { throw error; });
    assert.deepEqual(new Set(publicList.body.data.data.map(item => item.name)), new Set([tickets[0].name, tickets[2].name]));
    const hiddenDetail = response();
    await getTicketTypeById({ params: { id: String(tickets[1]._id) } }, hiddenDetail, error => { throw error; });
    assert.equal(hiddenDetail.statusCode, 404);
    const organizerList = response();
    await listTicketTypes({ query: {}, user: { role: 'organizer', organizationId: String(ownOrg) } }, organizerList, error => { throw error; });
    assert.deepEqual(new Set(organizerList.body.data.data.map(item => String(item.eventId._id))), new Set([String(events[0]._id), String(events[1]._id)]));
    const foreignList = response();
    await listTicketTypes({ query: { eventId: String(events[2]._id) }, user: { role: 'organizer', organizationId: String(ownOrg) } }, foreignList, error => { throw error; });
    assert.equal(foreignList.statusCode, 403);
  } finally {
    await TicketType.deleteMany({ eventId: { $in: events.map(event => event._id) } });
    await Event.deleteMany({ _id: { $in: events.map(event => event._id) } });
    await cleanupTestOrganizations();
    await mongoose.disconnect();
  }
});
