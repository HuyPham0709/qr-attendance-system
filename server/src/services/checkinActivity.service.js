const Attendee = require('../models/Attendee.model');
const { emitAuthorizedCheckInUpdate } = require('../config/socket');

// Publish persisted scan outcomes. Success must be called only after commit;
// an attendee already being checked in does not make a rejected scan succeed.
async function emitCheckInActivity(log, attendee, checkedInDelta = 0) {
  if (!log?.eventId) return;
  try {
    const identity = attendee || (log.attendeeId
      ? await Attendee.findById(log.attendeeId).select('fullName status checkIn').lean()
      : null);
    await emitAuthorizedCheckInUpdate(String(log.eventId), {
      logId: String(log._id),
      eventId: String(log.eventId),
      attendeeId: log.attendeeId ? String(log.attendeeId) : '',
      fullName: identity?.fullName || 'Không xác định',
      status: identity?.status || '',
      checkIn: identity?.checkIn,
      result: log.result,
      errorMessage: log.errorMessage || '',
      gate: log.gate || '—',
      createdAt: log.createdAt,
      checkedInDelta: log.result === 'success' ? checkedInDelta : 0,
      source: log.method,
    });
  } catch (error) {
    // A transport failure must not turn a committed scan into a failed request.
    console.error('[socket] Lỗi phát kết quả quét:', error);
  }
}

module.exports = { emitCheckInActivity };
