const { z } = require('zod');

const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, 'Thiếu tên tổ chức'),
  slug: z.string().trim().min(1, 'Thiếu slug'),
  plan: z.enum(['free', 'pro', 'enterprise']).default('free'),
  status: z.enum(['active', 'pending', 'locked']).default('active'),
  isActive: z.boolean().optional(),
  ownerEmail: z.string().trim().email('Email không hợp lệ').optional()
});

const updateOrganizationSchema = createOrganizationSchema.partial().omit({ slug: true }).extend({
  ownerEmail: z.union([z.string().trim().email('Email không hợp lệ'), z.literal('')]).optional()
});

module.exports = { createOrganizationSchema, updateOrganizationSchema };
