const mongoose = require('mongoose');

const ticketTypeSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  name: { type: String, required: true },
  isActive: { type: Boolean, default: true, index: true },
  quantityLimit: { type: Number, default: null, min: 1, validate: value => value == null || Number.isSafeInteger(value) },
  // Số vé đã phát ra cho loại vé này (self-registration của Attendee +
  // Organizer tạo thủ công/import đều phải tăng field này). Bắt buộc để
  // enforce quantityLimit theo đúng cơ chế atomic của spec (mục 5.4):
  //   findOneAndUpdate({ _id, $expr: { $lt: ['$quantitySold','$quantityLimit'] } }, { $inc: { quantitySold: 1 } })
  // quantityLimit === null nghĩa là KHÔNG giới hạn -> bỏ qua điều kiện $expr.
  quantitySold: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  price: { type: Number, default: 0, min: 0 },
  // Mo ta ngan + danh sach quyen loi hien thi tren the chon ve o trang
  // dat ve public (client-attendee). Optional, khong anh huong logic cu.
  description: String,
  perks: { type: [String], default: [] },
  allowedSessions: [String]
}, { timestamps: true });

module.exports = mongoose.model('TicketType', ticketTypeSchema);
