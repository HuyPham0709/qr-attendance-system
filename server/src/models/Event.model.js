const mongoose = require('mongoose');
const crypto = require('node:crypto');

const eventSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  name: { type: String, required: true },
  slug: { type: String, unique: true },
  description: String,
  banner: String,
  // Video hero cho trang chi tiet public (client-attendee) - optional, event
  // cu khong co field nay van hoat dong binh thuong (FE tu fallback ve banner
  // hoac gradient neu rong). URL video mp4 truc tiep (khong dung link YouTube/
  // Vimeo embed vi FE render bang the <video> thuan, khong dung iframe).
  videoUrl: String,
  // --- Noi dung mo rong cho trang chi tiet/dat ve public (client-attendee) ---
  // Tat ca optional -> event cu (khong co field nay) van hoat dong binh
  // thuong, trang attendee tu an phan section tuong ung neu rong/thieu.
  gallery: { type: [String], default: [] }, // them anh su kien ngoai banner chinh
  highlights: { type: [String], default: [] }, // diem noi bat, hien thi dang the ngan
  agenda: {
    type: [{
      time: String, // vi du "09:00" hoac "09:00 - 09:30"
      title: { type: String, required: true },
      description: String
    }],
    default: []
  },
  organizerInfo: {
    name: String,
    logo: String,
    description: String
  },
  tags: { type: [String], default: [] }, // vi du "Cong nghe", "Mien phi", "Online"
  location: {
    address: String,
    geo: { lat: Number, lng: Number },
    geoFenceRadiusMeters: { type: Number, default: 200 }
  },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  status: { type: String, enum: ['draft', 'published', 'ongoing', 'completed', 'cancelled'], default: 'draft' },
  reviewStatus: { type: String, enum: ['draft', 'pending', 'approved', 'rejected'], default: 'draft', index: true },
  submittedAt: Date,
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewReason: String,
  reviewHistory: [{
    action: { type: String, enum: ['submitted', 'approved', 'rejected', 'withdrawn'], required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, required: true },
    reason: String
  }],
  cancelledAt: Date,
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  settings: {
    allowMultipleCheckIn: { type: Boolean, default: false },
    requireGeoFence: { type: Boolean, default: false },
    qrTokenTTLMinutes: { type: Number, default: 0 },
    checkInWindowMinutes: { type: Number, default: 60 },
    // Ghi đè giờ mở/đóng cổng check-in (tùy chọn). null = dùng startAt - window / endAt.
    checkInOpensAt: { type: Date, default: null },
    checkInClosesAt: { type: Date, default: null }
  },
  gates: [{
    name: String,
    code: { type: String, unique: true, sparse: true }
  }],
  stats: {
    totalRegistered: { type: Number, default: 0 },
    totalCheckedIn: { type: Number, default: 0 }
  }
}, { timestamps: true });

// MongoDB unique index considers missing slug as null. Always assign a slug
// before insert so creating multiple events through the admin form succeeds.
eventSchema.pre('validate', function () {
  if (!this.slug) {
    const base = (this.name || 'event').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event';
    this.slug = `${base}-${crypto.randomBytes(6).toString('hex')}`;
  }
});

eventSchema.index({ organizationId: 1, startAt: -1 });
eventSchema.index({ reviewStatus: 1, status: 1, endAt: 1 });

module.exports = mongoose.model('Event', eventSchema);
