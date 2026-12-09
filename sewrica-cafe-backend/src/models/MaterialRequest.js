const { createModel } = require('./documentModel');

module.exports = createModel('MaterialRequest', {
  populate: {
    requestedBy: 'User',
    fulfilledBy: 'User',
    returnedBy: 'User',
    material: 'DeliveryMaterial',
    orderId: 'Order'
  },
  defaults: {
    materialCategory: '',
    customCategory: '',
    unitPrice: 0,
    orderNumber: '',
    orderId: null,
    status: 'pending',
    notes: '',
    fulfilledBy: null,
    fulfilledByName: '',
    returnedBy: null,
    returnedByName: ''
  }
});
