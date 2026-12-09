const { createModel } = require('./documentModel');

module.exports = createModel('TaxTransaction', {
  populate: { taxPeriod: 'TaxPeriod', createdBy: 'User', recordedBy: 'User' },
  defaults: {
    referenceNumber: '',
    customerTin: '',
    isExempt: false,
    isZeroRated: false,
    isInputTaxEligible: false,
    invoiceNumber: '',
    fiscalReceiptReference: '',
    createdBy: null
  }
});
