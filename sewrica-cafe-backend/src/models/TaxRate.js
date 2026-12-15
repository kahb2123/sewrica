const { createModel } = require('./mysqlModel');

module.exports = createModel('TaxRate', {
  defaults: {
    effectiveTo: null,
    isActive: true,
    legalReference: '',
    notes: '',
    createdBy: null
  }
});
