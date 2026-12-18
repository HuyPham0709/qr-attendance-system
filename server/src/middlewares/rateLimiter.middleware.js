// server/src/middlewares/rateLimiter.middleware.js
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');
const { fail } = require('../utils/apiResponse');

const WINDOW_MS = 60 * 1000; // 1 phút
const MAX_REQUESTS_PER_WINDOW = 30;

const scanRateLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: MAX_REQUESTS_PER_WINDOW,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const deviceId = req.body?.deviceId || 'no-device';
    return `${ipKeyGenerator(req.ip)}:${deviceId}`;
  },
  handler: (req, res) => {
    return fail(
      res,
      429,
      'Quét quá nhiều lần trong thời gian ngắn. Vui lòng thử lại sau ít phút.',
      'RATE_LIMITED'
    );
  }
});

const twoFactorRateLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    return fail(
      res,
      429,
      'Nhập sai mã 2FA quá nhiều lần. Vui lòng thử lại sau ít phút.',
      'RATE_LIMITED'
    );
  }
});

const attendeePublicRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    return fail(
      res,
      429,
      'Quá nhiều yêu cầu tra cứu từ mạng của bạn. Vui lòng thử lại sau 15 phút.',
      'RATE_LIMITED'
    );
  }
});

const syncRateLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: parseInt(process.env.SYNC_RATE_LIMIT_MAX || '20', 10),
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const deviceId = req.body?.deviceId || 'no-device';
    const userId = req.user?.id || 'anon';
    return `${ipKeyGenerator(req.ip)}:${userId}:${deviceId}`;
  },
  handler: (req, res) => {
    return fail(
      res,
      429,
      'Yêu cầu đồng bộ quá dày đặc. Vui lòng đợi trong giây lát rồi thử lại.',
      'SYNC_RATE_LIMITED'
    );
  }
});

module.exports = {
  scanRateLimiter,
  syncRateLimiter,
  twoFactorRateLimiter,
  attendeePublicRateLimiter
};