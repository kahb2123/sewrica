const { createModel } = require('./mysqlModel');

module.exports = createModel('Counter', {
  collection: 'counters',
  defaults: { sequence: 0 }
});
