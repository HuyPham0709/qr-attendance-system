// server/src/validators/event.validator.js
//
// Zod schema cho Event CRUD operations

const { z } = require('zod');

const geoSchema = z.object({
  lat: z.number().min(-90).max(90, 'Vĩ độ phải trong khoảng -90 đến 90'),
  lng: z.number().min(-180).max(180, 'Kinh độ phải trong khoảng -180 đến 180')
}).optional();

const locationSchema = z.object({
  address: z.string().trim().optional(),
  geo: geoSchema,
  geoFenceRadiusMeters: z.number().positive().optional()
}).optional();

const settingsSchema = z.object({
  allowMultipleCheckIn: z.boolean().optional(),
  requireGeoFence: z.boolean().optional(),
  qrTokenTTLMinutes: z.number().min(0).optional(),
  checkInWindowMinutes: z.number().positive().optional()
}).optional();

const gateSchema = z.object({
  name: z.string().trim().min(1, 'Tên cổng không được để trống'),
  code: z.string().trim().min(1, 'Mã cổng không được để trống').optional()
});

const agendaItemSchema = z.object({
  time: z.string().trim().optional(),
  title: z.string().trim().min(1, 'Tiêu đề mục lịch trình không được để trống'),
  description: z.string().trim().optional()
});

const httpsMediaUrlSchema = z.string().trim().refine(
  (url) => !url || url.startsWith('/') || /^https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/i.test(url),
  { message: 'Media URL phải là đường dẫn nội bộ (/uploads/...) hoặc URL HTTPS bảo mật (https://...)' }
).optional();

const organizerInfoSchema = z.object({
  name: z.string().trim().optional(),
  logo: httpsMediaUrlSchema,
  description: z.string().trim().optional()
}).optional();

const eventBaseSchema = z.object({
  name: z.string().trim().min(1, 'Tên sự kiện không được để trống'),
  slug: z.string().trim().min(1).optional(),
  description: z.string().trim().optional(),
  banner: httpsMediaUrlSchema,
  videoUrl: httpsMediaUrlSchema,
  gallery: z.array(httpsMediaUrlSchema).optional(),
  highlights: z.array(z.string().trim()).optional(),
  agenda: z.array(agendaItemSchema).optional(),
  organizerInfo: organizerInfoSchema,
  tags: z.array(z.string().trim()).optional(),
  location: locationSchema,
  startAt: z.coerce.date().refine((d) => d > new Date(), 'Thời gian bắt đầu phải là tương lai'),
  endAt: z.coerce.date(),
  status: z.enum(['draft', 'published', 'ongoing', 'completed', 'cancelled']).optional(),
  settings: settingsSchema,
  gates: z.array(gateSchema).max(100).refine(gates => {
    const codes = gates.map(gate => gate.code).filter(Boolean);
    return new Set(codes).size === codes.length;
  }, 'Mã cổng không được trùng trong cùng sự kiện').optional()
});

const createEventSchema = eventBaseSchema.refine(
  (data) => !data.endAt || data.endAt > data.startAt,
  'Thời gian kết thúc phải sau thời gian bắt đầu'
).refine((data) => data.status !== 'cancelled', 'Dùng thao tác Hủy sau khi tạo sự kiện')
  .refine((data) => !data.settings?.requireGeoFence || Boolean(data.location?.geo), 'Geo-fence cần tọa độ sự kiện');

// Update schema: mọi field optional trừ không thể PATCH startAt
const updateEventSchema = eventBaseSchema.partial().omit({ startAt: true }).extend({
  startAt: z.coerce.date().optional()
});

// Chỉnh giờ vận hành check-in (không đổi nội dung đã công bố với khách).
// null = xóa ghi đè, quay về mặc định (startAt - checkInWindowMinutes → endAt).
const checkInWindowSchema = z.object({
  checkInWindowMinutes: z.number().positive().max(60 * 24 * 365).optional(),
  checkInOpensAt: z.coerce.date().nullable().optional(),
  checkInClosesAt: z.coerce.date().nullable().optional()
}).refine(d => d.checkInWindowMinutes !== undefined || d.checkInOpensAt !== undefined || d.checkInClosesAt !== undefined, 'Không có thay đổi nào để lưu')
  .refine(d => !d.checkInOpensAt || !d.checkInClosesAt || d.checkInClosesAt > d.checkInOpensAt, 'Giờ đóng cổng phải sau giờ mở cổng');

const reviewEventSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().trim().max(2000).optional(),
  expectedUpdatedAt: z.coerce.date(),
  expectedVersion: z.number().int().min(0)
}).refine(data => data.decision !== 'rejected' || Boolean(data.reason), 'Từ chối cần ghi lý do');

const eventVersionSchema = z.object({ expectedUpdatedAt: z.coerce.date(), expectedVersion: z.number().int().min(0) });

module.exports = { checkInWindowSchema, createEventSchema, updateEventSchema, reviewEventSchema, eventVersionSchema };
