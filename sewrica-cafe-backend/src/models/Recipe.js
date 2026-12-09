const { createModel } = require('./documentModel');

module.exports = createModel('Recipe', {
  populate: {
    menuItem: 'MenuItem',
    'items.ingredient': 'Ingredient',
    'items.unit': 'UnitOfMeasure',
    createdBy: 'User',
    updatedBy: 'User'
  },
  defaults: {
    unitAbbreviation: '',
    notes: '',
    category: 'other',
    prepTime: '',
    preparationYield: 1,
    portionSize: '1 portion',
    instructions: '',
    isActive: true,
    currentVersion: 1,
    createdBy: null,
    updatedBy: null
  }
});
