const Organization = require('../models/Organization.model');
async function organizationAllowsUser(user) {
  if (!user || user.isActive === false) return false;
  if (user.role === 'super_admin') return true;
  if (!user.organizationId) return false;
  return Boolean(await Organization.exists({ _id: user.organizationId, isActive: { $ne: false }, status: 'active' }));
}
module.exports = { organizationAllowsUser };
