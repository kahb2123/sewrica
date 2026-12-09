const clone = (value) => JSON.parse(JSON.stringify(value));

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
const dateOnly = (value) => value.slice(0, 10);

const createDemoData = () => {
  const supplierNames = ['Abyssinia Foods', 'Addis Fresh Market', 'Highland Produce'];
  const ingredientRows = [
    ['Beef', 'kg', 9, 620, 10],
    ['Chicken', 'kg', 6, 430, 8],
    ['Teff flour', 'kg', 13, 155, 15],
    ['Wheat flour', 'kg', 60, 85, 20],
    ['Mozzarella cheese', 'kg', 4, 540, 5],
    ['Tomatoes', 'kg', 8, 95, 10],
    ['Red onions', 'kg', 35, 75, 12],
    ['Cooking oil', 'liter', 16, 190, 6],
    ['Berbere', 'kg', 2, 460, 3],
    ['Butter', 'kg', 9, 520, 4],
    ['Eggs', 'piece', 96, 18, 30],
    ['Potatoes', 'kg', 8, 72, 10],
    ['Lettuce', 'kg', 4, 130, 5],
    ['Rice', 'kg', 25, 115, 8],
    ['Coffee beans', 'kg', 3, 380, 5],
    ['Sugar', 'kg', 18, 95, 6],
    ['Salt', 'kg', 10, 38, 4],
    ['Garlic', 'kg', 2, 210, 3],
    ['Green pepper', 'kg', 13, 120, 5]
  ];

  const ingredients = ingredientRows.map(([name, unit, quantity, unitPrice, reorderLevel], index) => ({
    _id: `demo-ingredient-${index + 1}`,
    name,
    unit,
    quantity,
    unitPrice,
    reorderLevel,
    supplier: supplierNames[index % supplierNames.length],
    createdAt: daysAgo(20 - index),
    updatedAt: daysAgo(index % 4)
  }));
  const ingredientById = Object.fromEntries(ingredients.map((item) => [item._id, item]));

  const stockIn = ingredients.slice(0, 5).map((item, index) => ({
    _id: `demo-stock-in-${index + 1}`,
    ingredientId: item._id,
    ingredientName: item.name,
    quantity: 10 + index * 2,
    unit: item.unit,
    unitCost: item.unitPrice,
    totalValue: (10 + index * 2) * item.unitPrice,
    supplier: item.supplier,
    performedByName: 'Demo Staff',
    createdAt: daysAgo(index + 1)
  }));

  const stockOut = [
    { ingredientId: ingredients[0]._id, quantity: 2, reason: 'consumption', note: 'Lunch service' },
    { ingredientId: ingredients[2]._id, quantity: 3, reason: 'consumption', note: 'Injera preparation' },
    { ingredientId: ingredients[5]._id, quantity: 1, reason: 'waste', note: 'Overripe produce' },
    { ingredientId: ingredients[10]._id, quantity: 6, reason: 'consumption', note: 'Breakfast service' }
  ].map((movement, index) => {
    const ingredient = ingredientById[movement.ingredientId];
    return {
      _id: `demo-stock-out-${index + 1}`,
      ...movement,
      ingredientName: ingredient.name,
      unit: ingredient.unit,
      totalValue: movement.quantity * ingredient.unitPrice,
      remainingAfter: ingredient.quantity - movement.quantity,
      performedByName: 'Demo Staff',
      createdAt: daysAgo(index)
    };
  });
  stockOut.forEach((movement) => {
    ingredientById[movement.ingredientId].quantity -= movement.quantity;
  });

  const menuItems = [
    { _id: 'demo-menu-burger', name: 'Sewrica Burger', price: 980 },
    { _id: 'demo-menu-pizza', name: 'Sewrica Pizza', price: 625 },
    { _id: 'demo-menu-injera', name: 'Beyaynetu', price: 420 }
  ];
  const uoms = [
    { _id: 'demo-uom-kg', name: 'Kilogram', abbreviation: 'KG', type: 'weight', baseUnit: 'g', conversionFactor: 1000 },
    { _id: 'demo-uom-piece', name: 'Piece', abbreviation: 'PIECE', type: 'count', baseUnit: 'piece', conversionFactor: 1 },
    { _id: 'demo-uom-liter', name: 'Liter', abbreviation: 'LITER', type: 'volume', baseUnit: 'ml', conversionFactor: 1000 }
  ];
  const recipes = [
    {
      _id: 'demo-recipe-burger',
      menuItem: 'demo-menu-burger',
      menuItemName: 'Sewrica Burger',
      menuItemSellingPrice: 980,
      isActive: true,
      items: [
        { ingredient: ingredients[0]._id, ingredientName: 'Beef', unit: 'demo-uom-kg', quantity: 0.18 },
        { ingredient: ingredients[3]._id, ingredientName: 'Wheat flour', unit: 'demo-uom-kg', quantity: 0.12 }
      ],
      latestVersion: { totalRecipeCost: 245, foodCostPercent: 25, grossProfitMarginPercent: 75, costingIssues: [] }
    },
    {
      _id: 'demo-recipe-pizza',
      menuItem: 'demo-menu-pizza',
      menuItemName: 'Sewrica Pizza',
      menuItemSellingPrice: 625,
      isActive: true,
      items: [
        { ingredient: ingredients[3]._id, ingredientName: 'Wheat flour', unit: 'demo-uom-kg', quantity: 0.25 },
        { ingredient: ingredients[4]._id, ingredientName: 'Mozzarella cheese', unit: 'demo-uom-kg', quantity: 0.15 }
      ],
      latestVersion: { totalRecipeCost: 180, foodCostPercent: 28.8, grossProfitMarginPercent: 71.2, costingIssues: [] }
    }
  ];

  const suppliers = supplierNames.map((name, index) => ({ _id: `demo-supplier-${index + 1}`, name }));
  const purchaseOrders = [
    {
      _id: 'demo-po-001',
      purchaseOrderNumber: 'DEMO-PO-001',
      supplier: suppliers[0]._id,
      supplierName: suppliers[0].name,
      status: 'ordered',
      paymentStatus: 'pending',
      totalAmount: 12400,
      orderDate: daysAgo(2),
      items: [{
        _id: 'demo-po-item-001',
        ingredient: ingredients[0]._id,
        ingredientName: ingredients[0].name,
        unit: ingredients[0].unit,
        orderedQuantity: 20,
        receivedQuantity: 0,
        unitCost: 620
      }]
    },
    {
      _id: 'demo-po-002',
      purchaseOrderNumber: 'DEMO-PO-002',
      supplier: suppliers[1]._id,
      supplierName: suppliers[1].name,
      status: 'received',
      paymentStatus: 'paid',
      totalAmount: 5100,
      orderDate: daysAgo(8),
      items: [{
        _id: 'demo-po-item-002',
        ingredient: ingredients[5]._id,
        ingredientName: ingredients[5].name,
        unit: ingredients[5].unit,
        orderedQuantity: 30,
        receivedQuantity: 30,
        unitCost: 95
      }]
    }
  ];

  const wasteRecords = [{
    _id: 'demo-waste-001',
    ingredient: ingredients[5]._id,
    ingredientName: ingredients[5].name,
    quantity: 1,
    unitAbbreviation: 'kg',
    reason: 'waste',
    totalLossValue: 95,
    responsibleEmployeeName: 'Demo Staff',
    date: daysAgo(1)
  }];
  const stockAdjustments = [{
    _id: 'demo-adjustment-001',
    ingredient: ingredients[16]._id,
    ingredientName: ingredients[16].name,
    adjustmentType: 'increase',
    quantity: 2,
    unitAbbreviation: 'kg',
    reason: 'found',
    totalValue: 76,
    performedByName: 'Demo Staff',
    date: daysAgo(3)
  }];

  const transactions = [
    { _id: 'demo-fin-001', type: 'sale', category: 'food', description: 'Lunch service sales', amount: 18500, paymentMethod: 'Cash', referenceNumber: 'DEMO-S-001', recordedByName: 'Demo Staff', date: daysAgo(0), isReversed: false },
    { _id: 'demo-fin-002', type: 'cogs', category: 'ingredients', description: 'Daily ingredient cost', amount: 6200, paymentMethod: 'Stock', referenceNumber: 'DEMO-C-001', recordedByName: 'Demo Staff', date: daysAgo(0), isReversed: false },
    { _id: 'demo-fin-003', type: 'expense', category: 'utilities', description: 'Electricity estimate', amount: 1450, paymentMethod: 'Bank transfer', referenceNumber: 'DEMO-E-001', recordedByName: 'Demo Staff', date: daysAgo(1), isReversed: false },
    { _id: 'demo-fin-004', type: 'purchase', category: 'ingredients', description: 'Produce delivery', amount: 2850, paymentMethod: 'Cash', referenceNumber: 'DEMO-P-001', recordedByName: 'Demo Staff', date: daysAgo(2), isReversed: false }
  ];
  const expenses = [
    {
      _id: 'demo-expense-001',
      category: 'utilities',
      description: 'Electricity estimate',
      amount: 1450,
      currency: 'ETB',
      paymentMethod: 'bank_transfer',
      supplier: 'Addis Electric',
      receiptNumber: 'DEMO-REC-001',
      expenseDate: daysAgo(1),
      notes: 'Monthly utility payment',
      approved: true
    },
    {
      _id: 'demo-expense-002',
      category: 'maintenance',
      description: 'Kitchen equipment service',
      amount: 860,
      currency: 'ETB',
      paymentMethod: 'cash',
      supplier: 'Demo Repair Service',
      receiptNumber: 'DEMO-REC-002',
      expenseDate: daysAgo(3),
      notes: 'Routine maintenance',
      approved: true
    },
    {
      _id: 'demo-expense-003',
      category: 'supplies',
      description: 'Cleaning supplies',
      amount: 540,
      currency: 'ETB',
      paymentMethod: 'mobile_money',
      supplier: 'Addis Fresh Market',
      receiptNumber: 'DEMO-REC-003',
      expenseDate: daysAgo(5),
      notes: 'Pending review',
      approved: false
    }
  ];

  return {
    ingredients,
    withdrawals: stockOut,
    movementReport: {
      period: { start: dateOnly(daysAgo(30)), end: dateOnly(new Date().toISOString()) },
      stockIn,
      stockOut
    },
    recipes,
    uoms,
    menuItems,
    purchaseOrders,
    suppliers,
    wasteRecords,
    stockAdjustments,
    transactions,
    expenses,
    financialSummary: {
      byType: ['sale', 'cogs', 'expense', 'purchase'].map((type) => {
        const rows = transactions.filter((item) => item.type === type);
        return { _id: type, count: rows.length, total: rows.reduce((sum, item) => sum + item.amount, 0) };
      }),
      totals: { totalAmount: transactions.reduce((sum, item) => sum + item.amount, 0), count: transactions.length }
    },
    taxSettings: {
      businessName: 'Sewrica Cafe (Demo)',
      tin: '0000000000',
      vatRegistrationStatus: 'registered',
      vatRegistrationNumber: 'DEMO-VAT-001',
      vatRate: 15,
      taxPeriod: 'monthly',
      taxpayerCategory: 'Small taxpayer',
      priceIncludesTax: true,
      withholdingTaxRate: 2,
      notes: 'Sample data only'
    },
    taxPeriods: [{
      _id: 'demo-tax-period-2026-12',
      periodKey: '2026-12',
      status: 'open',
      startDate: '2026-12-01',
      endDate: '2026-12-31'
    }],
    taxSummary: {
      period: { periodKey: '2026-12' },
      totalTaxableSales: 18500,
      totalVatOutput: 2413.04,
      totalVatInput: 405.65,
      vatPayable: 2007.39,
      totalExemptSales: 0,
      totalZeroRatedSales: 0
    },
    taxTransactions: [
      {
        _id: 'demo-tax-tx-001',
        transactionDate: daysAgo(0),
        transactionType: 'sale',
        taxableAmount: 16086.96,
        vatRate: 15,
        vatAmount: 2413.04,
        referenceNumber: 'DEMO-TAX-001',
        isExempt: false,
        isZeroRated: false
      },
      {
        _id: 'demo-tax-tx-002',
        transactionDate: daysAgo(1),
        transactionType: 'purchase',
        taxableAmount: 2704.35,
        vatRate: 15,
        vatAmount: 405.65,
        referenceNumber: 'DEMO-TAX-002',
        isExempt: false,
        isZeroRated: false
      }
    ]
  };
};

let demoData = createDemoData();
let nextId = 1;

export const getDemoSupplyChainData = () => clone(demoData);

export const resetDemoSupplyChainData = () => {
  demoData = createDemoData();
  nextId = 1;
  return getDemoSupplyChainData();
};

export const updateDemoSupplyChainData = (update) => {
  const nextData = update(clone(demoData));
  if (nextData) demoData = nextData;
  return getDemoSupplyChainData();
};

export const createDemoId = (prefix) => `demo-${prefix}-${nextId++}`;
