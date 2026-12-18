// server/src/validators/ticketType.validator.js
//
// Zod schema cho TicketType CRUD operations

const { z } = require('zod');

const createTicketTypeSchema = z.object({
  eventId: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, 'eventId phải là MongoDB ObjectId hợp lệ (24 ký tự hex)'),
  name: z.string().trim().min(1, 'Tên loại vé không được để trống'),
  quantityLimit: z.number().int().positive('Số lượng tối đa phải > 0').nullable().optional(),
  price: z.number().refine(value => value === 0, 'Hiện chỉ hỗ trợ vé miễn phí; chưa tích hợp thanh toán').optional(),
  description: z.string().trim().optional(),
  perks: z.array(z.string().trim()).optional(),
  allowedSessions: z.array(z.string()).optional()
});

// Update schema: mọi field optional trừ eventId (không cho sửa)
const updateTicketTypeSchema = createTicketTypeSchema.omit({ eventId: true }).partial();

module.exports = { createTicketTypeSchema, updateTicketTypeSchema };
