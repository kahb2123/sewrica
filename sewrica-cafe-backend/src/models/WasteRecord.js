const { createModel } = require('./documentModel');

module.exports = createModel('WasteRecord', {
  populate: {
    ingredient: 'Ingredient',
    responsibleEmployee: 'User',
    order: 'Order'
  },
  defaults: {
    unitAbbreviation: '',
    unitCost: 0,
    totalLossValue: 0,
    reasonLabel: '',
    date: () => new Date(),
    notes: '',
    order: null,
    orderNumber: ''
  }
});
