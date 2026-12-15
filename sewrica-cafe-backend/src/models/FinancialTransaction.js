const { createModel } = require('./mysqlModel');

module.exports = createModel('FinancialTransaction', {
  populate: { recordedBy: 'User', createdBy: 'User', reversalOf: 'FinancialTransaction' },
  defaults: {
    category: '',
    currency: 'ETB',
    date: () => new Date(),
    paymentMethod: 'cash',
    referenceType: 'manual',
    referenceId: null,
    referenceNumber: '',
    isReversed: false,
    reversalOf: null,
    reversalReason: ''
  }
});
