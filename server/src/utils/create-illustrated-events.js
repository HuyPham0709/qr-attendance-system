// Additive and idempotent. Creates event drafts with real project-owned imagery.
// Run from server/: node src/utils/create-illustrated-events.js --apply
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const Organization = require('../models/Organization.model');
const Event = require('../models/Event.model');
const TicketType = require('../models/TicketType.model');

const assetRoot = path.resolve(__dirname, '../../../client-atten/public');
const definitions = [
  {
    name: 'Workshop AI Ứng Dụng 2026',
    slug: 'workshop-ai-ung-dung-2026',
    description: 'Workshop thực hành về ứng dụng AI trong phát triển sản phẩm. Nội dung và lịch chính thức sẽ được ban tổ chức cập nhật trước khi mở đăng ký.',
    banner: '/assets/events/ai-workshop-2026.png',
    gallery: ['/assets/events/ai-workshop-2026.png'],
    tags: ['AI', 'Workshop', 'Công nghệ'],
    startAt: new Date('2026-10-10T02:00:00.000Z'),
    endAt: new Date('2026-10-10T05:00:00.000Z')
  },
  {
    name: 'Diễn Đàn Sản Phẩm Số 2026',
    slug: 'dien-dan-san-pham-so-2026',
    description: 'Buổi chia sẻ và kết nối cộng đồng về thiết kế, phát triển sản phẩm số. Nội dung và lịch chính thức sẽ được ban tổ chức cập nhật trước khi mở đăng ký.',
    banner: '/assets/events/digital-product-forum-2026.png',
    gallery: ['/assets/events/digital-product-forum-2026.png'],
    tags: ['Sản phẩm số', 'Cộng đồng', 'Công nghệ'],
    startAt: new Date('2026-10-17T02:00:00.000Z'),
    endAt: new Date('2026-10-17T05:00:00.000Z')
  }
];

async function main() {
  const apply = process.argv.includes('--apply');
  for (const event of definitions) {
    const filename = path.join(assetRoot, event.banner.replace(/^\//, ''));
    if (!fs.existsSync(filename) || fs.statSync(filename).size < 100000) {
      throw new Error(`Ảnh banner không tồn tại hoặc quá nhỏ: ${filename}`);
    }
  }

  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    const organizations = await Organization.find({}).select('_id name').lean();
    if (organizations.length !== 1) {
      throw new Error(`Cần chọn tổ chức rõ ràng trước khi tạo event (hiện có ${organizations.length}).`);
    }
    for (const data of definitions) {
      const existing = await Event.findOne({ organizationId: organizations[0]._id, slug: data.slug });
      if (existing) {
        console.log(`Đã có: ${existing.name} (${existing._id})`);
        continue;
      }
      console.log(`${apply ? 'Tạo' : 'Sẽ tạo'}: ${data.name} — ${data.banner}`);
      if (!apply) continue;
      const event = await Event.create({
        ...data,
        organizationId: organizations[0]._id,
        status: 'draft',
        location: { address: 'Địa điểm sẽ cập nhật' },
        organizerInfo: { name: organizations[0].name },
        settings: { requireGeoFence: false, allowMultipleCheckIn: false, qrTokenTTLMinutes: 0, checkInWindowMinutes: 60 },
        gates: [{ name: 'Cổng chính', code: `GATE-${data.slug.toUpperCase()}` }]
      });
      await TicketType.create({ eventId: event._id, name: 'Vé tham dự', isActive: true, price: 0, quantityLimit: 100 });
      console.log(`Đã tạo draft ${event._id}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
