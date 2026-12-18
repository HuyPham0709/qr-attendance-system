// server/src/controllers/qr.controller.js
const QRCode = require('qrcode');
const mongoose = require('mongoose');
const Attendee = require('../models/Attendee.model');
const Event = require('../models/Event.model');
const { generateQRToken } = require('../services/qrEngine.service');
const { ensureEventAccess } = require('../middlewares/auth.middleware');

/**
 * GET /api/attendees/:id/qr?format=png|svg|dataurl
 *
 * Trả ảnh QR của 1 attendee.
 *
 * Quy tắc chọn token để render:
 * - Event KHÔNG bật rotating QR (settings.qrTokenTTLMinutes = 0):
 *   dùng attendee.qrCode đã lưu sẵn trong DB (sinh 1 lần lúc tạo attendee,
 *   xem hook pre-validate trong Attendee.model.js) — ảnh QR luôn giống
 *   nhau qua các lần gọi, khớp với mã đã gửi email lúc đăng ký.
 * - Event CÓ bật rotating QR (settings.qrTokenTTLMinutes > 0):
 *   sinh token MỚI mỗi lần gọi endpoint này (không ghi lại vào DB), vì
 *   mục đích của rotating QR là ảnh đổi liên tục chống chụp màn hình
 *   chia sẻ — client (app hiển thị QR cho người dùng tự quét) phải tự
 *   gọi lại endpoint này định kỳ để lấy ảnh mới.
 */
async function getAttendeeQr(req, res) {
  try {
    const { id } = req.params;
    const format = (req.query.format || 'png').toLowerCase();

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'attendeeId không hợp lệ' });
    }

    // qrSecret là select:false trong schema, phải xin rõ mới lấy được
    const attendee = await Attendee.findById(id).select('+qrSecret');
    if (!attendee) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy attendee' });
    }
    if (attendee.status === 'cancelled') {
      return res.status(409).json({ success: false, message: 'Vé đã hủy, không thể lấy QR' });
    }

    // ĐÃ VÁ: route này trước đây chỉ check role (authorize), không check
    // attendee có thuộc event/tổ chức mà req.user được phép động tới hay
    // không — nghĩa là 1 scanner_staff/organizer có thể xem QR của BẤT KỲ
    // attendee nào trong hệ thống chỉ cần biết id. Áp cùng rule
    // ensureEventAccess() đã dùng cho /api/checkin/scan, /manual, /sync.
    if (!(await ensureEventAccess(req.user, attendee.eventId))) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xem QR của attendee này' });
    }

    const event = await Event.findById(attendee.eventId).select('settings');
    if (!event) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy event của attendee này' });
    }

    const ttlMinutes = event.settings?.qrTokenTTLMinutes || 0;
    const isRotating = ttlMinutes > 0;

    let token;

    if (isRotating) {
      // Rotating QR: luôn sinh mới, không đụng DB
      token = generateQRToken({
        attendeeId: attendee._id.toString(),
        eventId: attendee.eventId.toString(),
        qrSecret: attendee.qrSecret,
        version: attendee.qrVersion,
        ttlMinutes
      });
    } else {
      // Non-rotating: dùng token đã lưu sẵn; nếu vì lý do gì đó chưa có
      // (vd data cũ tạo trước khi có hook, hoặc insertMany bỏ qua hook)
      // thì sinh bù và lưu lại 1 lần.
      token = attendee.qrCode;
      if (!token) {
        token = generateQRToken({
          attendeeId: attendee._id.toString(),
          eventId: attendee.eventId.toString(),
          qrSecret: attendee.qrSecret,
          version: attendee.qrVersion,
          ttlMinutes: 0
        });
        attendee.qrCode = token;
        await attendee.save();
      }
    }

    if (format === 'dataurl') {
      const dataUrl = await QRCode.toDataURL(token, { margin: 1, width: 320 });
      return res.json({ success: true, data: { dataUrl } });
    }

    if (format === 'svg') {
      const svg = await QRCode.toString(token, { type: 'svg', margin: 1, width: 320 });
      res.set('Content-Type', 'image/svg+xml');
      return res.send(svg);
    }

    // Mặc định: PNG
    const pngBuffer = await QRCode.toBuffer(token, { type: 'png', margin: 1, width: 320 });
    res.set('Content-Type', 'image/png');
    return res.send(pngBuffer);
  } catch (error) {
    console.error('Lỗi khi lấy QR attendee:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * POST /api/attendees/:id/qr/revoke
 *
 * Vô hiệu QR cũ (mọi bản đã in/gửi email trước đó) và phát hành lại QR mới
 * cho cùng attendee. Dùng khi: người tham dự báo mất/lộ vé, đổi vé, hoặc
 * ban tổ chức nghi ngờ ảnh QR đã bị chia sẻ.
 *
 * Cơ chế: tăng qrVersion lên 1. Vì verifyQRToken() so sánh version nằm
 * trong token với qrVersion hiện tại trong DB (xem checkin.service.js),
 * bất kỳ QR nào mang version cũ sẽ verify ra reason 'revoked' ngay cả khi
 * chữ ký HMAC của nó vẫn đúng toán học — không cần đổi qrSecret, không
 * cần blacklist token cũ ở đâu cả, chỉ 1 phép so sánh số nguyên.
 *
 * qrVersion và qrCode phải được ghi trong CÙNG một update với điều kiện
 * qrVersion cũ. Nếu thao tác đồng thời thắng trước, đọc phiên bản mới rồi
 * tạo lại token. Không cần khóa Redis cho một document MongoDB.
 */
async function revokeAttendeeQr(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'attendeeId không hợp lệ' });
    }

    // ĐÃ VÁ: check quyền TRƯỚC khi $inc qrVersion — trước đây route này
    // chỉ check role (organizer/super_admin), không check attendee có
    // thuộc event/tổ chức của req.user hay không, nên 1 Organizer có thể
    // revoke QR (vô hiệu vé) của attendee thuộc tổ chức KHÁC. Đọc trước
    // eventId (không select qrSecret ở bước đọc này) rồi mới thực hiện
    // $inc atomic như cũ.
    const existing = await Attendee.findById(id).select('eventId');
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy attendee' });
    }
    if (!(await ensureEventAccess(req.user, existing.eventId))) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thu hồi QR của attendee này' });
    }

    for (let attempt = 0; attempt < 8; attempt++) {
      const current = await Attendee.findById(id).select('+qrSecret');
      if (!current) return res.status(404).json({ success: false, message: 'Không tìm thấy attendee' });
      if (current.status === 'cancelled') return res.status(409).json({ success: false, message: 'Vé đã hủy' });
      const oldVersion = current.qrVersion || 1;
      const newQrCode = generateQRToken({
        attendeeId: current._id.toString(),
        eventId: current.eventId.toString(),
        qrSecret: current.qrSecret,
        version: oldVersion + 1,
        ttlMinutes: 0
      });
      const updated = await Attendee.findOneAndUpdate(
        { _id: id, status: { $ne: 'cancelled' }, qrVersion: oldVersion === 1 ? { $in: [null, 1] } : oldVersion },
        { $inc: { qrVersion: 1 }, $set: { qrCode: newQrCode } },
        { returnDocument: 'after' }
      );
      if (updated) {
        return res.json({
          success: true,
          message: 'Đã thu hồi QR cũ và phát hành QR mới.',
          data: { attendeeId: updated._id, qrVersion: updated.qrVersion }
        });
      }
    }
    return res.status(409).json({ success: false, message: 'Có nhiều thao tác thu hồi đồng thời. Vui lòng thử lại.' });
  } catch (error) {
    console.error('Lỗi khi revoke QR attendee:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

module.exports = { getAttendeeQr, revokeAttendeeQr };
