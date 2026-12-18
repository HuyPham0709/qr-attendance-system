// Add declared indexes without dropping existing indexes or modifying documents.
require('dotenv').config();
const mongoose = require('mongoose');
const models = [
  require('../models/Organization.model'), require('../models/User.model'), require('../models/Event.model'),
  require('../models/TicketType.model'), require('../models/Attendee.model'), require('../models/CheckInLog.model'),
  require('../models/SyncQueue.model'), require('../models/RefreshToken.model'), require('../models/Announcement.model'),
  require('../models/RegistrationChallenge.model')
];
async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  try {
    for (const model of models) {
      await model.createIndexes();
      console.log(`${model.modelName}: index đã được kiểm tra và bổ sung`);
    }
  } finally { await mongoose.disconnect(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
