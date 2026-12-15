const { createModel } = require('./mysqlModel');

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
