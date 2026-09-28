// server/src/routes/checkin.routes.js
const express = require('express');
const { scanCheckIn, manualCheckIn } = require('../controllers/checkin.controller');
const { syncBatch } = require('../controllers/sync.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { scanCheckInSchema, manualCheckInSchema, syncBatchSchema } = require('../validators/checkin.validator');
const { scanRateLimiter, syncRateLimiter } = require('../middlewares/rateLimiter.middleware');

const router = express.Router();

router.post(
  '/scan',
  authenticate,
  authorize('scanner_staff', 'organizer', 'super_admin'),
  scanRateLimiter,
  validate(scanCheckInSchema),
  scanCheckIn
);
router.post(
  '/manual',
  authenticate,
  authorize('scanner_staff', 'organizer', 'super_admin'),
  validate(manualCheckInSchema),
  manualCheckIn
);

// Rate limiter cho endpoint đồng bộ offline để tránh spam request / DoS
router.post(
  '/sync',
  authenticate,
  authorize('scanner_staff', 'organizer', 'super_admin'),
  syncRateLimiter,
  validate(syncBatchSchema),
  syncBatch
);

module.exports = router;
