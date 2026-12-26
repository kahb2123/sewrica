const test = require('node:test');
const assert = require('node:assert/strict');
const Order = require('../src/models/Order');
const Expense = require('../src/models/Expense');
const { getUnifiedReport } = require('../src/services/reportService');

test('item reports include active unpaid orders without counting them as paid revenue', async () => {
  const originalAll = Order._all;
  const originalExpenseAggregate = Expense.aggregate;
  const createdAt = new Date('2026-12-26T09:00:00.000Z');

  Order._all = async () => [
    {
      _id: 'in-progress-order',
      createdAt,
      status: 'preparing',
      paymentStatus: 'pending',
      totalAmount: 20,
      items: [{ name: 'Coffee', category: 'drinks', quantity: 2, price: 10 }]
    },
    {
      _id: 'paid-order',
      createdAt,
      status: 'preparing',
      paymentStatus: 'completed',
      totalAmount: 10,
      items: [{ name: 'Coffee', category: 'drinks', quantity: 1, price: 10 }]
    },
    {
      _id: 'ready-unpaid-order',
      createdAt,
      status: 'ready',
      paymentStatus: 'pending',
      totalAmount: 30,
      items: [{ name: 'Coffee', category: 'drinks', quantity: 3, price: 10 }]
    },
    {
      _id: 'ready-paid-order',
      createdAt,
      status: 'ready',
      paymentStatus: 'completed',
      totalAmount: 20,
      items: [{ name: 'Coffee', category: 'drinks', quantity: 2, price: 10 }]
    },
    {
      _id: 'cancelled-order',
      createdAt,
      status: 'cancelled',
      paymentStatus: 'pending',
      totalAmount: 30,
      items: [{ name: 'Coffee', category: 'drinks', quantity: 3, price: 10 }]
    },
    {
      _id: 'failed-order',
      createdAt,
      status: 'pending',
      paymentStatus: 'failed',
      totalAmount: 40,
      items: [{ name: 'Coffee', category: 'drinks', quantity: 4, price: 10 }]
    }
  ];
  Expense.aggregate = async () => [];

  try {
    const report = await getUnifiedReport({
      start: '2026-12-26',
      end: '2026-12-26',
      section: 'items'
    });

    assert.equal(report.itemSummary.unitsOrdered, 8);
    assert.deepEqual(report.topItems, [{
      name: 'Coffee',
      quantity: 8,
      revenue: 30,
      kitchenCompletedValue: 50
    }]);
    assert.deepEqual(report.categories, [{
      category: 'drinks',
      itemsOrdered: 8,
      revenue: 30,
      kitchenCompletedValue: 50,
      share: 100
    }]);
    assert.equal(report.totals.paidRevenue, 30);
    assert.equal(report.totals.kitchenCompletedOrderValue, 50);
  } finally {
    Order._all = originalAll;
    Expense.aggregate = originalExpenseAggregate;
  }
});
