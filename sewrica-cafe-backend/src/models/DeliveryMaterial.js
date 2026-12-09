const { createModel } = require('./documentModel');

module.exports = createModel('DeliveryMaterial', {
  populate: { createdBy: 'User' },
  defaults: {
    description: '',
    category: 'other',
    customCategory: '',
    price: 0,
    quantityInStock: 0,
    isActive: true,
    createdBy: null,
    createdByName: ''
  }
});
