const { createModel } = require('./documentModel');

module.exports = createModel('IngredientCategory', {
  defaults: {
    nameAm: '',
    description: '',
    isActive: true,
    createdBy: null
  }
});
