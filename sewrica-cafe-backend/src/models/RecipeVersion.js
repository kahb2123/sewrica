const { createModel } = require('./documentModel');

module.exports = createModel('RecipeVersion', {
  populate: {
    recipe: 'Recipe',
    'items.ingredient': 'Ingredient',
    'items.unit': 'UnitOfMeasure',
    changedBy: 'User'
  },
  defaults: {
    unitAbbreviation: '',
    unitCost: 0,
    totalCost: 0,
    notes: '',
    effectiveDate: () => new Date(),
    category: 'other',
    prepTime: '',
    preparationYield: 1,
    portionSize: '1 portion',
    instructions: '',
    totalRecipeCost: 0,
    grossProfit: 0,
    foodCostPercent: 0,
    grossProfitMarginPercent: 0,
    changeReason: ''
  }
});
