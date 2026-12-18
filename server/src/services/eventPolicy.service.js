const Organization = require('../models/Organization.model');

const PUBLIC_STATUSES = ['published', 'ongoing'];

async function publicEventFilter({ includeEnded = false } = {}) {
  const organizationIds = await Organization.find({ status: 'active', isActive: { $ne: false } }).distinct('_id');
  return {
    organizationId: { $in: organizationIds },
    reviewStatus: 'approved',
    status: { $in: includeEnded ? [...PUBLIC_STATUSES, 'completed'] : PUBLIC_STATUSES },
    ...(!includeEnded ? { endAt: { $gt: new Date() } } : {})
  };
}

async function organizationIsActive(organizationId, session = null) {
  return Boolean(await Organization.exists({ _id: organizationId, status: 'active', isActive: { $ne: false } }).session(session));
}

function bookingEventFilter(now = new Date()) {
  return { reviewStatus: 'approved', status: { $in: PUBLIC_STATUSES }, endAt: { $gt: now } };
}

// Khung giờ check-in thực tế: ưu tiên giờ ghi đè (checkInOpensAt/ClosesAt), nếu không có thì
// mở trước startAt `checkInWindowMinutes` phút và đóng lúc endAt.
function checkInWindow(event) {
  const s = event.settings || {};
  const start = +new Date(event.startAt);
  const end = +new Date(event.endAt);
  const windowMs = (s.checkInWindowMinutes ?? 60) * 60000;
  const opens = s.checkInOpensAt ? +new Date(s.checkInOpensAt) : start - windowMs;
  const closes = s.checkInClosesAt ? +new Date(s.checkInClosesAt) : end;
  return { opens, closes };
}

// Bộ lọc dùng cho atomic update lúc check-in. Tính khung giờ ngay trên document trong DB
// (không dùng bản event đã load trước đó) nên không bị lệch nếu admin vừa đổi giờ.
const ignoreTimeWindow = () => process.env.CHECKIN_IGNORE_TIME_WINDOW === 'true' && process.env.NODE_ENV !== 'production';

function checkInEventFilter(event, now = Date.now()) {
  const at = new Date(now);
  const base = { reviewStatus: 'approved', status: { $in: PUBLIC_STATUSES } };
  if (ignoreTimeWindow()) return base;
  return {
    ...base,
    $expr: {
      $and: [
        { $gte: [at, { $ifNull: ['$settings.checkInOpensAt', { $subtract: ['$startAt', { $multiply: [{ $ifNull: ['$settings.checkInWindowMinutes', 60] }, 60000] }] }] }] },
        { $lt: [at, { $ifNull: ['$settings.checkInClosesAt', '$endAt'] }] }
      ]
    }
  };
}

function checkInPolicyError(event, now = Date.now()) {
  if (!event || event.status === 'cancelled') return 'Sự kiện không tồn tại hoặc đã bị hủy.';
  if (event.reviewStatus !== 'approved' || !PUBLIC_STATUSES.includes(event.status)) return 'Sự kiện chưa được duyệt hoặc đã đóng điểm danh.';
  const start = +new Date(event.startAt);
  const end = +new Date(event.endAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Thời gian sự kiện không hợp lệ.';

  // CHỈ DÙNG KHI TEST LOCAL: đặt CHECKIN_IGNORE_TIME_WINDOW=true trong .env để bỏ qua khung giờ.
  // Tự động vô hiệu khi NODE_ENV=production.
  if (ignoreTimeWindow()) return null;

  const { opens, closes } = checkInWindow(event);
  const fmt = (t) => new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  if (now < opens) return `Chưa đến giờ mở cổng. Cổng mở lúc ${fmt(opens)}.`;
  if (now >= closes) return `Cổng check-in đã đóng lúc ${fmt(closes)}.`;
  return null;
}

function publicEvent(event) {
  const { reviewHistory, submittedBy, reviewedBy, reviewReason, cancelledBy, stats, ...safe } = event;
  return safe;
}

module.exports = { checkInWindow, PUBLIC_STATUSES, publicEventFilter, organizationIsActive, bookingEventFilter, checkInEventFilter, checkInPolicyError, publicEvent };
