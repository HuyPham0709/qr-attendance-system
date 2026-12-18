const mongoose = require('mongoose');
const { supportsMongoTransactions } = require('../utils/mongoTransaction');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(
      process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/qr_attendance'
    );
    console.log(`✅ Kết nối MongoDB thành công: ${conn.connection.host}`);
    if (process.env.NODE_ENV === 'production' && !supportsMongoTransactions()) {
      throw new Error('MongoDB production phải chạy replica set hoặc sharded cluster để hỗ trợ giao dịch đa bản ghi.');
    }
  } catch (error) {
    console.error(`❌ Lỗi kết nối MongoDB: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
