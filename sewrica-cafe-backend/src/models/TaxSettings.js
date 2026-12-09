const { createModel } = require('./documentModel');

module.exports = createModel('TaxSettings', {
  defaults: {
    businessName: '',
    tin: '',
    vatRegistrationStatus: 'not_registered',
    vatRegistrationNumber: '',
    vatRate: 15,
    taxPeriod: 'monthly',
    taxpayerCategory: '',
    priceIncludesTax: true,
    withholdingTaxRate: 0,
    effectiveDate: () => new Date(),
    isActive: true,
    notes: '',
    updatedBy: null,
    updatedByName: ''
  }
});
