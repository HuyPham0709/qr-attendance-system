// server/src/middlewares/auth.middleware.js
//
// authenticate: đọc access token từ cookie httpOnly (ACCESS_COOKIE trong
// cookie.util.js), verify chữ ký + hạn dùng qua token.util.js, gắn
// req.user = { id, role, organizationId }.
//
// authorize(...roles): dùng SAU authenticate, chặn nếu req.user.role
// không nằm trong danh sách role cho phép. Đúng với comment TODO đã có
// sẵn trong attendee.routes.js:
//   authorize('scanner_staff', 'organizer', 'super_admin')

const { verifyAccessToken } = require('../utils/token.util');
const { ACCESS_COOKIE } = require('../utils/cookie.util');
const { fail } = require('../utils/apiResponse');
const User = require('../models/User.model');
const Event = require('../models/Event.model');
const { organizationAllowsUser } = require('../services/organizationAccess.service');

async function authenticate(req, res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];

  if (!token) {
    return fail(res, 401, 'Chưa đăng nhập', 'UNAUTHENTICATED');
  }

  try {
    const payload = verifyAccessToken(token);
    if (payload.purpose || !payload.sub) return fail(res, 401, 'Sai loại phiên đăng nhập', 'INVALID_ACCESS_TOKEN');
    const user = await User.findById(payload.sub).select('role organizationId isActive').lean();
    if (!user || user.isActive === false) return fail(res, 401, 'Tài khoản đã bị vô hiệu hóa', 'ACCOUNT_DISABLED');
    if (!(await organizationAllowsUser(user))) return fail(res, 403, 'Tổ chức chưa được duyệt hoặc đã bị khóa', 'ORGANIZATION_DISABLED');
    req.user = { id: String(user._id), role: user.role, organizationId: user.organizationId || null };
    return next();
  } catch (error) {
    if (error.name !== 'JsonWebTokenError' && error.name !== 'TokenExpiredError' && error.name !== 'NotBeforeError') return next(error);
    // Hết hạn hoặc chữ ký sai đều trả chung 1 lỗi — client thấy 401 thì
    // tự gọi /api/auth/refresh, không cần phân biệt lý do cụ thể.
    return fail(res, 401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn', 'INVALID_ACCESS_TOKEN');
  }
}

/**
 * MỚI: dùng cho route vừa phải PUBLIC (client-attendee không có cookie
 * vẫn gọi được) vừa cần biết "nếu người gọi có đăng nhập thì là ai" để
 * filter đúng quyền (vd GET /api/events, GET /api/ticket-types — Organizer
 * gọi các route này để quản lý event/vé CỦA MÌNH, nhưng route lại không
 * thể gắn authenticate() bắt buộc vì client-attendee công khai cũng gọi
 * chung endpoint không có cookie).
 *
 * ĐÃ VÁ: 2 route trên trước đây hoàn toàn không gắn authenticate() lẫn
 * middleware tương đương -> req.user luôn undefined dù request có kèm
 * cookie hợp lệ của Organizer đang đăng nhập -> mọi nhánh
 * "if (req.user.role === 'organizer') filter theo organizationId" trong
 * controller không bao giờ chạy -> Organizer nhìn thấy dữ liệu (event,
 * ticket type) của MỌI tổ chức thay vì chỉ tổ chức mình, ngay trên chính
 * admin panel của họ.
 *
 * Khác authenticate(): không có cookie/token sai -> vẫn next() bình
 * thường (coi như khách vãng lai), KHÔNG trả 401.
 */
async function optionalAuthenticate(req, res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return next();

  try {
    const payload = verifyAccessToken(token);
    if (payload.purpose || !payload.sub) return next();
    const user = await User.findById(payload.sub).select('role organizationId isActive').lean();
    if (user && await organizationAllowsUser(user)) req.user = { id: String(user._id), role: user.role, organizationId: user.organizationId || null };
  } catch (error) {
    if (error.name !== 'JsonWebTokenError' && error.name !== 'TokenExpiredError' && error.name !== 'NotBeforeError') return next(error);
    // Token hết hạn/sai chữ ký ở 1 route public -> bỏ qua, coi như khách
    // vãng lai thay vì chặn hẳn (route này còn phục vụ cả người không
    // đăng nhập).
  }

  return next();
}

/**
 * @param  {...string} allowedRoles - vd 'super_admin', 'organizer', 'scanner_staff'
 */
function authorize(...allowedRoles) {
  return function authorizeMiddleware(req, res, next) {
    if (!req.user) {
      // Phòng hờ nếu lỡ gắn authorize() mà quên authenticate() trước đó.
      return fail(res, 401, 'Chưa đăng nhập', 'UNAUTHENTICATED');
    }

    if (!allowedRoles.includes(req.user.role)) {
      return fail(res, 403, 'Bạn không có quyền thực hiện thao tác này', 'FORBIDDEN');
    }

    return next();
  };
}

/**
 * Mục 1.3 spec: Scanner Staff "chỉ thấy sự kiện được Organizer gán".
 * authorize() ở trên chỉ check ROLE, không check scanner_staff có thực sự
 * được gán vào ĐÚNG event đang thao tác hay không — hàm này bù chỗ đó.
 *
 * Đọc `assignedEvents` trực tiếp từ DB (không đọc từ req.user/JWT payload)
 * vì access token thường sống vài phút-vài giờ; nếu Organizer gỡ gán 1
 * scanner_staff khỏi event giữa lúc token còn hạn, token cũ vẫn phải mất
 * quyền ngay ở lượt quét tiếp theo — không thể chờ token hết hạn mới hết
 * quyền.
 *
 * ĐÃ VÁ: trước đây super_admin VÀ organizer đều return true vô điều kiện,
 * nghĩa là 1 Organizer biết/đoán được token QR hoặc attendeeId của tổ
 * chức KHÁC vẫn check-in/sync được cho event của tổ chức đó — vì đây là
 * hành động GHI dữ liệu (không chỉ đọc), rủi ro cao hơn hẳn các endpoint
 * list/get đã được filter theo organizationId. Giờ organizer bị giới hạn
 * đúng theo event.organizationId === user.organizationId, cùng rule đã
 * áp dụng cho event/attendee/ticketType/announcement/report/checkinLog.
 * super_admin vẫn full quyền theo đúng mục 1.1 (xử lý sự cố toàn hệ thống).
 *
 * @param {{id: string, role: string, organizationId?: string}} user - req.user
 * @param {string} eventId - eventId THẬT lấy từ DB (vd attendee.eventId),
 *   không dùng eventId decode thô chưa verify chữ ký, để tránh bị giả
 *   mạo qua token.
 * @returns {Promise<boolean>}
 */
async function ensureEventAccess(user, eventId) {
  if (!user || !eventId) return false;

  if (user.role === 'super_admin') {
    return true;
  }

  if (user.role === 'organizer') {
    if (!user.organizationId) return false;
    const event = await Event.findById(eventId).select('organizationId').lean();
    if (!event) return false;
    return String(event.organizationId) === String(user.organizationId);
  }

  if (user.role === 'scanner_staff') {
    const dbUser = await User.findById(user.id).select('assignedEvents organizationId isActive').lean();
    const event = await Event.findById(eventId).select('organizationId').lean();
    if (!dbUser || dbUser.isActive === false || !event || String(event.organizationId) !== String(dbUser.organizationId)) return false;
    return dbUser.assignedEvents.some((assignedId) => String(assignedId) === String(eventId));
  }

  return false;
}

module.exports = { authenticate, optionalAuthenticate, authorize, ensureEventAccess };
