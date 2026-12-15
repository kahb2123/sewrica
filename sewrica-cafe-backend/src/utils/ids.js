const crypto = require('crypto');

const isValidObjectId = (value) => /^[a-f\d]{24}$/i.test(String(value || ''));
const objectId = () => crypto.randomBytes(12).toString('hex');

module.exports = { isValidObjectId, objectId };
