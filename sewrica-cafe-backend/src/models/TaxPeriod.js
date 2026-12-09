const { createModel } = require('./documentModel');

module.exports = createModel('TaxPeriod', {
  defaults: {
    status: 'open',
    vatOutput: 0,
    vatInput: 0,
    vatPayable: 0,
    taxableSales: 0,
    exemptSales: 0,
    zeroRatedSales: 0,
    estimatedIncomeTax: 0,
    filedBy: null,
    notes: ''
  }
});
