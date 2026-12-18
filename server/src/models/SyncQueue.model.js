// server/src/models/SyncQueue.model.js
const mongoose = require('mongoose');

const syncQueueSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
  ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // ID do thiết bị tạo trước khi gửi. Đây là idempotency key: nếu client
  // mất phản hồi và gửi lại, server trả kết quả cũ thay vì check-in lần hai.
  clientScanId: { type: String, trim: true },
  token: { type: String, required: true }, // QR token quét được lúc offline
  gate: String,
  deviceId: String,
  geo: { lat: Number, lng: Number },
  clientTimestamp: Date,
  serverReceivedAt: { type: Date, default: Date.now },
  processedAt: Date,
  status: {
    type: String,
    enum: ['pending', 'processing', 'processed', 'rejected', 'retryable', 'dead_letter'],
    default: 'pending',
    index: true
  },
  attemptCount: { type: Number, default: 0 },
  lastErrorCode: String,
  nextRetryAt: Date,
  leaseUntil: Date,
  leaseId: String,
  outcome: String,
  resultMessage: String,
  processResult: String,
  createdAt: { type: Date, default: Date.now }
});

syncQueueSchema.index({ eventId: 1, status: 1, createdAt: 1 });
syncQueueSchema.index({ clientScanId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('SyncQueue', syncQueueSchema);
