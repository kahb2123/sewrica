const { createModel } = require('./mysqlModel');

const User = createModel('User', {
  uniqueFields: ['email'],
  createdAtDefault: true,
  defaults: {
    role: 'customer',
    isActive: true,
    extraPermissions: [],
    deniedPermissions: [],
    pageAccessOverrides: {}
  },
  dateFields: ['createdAt'],
  validate(user) {
    if (!user.name || !user.email || !user.password || !user.phone) {
      throw new Error('Name, email, password, and phone are required');
    }
    if (!['customer', 'admin', 'cashier', 'cook', 'chef', 'delivery', 'waiter', 'supply_chain'].includes(user.role)) {
      throw new Error('Invalid user role');
    }
  }
});

User.serializeForResponse = (user) => {
  if (!user) return null;

  const source = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  const { password, ...safeUser } = source;
  const profileImageUrl = source.profileImageUrl
    || source.profile_image_url
    || source.profilePicture
    || source.avatar
    || '';
  const id = safeUser._id ?? safeUser.id;

  return {
    ...safeUser,
    ...(id === undefined ? {} : { _id: id, id }),
    profileImageUrl,
    profile_image_url: profileImageUrl,
    profilePicture: profileImageUrl,
    avatar: profileImageUrl
  };
};

module.exports = User;
