// server/src/routes/event.routes.js
//
// Router cho Event CRUD

const express = require('express');
const { authenticate, optionalAuthenticate, authorize } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { createEventSchema, updateEventSchema } = require('../validators/event.validator');
const {
  createEvent,
  listEvents,
  getEventById,
  updateEventById,
  deleteEventById
} = require('../controllers/event.controller');

const router = express.Router();

// GET /api/events - public, nhưng gắn optionalAuthenticate() để nếu người
// gọi có cookie hợp lệ (Organizer/Super Admin trên admin panel) thì
// controller filter đúng theo organizationId. ĐÃ VÁ: trước đây route này
// không có bước nào gán req.user -> Organizer thấy event của MỌI tổ chức.
router.get('/', optionalAuthenticate, listEvents);

// GET /api/events/:id - public, cùng lý do trên (Organizer xem chi tiết
// event không phải của mình phải bị 403 trong getEventById()).
router.get('/:id', optionalAuthenticate, getEventById);

// POST /api/events - chỉ organizer/super_admin
router.post(
  '/',
  authenticate,
  authorize('organizer'),
  validate(createEventSchema),
  createEvent
);

// PATCH /api/events/:id - chỉ organizer/super_admin
router.patch(
  '/:id',
  authenticate,
  authorize('organizer'),
  validate(updateEventSchema),
  updateEventById
);

// DELETE /api/events/:id - chỉ organizer/super_admin
router.delete(
  '/:id',
  authenticate,
  authorize('organizer'),
  deleteEventById
);

module.exports = router;
