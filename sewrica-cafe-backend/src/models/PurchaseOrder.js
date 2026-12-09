const { createModel } = require('./documentModel');

module.exports = createModel('PurchaseOrder', {
  populate: {
    supplier: 'Supplier',
    createdBy: 'User',
    receivedBy: 'User',
    'items.ingredient': 'Ingredient',
    'items.unit': 'UnitOfMeasure'
  },
  defaults: {
    unitAbbreviation: '',
    receivedQuantity: 0,
    totalCost: 0,
    isReceived: false,
    notes: '',
    status: 'draft',
    subtotal: 0,
    taxAmount: 0,
    totalAmount: 0,
    paymentStatus: 'pending',
    amountPaid: 0,
    invoiceNumber: '',
    orderDate: () => new Date(),
    notes: '',
    receivedBy: null
  }
});
