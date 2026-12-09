const { createModel } = require('./documentModel');

module.exports = createModel('StockAdjustment', {
  populate: {
    ingredient: 'Ingredient',
    performedBy: 'User',
    order: 'Order'
  },
  defaults: {
    unitAbbreviation: '',
    unitCost: 0,
    totalValue: 0,
    reasonLabel: '',
    date: () => new Date(),
    notes: ''
  }
});
