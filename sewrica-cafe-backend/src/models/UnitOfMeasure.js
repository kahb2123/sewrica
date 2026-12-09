const { createModel } = require('./documentModel');

module.exports = createModel('UnitOfMeasure', {
  defaults: {
    conversionFactor: 1,
    isSystem: false,
    isActive: true,
    createdBy: null
  }
});
