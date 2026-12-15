const { createModel } = require('./mysqlModel');

module.exports = createModel('UnitConversion', {
  defaults: {
    isSystem: false,
    createdBy: null
  }
});
