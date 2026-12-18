
const { z } = require('zod');

const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'ID không hợp lệ (phải là MongoDB ObjectId 24 ký tự hex)');

// --- PUBLIC ---

const registrationCodeRequestSchema = z.object({
  eventId: objectId,
  ticketTypeId: objectId,
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự').max(120),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(160),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+()\-.\s]{8,20}$/, 'Số điện thoại không hợp lệ')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  // Khớp field `customFields: Mixed` trong Attendee.model.js (mục 5.5 spec).
  // Giới hạn rõ 2 key biết trước (tshirtSize, organization) thay vì
  // z.any() tự do — tránh client nhét field tuỳ ý vào Mixed không kiểm
  // soát được. Nếu sau này cần thêm field tuỳ biến theo event, nới lỏng
  // ở đây và validate độ dài/kiểu cho từng key mới.
  customFields: z
    .object({
      tshirtSize: z.enum(['XS', 'S', 'M', 'L', 'XL', 'XXL']).optional(),
      organization: z.string().trim().max(160).optional()
    })
    .partial()
    .optional()
});

const registerAttendeeSchema = z.object({
  challengeId: objectId,
  verificationCode: z.string().regex(/^[0-9]{6}$/, 'Mã xác minh phải có 6 chữ số')
});

const lookupTicketsSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(160),
  ticketCode: z.string().trim().toUpperCase().regex(/^([A-Z0-9]{6,16}|[A-F0-9]{24})$/, 'Mã vé không hợp lệ'),
  // Không bắt buộc: cho phép tra cứu vé ở TẤT CẢ sự kiện đăng ký bằng
  // email này, hoặc thu hẹp về 1 sự kiện cụ thể nếu người dùng vào từ
  // trang sự kiện đó.
  eventId: objectId.optional()
});

const resendQrEmailSchema = z.object({
  attendeeId: objectId,
  ticketCode: z.string().trim().toUpperCase().regex(/^([A-Z0-9]{6,16}|[A-F0-9]{24})$/, 'Mã vé không hợp lệ')
});

// --- ADMIN ---

const createAttendeeSchema = z.object({
  eventId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'eventId không hợp lệ'),
  ticketTypeId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'ticketTypeId không hợp lệ'),
  fullName: z.string().trim().min(1, 'Thiếu họ tên'),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  phone: z.string().trim().optional(),
  // Trạng thái check-in phải đi qua endpoint ghi log, không được tạo trực tiếp.
  status: z.literal('registered').default('registered'),
  customFields: z.any().optional()
});

// Identity fields only. Ticket assignment and check-in status have their own
// quota/audit flows and must never be changed by a generic PATCH.
const updateAttendeeSchema = createAttendeeSchema.pick({
  fullName: true, email: true, phone: true, customFields: true
}).partial().strict();

module.exports = {
  registrationCodeRequestSchema,
  registerAttendeeSchema,
  lookupTicketsSchema,
  resendQrEmailSchema,
  createAttendeeSchema,
  updateAttendeeSchema
};
