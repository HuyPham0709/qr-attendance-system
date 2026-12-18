// Additive, idempotent review data. Never deletes collections or accounts.
require('dotenv').config();
const mongoose = require('mongoose');
const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');
const Attendee = require('../models/Attendee.model');
const CheckInLog = require('../models/CheckInLog.model');

async function main() {
  const apply = process.argv.includes('--apply');
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const events = await Event.find({ status: { $in: ['published', 'ongoing'] } }).sort({ createdAt: -1 });
    for (const event of events) {
      let ticket = await TicketType.findOne({ eventId: event._id, isActive: { $ne: false } });
      console.log(`${event.name}: ${ticket ? 'đã có vé' : 'cần vé miễn phí'}, seed 8 trạng thái mẫu`);
      if (!apply) continue;
      if (!ticket) ticket = await TicketType.create({ eventId: event._id, name: 'Vé tham dự miễn phí', price: 0, quantityLimit: 100 });
      const states = ['registered', 'registered', 'checked_in', 'checked_in', 'cancelled', 'cancelled', 'no_show', 'no_show'];
      const prefix = String(event._id).slice(-6);
      for (let i = 0; i < states.length; i++) {
        const email = `review-${prefix}-${i + 1}@example.test`;
        if (await Attendee.exists({ eventId: event._id, email })) continue;
        const status = states[i];
        const checkInAt = status === 'checked_in' ? new Date() : undefined;
        const attendee = await Attendee.create({
          eventId: event._id, ticketTypeId: ticket._id,
          fullName: `DEMO Kiểm thử ${status} ${i + 1}`,
          email, status,
          checkIn: checkInAt ? { isCheckedIn: true, checkInAt, gate: event.gates[0]?.code || 'DEMO_GATE', method: 'manual', manualReason: 'Dữ liệu mẫu phục vụ kiểm thử giao diện' } : undefined
        });
        await TicketType.updateOne({ _id: ticket._id }, { $inc: { quantitySold: 1 } });
        if (checkInAt) await CheckInLog.create({ eventId: event._id, attendeeId: attendee._id, result: 'success', method: 'manual', gate: event.gates[0]?.code || 'DEMO_GATE', deviceId: 'review-seed', createdAt: checkInAt });
      }
      const totalRegistered = await Attendee.countDocuments({ eventId: event._id });
      const totalCheckedIn = await Attendee.countDocuments({ eventId: event._id, status: 'checked_in' });
      await Event.updateOne({ _id: event._id }, { $set: { 'stats.totalRegistered': totalRegistered, 'stats.totalCheckedIn': totalCheckedIn } });
      console.log(`  sau seed: ${totalRegistered} người, ${totalCheckedIn} đã điểm danh`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 });
