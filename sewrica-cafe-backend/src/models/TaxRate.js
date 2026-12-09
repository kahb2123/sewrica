const { createModel } = require('./documentModel');

module.exports = createModel('TaxRate', {
  defaults: {
    effectiveTo: null,
    isActive: true,
    legalReference: '',
    notes: '',
    createdBy: null
  }
});
