const Event = require('../models/Event.model');
const Attendee = require('../models/Attendee.model');
const Organization = require('../models/Organization.model');
const CheckInLog = require('../models/CheckInLog.model');
const mongoose = require('mongoose');
const { ok, fail } = require('../utils/apiResponse');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

async function getOrganizerStats(req, res, next) {
  try {
    const orgId = req.user.organizationId;
    if (!orgId) {
      return fail(res, 403, 'Organizer chưa được gán tổ chức', 'NO_ORGANIZATION');
    }

    const org = await Organization.findById(orgId);
    if (!org) {
      return fail(res, 404, 'Không tìm thấy tổ chức', 'ORGANIZATION_NOT_FOUND');
    }

    const requestedEventId = req.query.eventId;
    if (requestedEventId && !mongoose.Types.ObjectId.isValid(requestedEventId)) {
      return fail(res, 400, 'Event ID không hợp lệ', 'INVALID_ID');
    }
    if (requestedEventId) {
      const allowed = await Event.exists({ _id: requestedEventId, organizationId: orgId, status: { $ne: 'cancelled' } });
      if (!allowed) return fail(res, 403, 'Bạn không có quyền xem sự kiện này', 'FORBIDDEN');
    }
    const orgEvents = requestedEventId
      ? [new mongoose.Types.ObjectId(requestedEventId)]
      : await Event.find({ organizationId: orgId, status: { $ne: 'cancelled' } }).distinct('_id');

    const [
      totalRegistered,
      totalCheckedIn,
      totalRevoked,
      recentLogs
    ] = await Promise.all([
      Attendee.countDocuments({ eventId: { $in: orgEvents }, status: 'registered' }),
      Attendee.countDocuments({ eventId: { $in: orgEvents }, status: 'checked_in' }),
      Attendee.countDocuments({ eventId: { $in: orgEvents }, status: 'cancelled' }),
      CheckInLog.find({ eventId: { $in: orgEvents } })
        .populate('eventId', 'name')
        .populate('attendeeId', 'fullName')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);

    const totalAttendees = totalRegistered + totalCheckedIn;
    const attendanceRate = totalAttendees > 0 ? ((totalCheckedIn / totalAttendees) * 100).toFixed(1) : '0.0';

    return ok(res, {
      organizationName: org.name,
      totalRegistered: totalAttendees,
      totalCheckedIn,
      attendanceRate: `${attendanceRate}%`,
      revokedCount: totalRevoked,
      recentActivity: recentLogs.map(log => ({
        name: log.attendeeId?.fullName || 'Unknown',
        time: log.createdAt ? new Date(log.createdAt).toLocaleTimeString('vi-VN') : '--',
        gate: log.gate || '--',
        status: log.result === 'success' ? 'Checked-in' : log.result === 'revoked' ? 'Revoked' : log.result
      }))
    });
  } catch (err) {
    next(err);
  }
}

async function getSystemStats(req, res, next) {
  try {
    const [
      totalOrgs,
      totalEvents,
      pendingOrgs,
      lockedOrgs,
      activeOrgs
    ] = await Promise.all([
      Organization.countDocuments({ isActive: { $ne: false } }),
      Event.countDocuments({ status: { $ne: 'cancelled' } }),
      Organization.countDocuments({ status: 'pending' }),
      Organization.countDocuments({ status: 'locked' }),
      Organization.countDocuments({ status: 'active' })
    ]);

    return ok(res, {
      totalOrgs,
      totalEvents,
      pendingOrgs,
      lockedOrgs,
      activeOrgs
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOrganizerStats,
  getSystemStats
};
