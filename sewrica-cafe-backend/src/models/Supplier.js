const { createModel } = require('./documentModel');

module.exports = createModel('Supplier', {
  defaults: {
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    tin: '',
    isActive: true,
    notes: '',
    createdBy: null
  }
});
