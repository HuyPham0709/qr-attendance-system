// server/src/utils/mongoTransaction.js
const mongoose = require('mongoose');

/**
 * Kiểm tra kết nối hiện tại có hỗ trợ multi-document transactions không.
 * MongoDB Standalone (Single không có setName) sẽ trả false.
 * Replica Set và Sharded Clusters sẽ trả true.
 */
function supportsMongoTransactions() {
  const client = mongoose.connection?.client;
  if (!client) return false;
  const desc = client.topology?.description;
  if (!desc) return false;
  if (desc.type === 'Single' && !desc.setName) {
    return false;
  }
  return true;
}

/**
 * Thực thi callback trong MongoDB transaction nếu deployment hỗ trợ.
 * Nếu là standalone MongoDB (không có replica set), thực thi với session = null.
 * 
 * @param {Function} callback (session) => Promise<any>
 * @returns {Promise<any>}
 */
async function withTransaction(callback) {
  if (!supportsMongoTransactions()) {
    // Môi trường standalone: thực thi không dùng session (tầng caller sẽ dùng compensating rollback)
    return await callback(null);
  }

  let session = null;
  // Once a deployment advertises transactions, a session failure is an
  // infrastructure error. Falling back to separate writes here can commit
  // only part of a check-in without anyone noticing.
  session = await mongoose.startSession();

  try {
    let result;
    await session.withTransaction(async () => {
      result = await callback(session);
    });
    return result;
  } finally {
    if (session) {
      try {
        await session.endSession();
      } catch (_) {}
    }
  }
}

module.exports = { withTransaction, supportsMongoTransactions };
