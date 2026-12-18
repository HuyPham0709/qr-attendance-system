// server/src/routes/event.routes.js
//
// Router cho Event CRUD

const express = require('express');
const { authenticate, optionalAuthenticate, authorize } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { checkInWindowSchema, createEventSchema, updateEventSchema, reviewEventSchema, eventVersionSchema } = require('../validators/event.validator');
const {
  createEvent,
  listEvents,
  getEventById,
  updateEventById, updateCheckInWindow,
  deleteEventById, submitEvent, withdrawEvent, reviewEvent
} = require('../controllers/event.controller');

const router = express.Router();
router.post('/:id/submit', authenticate, authorize('organizer'), validate(eventVersionSchema), submitEvent);
router.post('/:id/withdraw', authenticate, authorize('organizer'), validate(eventVersionSchema), withdrawEvent);
router.post('/:id/review', authenticate, authorize('super_admin'), validate(reviewEventSchema), reviewEvent);

// GET /api/events - public, nhưng gắn optionalAuthenticate() để nếu người
// gọi có cookie hợp lệ (Organizer/Super Admin trên admin panel) thì
// controller filter đúng theo organizationId. ĐÃ VÁ: trước đây route này
// không có bước nào gán req.user -> Organizer thấy event của MỌI tổ chức.
router.get('/', optionalAuthenticate, listEvents);

// GET /api/events/:id - public, cùng lý do trên (Organizer xem chi tiết
// event không phải của mình phải bị 403 trong getEventById()).
router.get('/:id', optionalAuthenticate, getEventById);

// Chỉnh giờ mở/đóng cổng check-in: thao tác vận hành, được phép cả khi đã duyệt / đã phát vé.
router.patch('/:id/checkin-window', authenticate, authorize('organizer', 'super_admin'), validate(checkInWindowSchema), updateCheckInWindow);

// Content creation/editing belongs to the organizer; Admin reviews separately.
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

// Admin can also cancel an unsafe event; cancellation preserves tickets and logs.
router.delete(
  '/:id',
  authenticate,
  authorize('organizer', 'super_admin'),
  deleteEventById
);

module.exports = router;
