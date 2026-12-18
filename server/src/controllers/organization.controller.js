const mongoose = require('mongoose');
const Organization = require('../models/Organization.model');
const Event = require('../models/Event.model');
const { ok, fail } = require('../utils/apiResponse');
const { withTransaction } = require('../utils/mongoTransaction');

async function changeOrganization(id, changes) {
  let updated;
  await withTransaction(async session => {
    updated = await Organization.findByIdAndUpdate(id, { $set: changes }, { session, returnDocument: 'after', runValidators: true });
    // Lock/unlock writes each Event too. Booking/check-in/review transactions
    // writing that Event must retry against the current organization state.
    if (updated && (changes.status || changes.isActive !== undefined)) {
      await Event.updateMany({ organizationId: id }, { $inc: { __v: 1 } }, { session });
    }
  });
  return updated;
}
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { createOrganizationSchema, updateOrganizationSchema } = require('../validators/organization.validator');

async function listOrganizations(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;
    const { search, includeDeleted } = req.query;

    const filter = includeDeleted === 'true' ? {} : { isActive: { $ne: false } };
    if (search) {
      const literal = String(search).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.name = { $regex: literal, $options: 'i' };
    }

    const [orgs, total] = await Promise.all([
      Organization.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Organization.countDocuments(filter)
    ]);

    const counts = await Event.aggregate([
      { $match: { organizationId: { $in: orgs.map(org => org._id) } } },
      { $group: { _id: '$organizationId', count: { $sum: 1 } } }
    ]);
    const countMap = new Map(counts.map(row => [String(row._id), row.count]));
    const orgsWithCount = orgs.map(org => ({
      ...org,
      eventsCount: countMap.get(String(org._id)) || 0
    }));

    return ok(res, {
      data: orgsWithCount,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
}

async function getOrganization(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Organization ID không hợp lệ', 'INVALID_ID');
    }

    const org = await Organization.findById(id).lean();
    if (!org) {
      return fail(res, 404, 'Không tìm thấy tổ chức', 'ORGANIZATION_NOT_FOUND');
    }

    return ok(res, org);
  } catch (err) {
    next(err);
  }
}

async function createOrganization(req, res, next) {
  try {
    const payload = req.body;

    const org = await Organization.create(payload);
    return ok(res, org, 201);
  } catch (err) {
    if (err.code === 11000) {
      return fail(res, 409, 'Slug đã tồn tại', 'DUPLICATE_SLUG');
    }
    next(err);
  }
}

async function updateOrganization(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Organization ID không hợp lệ', 'INVALID_ID');
    }

    const org = await Organization.findById(id);
    if (!org) {
      return fail(res, 404, 'Không tìm thấy tổ chức', 'ORGANIZATION_NOT_FOUND');
    }

    const updated = await changeOrganization(id, req.body);
    return ok(res, updated);
  } catch (err) {
    if (err.code === 11000) {
      return fail(res, 409, 'Slug đã tồn tại', 'DUPLICATE_SLUG');
    }
    next(err);
  }
}

async function deleteOrganization(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(res, 400, 'Organization ID không hợp lệ', 'INVALID_ID');
    }

    const org = await Organization.findById(id);
    if (!org) {
      return fail(res, 404, 'Không tìm thấy tổ chức', 'ORGANIZATION_NOT_FOUND');
    }

    await changeOrganization(id, { status: 'locked', isActive: false });
    return ok(res, { message: 'Tổ chức đã được khóa' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listOrganizations,
  getOrganization,
  createOrganization,
  updateOrganization,
  deleteOrganization
};
