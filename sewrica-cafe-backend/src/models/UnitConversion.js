const { createModel } = require('./documentModel');

module.exports = createModel('UnitConversion', {
  defaults: {
    isSystem: false,
    createdBy: null
  }
});
