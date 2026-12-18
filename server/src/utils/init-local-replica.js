// Used only by the administrator migration script, never by API requests.
const { MongoClient } = require('mongodb');
async function main() {
  const client = new MongoClient('mongodb://127.0.0.1:27017/?directConnection=true', { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const admin = client.db('admin');
    const hello = await admin.command({ hello: 1 });
    if (hello.setName && hello.setName !== 'rsAttendance') throw new Error('Replica set hiện tại khác rsAttendance; giữ nguyên cấu hình.');
    if (!hello.setName) await admin.command({ replSetInitiate: { _id: 'rsAttendance', members: [{ _id: 0, host: '127.0.0.1:27017' }] } });
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      const state = await admin.command({ hello: 1 });
      if (state.setName === 'rsAttendance' && state.isWritablePrimary) {
        console.log('Replica set rsAttendance đã sẵn sàng nhận giao dịch.');
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('Chưa bầu được primary trong 60 giây.');
  } finally { await client.close(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
