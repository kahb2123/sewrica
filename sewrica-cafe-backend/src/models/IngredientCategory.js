const { createModel } = require('./mysqlModel');

module.exports = createModel('IngredientCategory', {
  defaults: {
    nameAm: '',
    description: '',
    isActive: true,
    createdBy: null
  }
});
