const mongoose = require('mongoose');

const registrationChallengeSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  ticketTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'TicketType', required: true },
  fullName: { type: String, required: true },
  email: { type: String, required: true, lowercase: true },
  phone: String,
  customFields: mongoose.Schema.Types.Mixed,
  codeHash: { type: String, required: true, select: false },
  cooldownKey: { type: String, select: false },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  usedAt: Date
}, { timestamps: true });

registrationChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
registrationChallengeSchema.index({ eventId: 1, email: 1, createdAt: -1 });
registrationChallengeSchema.index({ cooldownKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('RegistrationChallenge', registrationChallengeSchema);
