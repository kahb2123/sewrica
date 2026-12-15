const { createModel } = require('./mysqlModel');

module.exports = createModel('UnitOfMeasure', {
  defaults: {
    conversionFactor: 1,
    isSystem: false,
    isActive: true,
    createdBy: null
  }
});
