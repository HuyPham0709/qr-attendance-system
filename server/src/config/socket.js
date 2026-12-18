// server/src/config/socket.js
//
// Khởi tạo Socket.io — in-memory adapter mặc định của thư viện, KHÔNG
// gắn Redis adapter, đúng tinh thần mục 2.2.B/3 spec: "chạy trên chính
// Node.js instance, không cần Redis vì hệ thống chạy 1 instance duy
// nhất". Nếu sau này scale ra nhiều instance, đây là chỗ duy nhất cần
// đổi (gắn @socket.io/redis-adapter), không phải sửa nơi gọi emit.
//
// Instance `io` được lưu module-level để mọi nơi khác (vd
// checkin.controller.js) lấy lại qua getIO() mà không cần truyền io qua
// req/res hoặc import vòng lặp ngược lại server.js.

const { Server } = require('socket.io');
const { registerSocketHandlers } = require('../sockets');
const User = require('../models/User.model');
const { ensureEventAccess } = require('../middlewares/auth.middleware');
const { organizationAllowsUser } = require('../services/organizationAccess.service');

let io = null;

// ĐÃ VÁ: cùng bug CORS đã note trong app.js — code cũ đọc thẳng
// process.env.CLIENT_ORIGIN, nhưng .env thực tế chỉ định nghĩa
// CLIENT_ADMIN_ORIGIN / CLIENT_SCANNER_ORIGIN / CLIENT_ATTENDEE_ORIGIN,
// nên CLIENT_ORIGIN luôn undefined. Với Socket.io, origin undefined
// nghĩa là KHÔNG set Access-Control-Allow-Origin cho origin nào cả (khác
// hành vi cors() của Express khi origin là hàm callback) -> mọi kết nối
// polling/websocket từ trình duyệt đều bị chặn bởi CORS, dù REST API
// (app.js) đã whitelist đúng. Xây lại đúng 1 danh sách allowedOrigins
// dùng chung logic với app.js (đọc nhiều biến env, hỗ trợ CLIENT_ORIGIN
// dạng nhiều origin cách nhau dấu phẩy) thay vì đọc mỗi CLIENT_ORIGIN.
function getAllowedOrigins() {
  return [
    process.env.CLIENT_ADMIN_ORIGIN,
    process.env.CLIENT_SCANNER_ORIGIN,
    process.env.CLIENT_ATTENDEE_ORIGIN,
    ...(process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : [])
  ]
    .map((o) => o && o.trim())
    .filter(Boolean);
}

/**
 * @param {import('http').Server} httpServer
 * @returns {Server}
 */
function initSocket(httpServer) {
  const allowedOrigins = getAllowedOrigins();

  io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        // origin undefined = kết nối không qua trình duyệt (server-to-server,
        // Postman...) hoặc same-origin -> luôn cho qua, giống app.js.
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Socket.io CORS: origin "${origin}" không nằm trong whitelist`));
      },
      credentials: true
    }
  });

  registerSocketHandlers(io);

  return io;
}

/**
 * Lấy lại instance io đã khởi tạo. Controller gọi hàm này để emit —
 * KHÔNG import trực tiếp io từ đây bằng destructure ở top-level module
 * khác, vì lúc file đó được require, initSocket() có thể chưa chạy
 * xong (io vẫn là null) — phải gọi getIO() tại thời điểm emit (runtime),
 * không phải tại thời điểm require (load time).
 *
 * @returns {Server}
 */
function getIO() {
  if (!io) {
    throw new Error('Socket.io chưa được khởi tạo — initSocket(httpServer) phải chạy trước trong server.js.');
  }
  return io;
}

// Recheck authorization at delivery time. A staff assignment, role, or
// account can change after the socket joined a room; stale room membership
// must never continue receiving attendee names and check-in details.
async function emitAuthorizedCheckInUpdate(eventId, payload) {
  if (!io) return;
  const room = `event:${eventId}`;
  const sockets = await io.in(room).fetchSockets();
  await Promise.all(sockets.map(async socket => {
    if (Date.now() >= socket.data.user?.expiresAt) {
      socket.disconnect(true);
      return;
    }
    const dbUser = socket.data.user?.id
      ? await User.findById(socket.data.user.id).select('role organizationId isActive').lean()
      : null;
    const current = dbUser && await organizationAllowsUser(dbUser)
      ? { id: String(dbUser._id), role: dbUser.role, organizationId: dbUser.organizationId }
      : null;
    if (!current || !(await ensureEventAccess(current, eventId))) {
      await socket.leave(room);
      if (!current) socket.disconnect(true);
      return;
    }
    socket.emit('checkin:new', payload);
  }));
}

module.exports = { initSocket, getIO, emitAuthorizedCheckInUpdate };
