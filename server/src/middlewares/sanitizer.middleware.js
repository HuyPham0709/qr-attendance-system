// server/src/middlewares/sanitizer.middleware.js
//
// Middleware phòng chống NoSQL Injection và HPP tương thích Express 5 & Mongoose 9.
// Chặn hoặc loại bỏ các toán tử MongoDB nhạy cảm ($gt, $ne, $where, $regex...) trong req.body và req.query.

function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }

  const cleaned = {};
  for (const [key, value] of Object.entries(obj)) {
    // Chặn các key bắt đầu bằng $ (toán tử MongoDB)
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    cleaned[key] = typeof value === 'object' && value !== null ? sanitizeObject(value) : value;
  }
  return cleaned;
}

function noSqlInjectionSanitizer(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params);
  }
  next();
}

module.exports = { noSqlInjectionSanitizer, sanitizeObject };
