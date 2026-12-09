const { createModel } = require('./documentModel');

module.exports = createModel('SupplierPayment', {
  populate: {
    supplier: 'Supplier',
    purchaseOrder: 'PurchaseOrder',
    recordedBy: 'User'
  },
  defaults: {
    purchaseOrder: null,
    purchaseOrderNumber: '',
    paymentMethod: 'cash',
    paymentDate: () => new Date(),
    referenceNumber: '',
    notes: ''
  }
});
