const crypto = require('crypto');
const database = require('../config/database');

const modelRegistry = new Map();
const TABLES = {
  User: 'users',
  MenuItem: 'menu_items',
  MenuCategory: 'menu_categories',
  Order: 'orders',
  Counter: 'counters',
  Expense: 'expenses',
  Giveaway: 'giveaways',
  Ingredient: 'ingredients',
  IngredientCategory: 'ingredient_categories',
  IngredientWithdrawal: 'ingredient_withdrawals',
  DeliveryMaterial: 'delivery_materials',
  MaterialRequest: 'material_requests',
  FinancialTransaction: 'financial_transactions',
  PurchaseOrder: 'purchase_orders',
  Recipe: 'recipes',
  RecipeVersion: 'recipe_versions',
  StockAdjustment: 'stock_adjustments',
  Supplier: 'suppliers',
  SupplierPayment: 'supplier_payments',
  TaxPeriod: 'tax_periods',
  TaxRate: 'tax_rates',
  TaxSettings: 'tax_settings',
  TaxTransaction: 'tax_transactions',
  UnitConversion: 'unit_conversions',
  UnitOfMeasure: 'units_of_measure',
  WasteRecord: 'waste_records'
};
const COLUMN_FIELDS = {
  User: { id: '_id', profile_image_url: 'profileImageUrl', is_active: 'isActive' },
  MenuItem: {
    id: '_id', category_id: 'category', name_am: 'nameAm',
    full_description: 'fullDescription', spice_level: 'spiceLevel',
    prep_time: 'prepTime', greek_text: 'greekText',
    is_vegetarian: 'isVegetarian', is_spicy: 'isSpicy',
    is_popular: 'isPopular', is_signature: 'isSignature',
    is_available: 'isAvailable', stock_quantity: 'stockQuantity',
    reorder_level: 'reorderLevel'
  },
  MenuCategory: { id: '_id' },
  Order: {
    id: '_id', customer_id: 'customer', created_by: 'createdBy',
    processed_by: 'processedBy', assigned_chef: 'assignedChef',
    assigned_delivery: 'assignedDelivery', assigned_waiter: 'assignedWaiter',
    customer_name: 'customerName', customer_phone: 'customerPhone',
    customer_email: 'customerEmail', table_number: 'tableNumber',
    order_name: 'orderName', total_amount: 'totalAmount',
    amount_received: 'amountReceived', change_amount: 'change',
    payment_method: 'paymentMethod', payment_status: 'paymentStatus',
    delivery_method: 'deliveryMethod', delivery_time: 'deliveryTime',
    special_requests: 'specialRequests', order_source: 'orderSource',
    stripe_payment_intent_id: 'stripePaymentIntentId', paid_at: 'paidAt',
    processed_at: 'processedAt', cooking_started_at: 'cookingStartedAt',
    cooking_completed_at: 'cookingCompletedAt', delivery_started_at: 'deliveryStartedAt',
    delivery_completed_at: 'deliveryCompletedAt', waiter_completed_at: 'waiterCompletedAt',
    cooking_time: 'cookingTime', chef_accepted: 'chefAccepted',
    chef_accepted_at: 'chefAcceptedAt', chef_rejected: 'chefRejected',
    chef_rejected_at: 'chefRejectedAt', chef_rejection_reason: 'chefRejectionReason',
    chef_notes: 'chefNotes', delivery_accepted: 'deliveryAccepted',
    delivery_accepted_at: 'deliveryAcceptedAt', delivery_rejected: 'deliveryRejected',
    delivery_rejected_at: 'deliveryRejectedAt', delivery_rejection_reason: 'deliveryRejectionReason',
    delivery_notes: 'deliveryNotes', processed_by_name: 'processedByName',
    lottery_eligible: 'lotteryEligible', lottery_won: 'lotteryWon',
    lottery_prize_claimed: 'lotteryPrizeClaimed',
    lottery_prize_claimed_at: 'lotteryPrizeClaimedAt',
    lottery_ticket_number: 'lotteryTicketNumber', lottery_prize: 'lotteryPrize',
    stock_deducted: 'stockDeducted', cogs_amount: 'cogsAmount',
    guest_access_token_hash: 'guestAccessTokenHash'
  },
  Ingredient: {
    id: '_id', category_id: 'categoryId', category_name: 'category',
    unit_id: 'unitId', unit_label: 'unit', supplier_id: 'supplierId',
    supplier_name: 'supplier', is_archived: 'isArchived',
    archived_by: 'archivedBy', archived_by_name: 'archivedByName',
    archived_at: 'archivedAt', archive_reason: 'archiveReason',
    unit_price: 'unitPrice', avg_cost: 'avgCost', reorder_level: 'reorderLevel'
  },
  Recipe: {
    id: '_id', menu_item_id: 'menuItem', menu_item_name: 'menuItemName',
    menu_item_selling_price: 'menuItemSellingPrice', unit_abbreviation: 'unitAbbreviation',
    prep_time: 'prepTime', preparation_yield: 'preparationYield',
    portion_size: 'portionSize', is_active: 'isActive',
    current_version: 'currentVersion', created_by: 'createdBy',
    created_by_name: 'createdByName', updated_by: 'updatedBy'
  },
  RecipeVersion: {
    id: '_id', recipe_id: 'recipe', version_number: 'versionNumber',
    effective_date: 'effectiveDate', menu_item_name: 'menuItemName',
    menu_item_selling_price: 'menuItemSellingPrice', unit_abbreviation: 'unitAbbreviation',
    unit_cost: 'unitCost', total_cost: 'totalCost', prep_time: 'prepTime',
    preparation_yield: 'preparationYield', portion_size: 'portionSize',
    total_recipe_cost: 'totalRecipeCost', gross_profit: 'grossProfit',
    food_cost_percent: 'foodCostPercent',
    gross_profit_margin_percent: 'grossProfitMarginPercent',
    change_reason: 'changeReason', changed_by: 'changedBy',
    changed_by_name: 'changedByName'
  },
  PurchaseOrder: {
    id: '_id', purchase_order_number: 'purchaseOrderNumber',
    supplier_id: 'supplier', supplier_name: 'supplierName',
    unit_abbreviation: 'unitAbbreviation', received_quantity: 'receivedQuantity',
    total_cost: 'totalCost', is_received: 'isReceived',
    tax_amount: 'taxAmount', total_amount: 'totalAmount',
    payment_status: 'paymentStatus', amount_paid: 'amountPaid',
    invoice_number: 'invoiceNumber', order_date: 'orderDate',
    expected_delivery_date: 'expectedDeliveryDate', received_date: 'receivedDate',
    created_by: 'createdBy', created_by_name: 'createdByName', received_by: 'receivedBy'
  },
  StockAdjustment: {
    id: '_id', ingredient_id: 'ingredient', ingredient_name: 'ingredientName',
    unit_abbreviation: 'unitAbbreviation', adjustment_type: 'adjustmentType',
    unit_cost: 'unitCost', total_value: 'totalValue', reason_label: 'reasonLabel',
    previous_quantity: 'previousQuantity', new_quantity: 'newQuantity',
    performed_by: 'performedBy', performed_by_name: 'performedByName',
    order_id: 'order', order_number: 'orderNumber'
  },
  WasteRecord: {
    id: '_id', ingredient_id: 'ingredient', ingredient_name: 'ingredientName',
    unit_abbreviation: 'unitAbbreviation', unit_cost: 'unitCost',
    total_loss_value: 'totalLossValue', reason_label: 'reasonLabel',
    responsible_employee: 'responsibleEmployee',
    responsible_employee_name: 'responsibleEmployeeName',
    order_id: 'order', order_number: 'orderNumber'
  },
  SupplierPayment: {
    id: '_id', supplier_id: 'supplier', supplier_name: 'supplierName',
    purchase_order_id: 'purchaseOrder', purchase_order_number: 'purchaseOrderNumber',
    payment_method: 'paymentMethod', payment_date: 'paymentDate',
    reference_number: 'referenceNumber', recorded_by: 'recordedBy',
    recorded_by_name: 'recordedByName'
  },
  TaxTransaction: {
    id: '_id', tax_period_id: 'taxPeriod', transaction_type: 'transactionType',
    reference_type: 'referenceType', reference_id: 'referenceId',
    reference_number: 'referenceNumber', customer_tin: 'customerTin',
    taxable_amount: 'taxableAmount', vat_rate: 'vatRate', vat_amount: 'vatAmount',
    is_exempt: 'isExempt', is_zero_rated: 'isZeroRated',
    is_input_tax_eligible: 'isInputTaxEligible',
    transaction_date: 'transactionDate', invoice_number: 'invoiceNumber',
    fiscal_receipt_reference: 'fiscalReceiptReference',
    created_by: 'createdBy', recorded_by: 'recordedBy'
  },
  MaterialRequest: {
    id: '_id', requested_by: 'requestedBy', requested_by_name: 'requestedByName',
    material_id: 'material', material_name: 'materialName',
    material_category: 'materialCategory', custom_category: 'customCategory',
    unit_price: 'unitPrice', order_id: 'orderId', order_number: 'orderNumber',
    fulfilled_by: 'fulfilledBy', fulfilled_by_name: 'fulfilledByName',
    fulfilled_at: 'fulfilledAt', returned_by: 'returnedBy',
    returned_by_name: 'returnedByName', returned_at: 'returnedAt'
  },
  IngredientWithdrawal: {
    id: '_id', ingredient_id: 'ingredient', ingredient_name: 'ingredientName',
    unit_price: 'unitPrice', total_value: 'totalValue',
    remaining_after: 'remainingAfter', performed_by: 'performedBy',
    performed_by_name: 'performedByName'
  },
  FinancialTransaction: {
    id: '_id', transaction_number: 'transactionNumber',
    payment_method: 'paymentMethod', reference_type: 'referenceType',
    reference_id: 'referenceId', reference_number: 'referenceNumber',
    recorded_by: 'recordedBy', recorded_by_name: 'recordedByName',
    created_by: 'createdBy', reversal_of: 'reversalOf',
    is_reversed: 'isReversed', reversal_reason: 'reversalReason'
  },
  TaxPeriod: {
    id: '_id', period_key: 'periodKey', period_type: 'periodType',
    start_date: 'startDate', end_date: 'endDate', vat_output: 'vatOutput',
    vat_input: 'vatInput', vat_payable: 'vatPayable',
    taxable_sales: 'taxableSales', exempt_sales: 'exemptSales',
    zero_rated_sales: 'zeroRatedSales', estimated_income_tax: 'estimatedIncomeTax',
    filed_date: 'filedDate', filed_by: 'filedBy'
  },
  TaxRate: {
    id: '_id', tax_type: 'taxType', effective_from: 'effectiveFrom',
    effective_to: 'effectiveTo', is_active: 'isActive',
    legal_reference: 'legalReference', created_by: 'createdBy'
  },
  TaxSettings: {
    id: '_id', business_name: 'businessName',
    vat_registration_status: 'vatRegistrationStatus',
    vat_registration_number: 'vatRegistrationNumber', vat_rate: 'vatRate',
    tax_period: 'taxPeriod', taxpayer_category: 'taxpayerCategory',
    price_includes_tax: 'priceIncludesTax',
    withholding_tax_rate: 'withholdingTaxRate',
    effective_date: 'effectiveDate', is_active: 'isActive',
    updated_by: 'updatedBy', updated_by_name: 'updatedByName'
  },
  Giveaway: {
    id: '_id', image_url: 'imageUrl', image_public_id: 'imagePublicId',
    start_date: 'startDate', end_date: 'endDate',
    is_active: 'isActive', created_by: 'createdBy'
  },
  Counter: { id: '_id' },
  Supplier: {
    id: '_id', contact_person: 'contactPerson', is_active: 'isActive',
    created_by: 'createdBy', created_by_name: 'createdByName'
  },
  IngredientCategory: {
    id: '_id', name_am: 'nameAm', is_active: 'isActive', created_by: 'createdBy'
  },
  UnitOfMeasure: {
    id: '_id', base_unit: 'baseUnit', conversion_factor: 'conversionFactor',
    is_system: 'isSystem', is_active: 'isActive', created_by: 'createdBy'
  },
  UnitConversion: {
    id: '_id', from_unit: 'fromUnit', to_unit: 'toUnit',
    from_unit_id: 'fromUnitId', to_unit_id: 'toUnitId',
    conversion_factor: 'conversionFactor', is_system: 'isSystem',
    created_by: 'createdBy'
  },
  DeliveryMaterial: {
    id: '_id', custom_category: 'customCategory',
    quantity_in_stock: 'quantityInStock', is_active: 'isActive',
    created_by: 'createdBy', created_by_name: 'createdByName'
  },
  Expense: {
    id: '_id', expense_date: 'expenseDate', payment_method: 'paymentMethod',
    receipt_number: 'receiptNumber', recorded_by: 'recordedBy',
    recorded_by_name: 'recordedByName', approved_by: 'approvedBy'
  }
};

const tableColumnCache = new Map();
const toCamel = (value) => value.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const toSnake = (value) => value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const idOf = (value) => value && typeof value === 'object' ? value._id || value.id : value;
const asDbValue = (value) => value && typeof value === 'object' && !(value instanceof Date)
  ? idOf(value) : value;
const columnForField = (modelName, field) => {
  if (field === '_id' || field === 'id') return 'id';
  if (modelName === 'Order' && /^assignedAt\.(chef|delivery|waiter)$/.test(field)) {
    return `assigned_at_${field.split('.')[1]}`;
  }
  const alias = Object.entries(COLUMN_FIELDS[modelName] || {})
    .find(([, modelField]) => modelField === field);
  const column = alias ? alias[0] : toSnake(field);
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(column)) {
    throw new TypeError(`Unsupported SQL field for ${modelName}: ${field}`);
  }
  return column;
};
const compileSqlFilter = (modelName, filter = {}, tableAlias = '') => {
  const values = [];
  const columnSql = (field) => {
    const column = `\`${columnForField(modelName, field)}\``;
    return tableAlias ? `${tableAlias}.${column}` : column;
  };
  const compileValue = (field, condition) => {
    const column = columnSql(field);
    if (condition === null) return `${column} IS NULL`;
    if (condition instanceof RegExp) {
      values.push(condition.source);
      return `${column} REGEXP ?`;
    }
    if (!condition || typeof condition !== 'object' || condition instanceof Date || Array.isArray(condition)) {
      values.push(asDbValue(condition));
      return `${column} = ?`;
    }

    const operators = Object.entries(condition);
    if (!operators.length || operators.some(([operator]) => !operator.startsWith('$'))) {
      values.push(asDbValue(condition));
      return `${column} = ?`;
    }
    const clauses = operators.map(([operator, expected]) => {
      if (operator === '$options') return '';
      if (operator === '$eq' || operator === '$ne') {
        if (expected === null) return `${column} IS ${operator === '$ne' ? 'NOT ' : ''}NULL`;
        values.push(asDbValue(expected));
        return `${column} ${operator === '$ne' ? '<>' : '='} ?`;
      }
      if (['$gt', '$gte', '$lt', '$lte'].includes(operator)) {
        values.push(asDbValue(expected));
        const sqlOperator = { $gt: '>', $gte: '>=', $lt: '<', $lte: '<=' }[operator];
        return `${column} ${sqlOperator} ?`;
      }
      if (operator === '$in' || operator === '$nin') {
        if (!Array.isArray(expected)) throw new TypeError(`${operator} filter must be an array`);
        if (!expected.length) return operator === '$in' ? '0 = 1' : '1 = 1';
        const includesNull = expected.includes(null);
        const nonNullValues = expected.filter((value) => value !== null);
        const inClause = nonNullValues.length
          ? `${column} ${operator === '$nin' ? 'NOT IN' : 'IN'} (${nonNullValues.map(() => '?').join(', ')})`
          : '';
        values.push(...nonNullValues.map(asDbValue));
        if (!includesNull) return inClause;
        if (!inClause) return `${column} IS ${operator === '$nin' ? 'NOT ' : ''}NULL`;
        return operator === '$in'
          ? `(${inClause} OR ${column} IS NULL)`
          : `(${inClause} AND ${column} IS NOT NULL)`;
      }
      if (operator === '$exists') return `${column} IS ${expected ? 'NOT ' : ''}NULL`;
      if (operator === '$regex') {
        values.push(expected instanceof RegExp ? expected.source : String(expected));
        return `${column} REGEXP ?`;
      }
      throw new TypeError(`Unsupported SQL filter operator: ${operator}`);
    }).filter(Boolean);
    return clauses.length ? clauses.join(' AND ') : '1 = 1';
  };
  const compile = (expression) => Object.entries(expression || {}).map(([field, condition]) => {
    if (field === '$or' || field === '$and' || field === '$nor') {
      if (!Array.isArray(condition)) throw new TypeError(`${field} filter must be an array`);
      const nested = condition.map(compile);
      if (!nested.length) return field === '$or' ? '0 = 1' : '1 = 1';
      const joined = nested.map((clause) => `(${clause})`).join(field === '$or' ? ' OR ' : ' AND ');
      return field === '$nor' ? `NOT (${joined})` : joined;
    }
    return compileValue(field, condition);
  }).join(' AND ') || '1 = 1';
  return { where: compile(filter), values };
};
const getTableColumns = async (connection, table) => {
  if (!tableColumnCache.has(table)) {
    tableColumnCache.set(table, connection.query(`SHOW COLUMNS FROM \`${table}\``)
      .then(([rows]) => new Map(rows.map((row) => [row.Field, row.Type]))));
  }
  return tableColumnCache.get(table);
};

const mapRow = (modelName, row, columnTypes) => {
  const aliases = COLUMN_FIELDS[modelName] || {};
  const reverse = Object.fromEntries(Object.entries(aliases).map(([column, field]) => [column, field]));
  const result = {};
  for (const [column, rawValue] of Object.entries(row)) {
    if (column === 'id') {
      result._id = rawValue;
      continue;
    }
    if (column === 'delivery_duration'
      || (modelName === 'Order' && ['assigned_at_chef', 'assigned_at_delivery', 'assigned_at_waiter'].includes(column))) continue;
    let value = rawValue;
    if (/^tinyint\(1\)/i.test(columnTypes.get(column) || '')) value = Boolean(value);
    else if (/^(decimal|float|double|int|bigint|smallint|mediumint)/i.test(columnTypes.get(column) || '') && value !== null) {
      value = Number(value);
    }
    const field = reverse[column] || toCamel(column);
    if (field.includes('.')) continue;
    result[field] = value;
  }
  if (modelName === 'Order') {
    result.assignedAt = {
      chef: row.assigned_at_chef || null,
      delivery: row.assigned_at_delivery || null,
      waiter: row.assigned_at_waiter || null
    };
  }
  return result;
};
const DATE_FIELDS = new Set([
  'createdAt', 'updatedAt', 'paidAt', 'processedAt', 'startDate', 'endDate',
  'expenseDate', 'purchasedAt', 'archivedAt', 'lotteryPrizeClaimedAt',
  'chefAcceptedAt', 'chefRejectedAt', 'deliveryAcceptedAt', 'deliveryRejectedAt',
  'cookingStartedAt', 'cookingCompletedAt', 'deliveryStartedAt',
  'deliveryCompletedAt', 'waiterCompletedAt', 'changedAt'
]);

const clone = (value) => {
  if (value === undefined || value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(clone);
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, clone(child)]));
};

const objectId = () => crypto.randomBytes(12).toString('hex');
const isValidObjectId = (value) => /^[a-f\d]{24}$/i.test(String(value || ''));
const isDateLike = (value) => value instanceof Date || (
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)
);

const revive = (value, key = '', customDateFields = []) => {
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map((entry) => revive(entry, key, customDateFields));
  if (!value || typeof value !== 'object') {
    if ((DATE_FIELDS.has(key) || /At$/.test(key) || customDateFields.includes(key)) && isDateLike(value)) {
      return new Date(value);
    }
    return value;
  }
  const result = {};
  for (const [childKey, childValue] of Object.entries(value)) {
    result[childKey] = revive(childValue, childKey, customDateFields);
  }
  return result;
};

const getPath = (value, path) => {
  const parts = path.split('.');
  let current = [value];
  for (const part of parts) {
    current = current.flatMap((entry) => {
      if (Array.isArray(entry)) return entry.map((item) => item == null ? undefined : item[part]);
      return entry == null ? [undefined] : [entry[part]];
    });
  }
  return current.length === 1 ? current[0] : current;
};

const setPath = (value, path, nextValue) => {
  const parts = path.split('.');
  let current = value;
  for (const part of parts.slice(0, -1)) {
    if (!current[part] || typeof current[part] !== 'object') current[part] = {};
    current = current[part];
  }
  current[parts[parts.length - 1]] = nextValue;
};

const unsetPath = (value, path) => {
  const parts = path.split('.');
  let current = value;
  for (const part of parts.slice(0, -1)) {
    if (!current || typeof current !== 'object') return;
    current = current[part];
  }
  if (current && typeof current === 'object') delete current[parts[parts.length - 1]];
};

const equal = (left, right) => {
  if (left instanceof Date || right instanceof Date) {
    const a = new Date(left).getTime();
    const b = new Date(right).getTime();
    return Number.isFinite(a) && Number.isFinite(b) && a === b;
  }
  if (left === right) return true;
  if (left == null || right == null) return left == null && right == null;
  if (typeof left === 'object' && typeof right === 'object') {
    return JSON.stringify(left) === JSON.stringify(right);
  }
  return String(left) === String(right);
};

const compare = (left, right) => {
  if (left === undefined || right === undefined) return null;
  if (left === null) return right === null ? 0 : -1;
  if (right === null) return 1;
  const a = left instanceof Date || isDateLike(left) ? new Date(left).getTime() : left;
  const b = right instanceof Date || isDateLike(right) ? new Date(right).getTime() : right;
  if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
  const aa = typeof a === 'string' && !Number.isNaN(Number(a)) ? Number(a) : a;
  const bb = typeof b === 'string' && !Number.isNaN(Number(b)) ? Number(b) : b;
  return aa < bb ? -1 : aa > bb ? 1 : 0;
};

const matchCondition = (value, condition) => {
  if (condition instanceof RegExp) {
    return (Array.isArray(value) ? value : [value]).some((entry) => condition.test(String(entry || '')));
  }
  if (!condition || typeof condition !== 'object' || condition instanceof Date || Array.isArray(condition)) {
    if (Array.isArray(value) && !Array.isArray(condition)) return value.some((entry) => equal(entry, condition));
    return equal(value, condition);
  }

  return Object.entries(condition).every(([operator, expected]) => {
    const candidates = Array.isArray(value) ? value : [value];
    switch (operator) {
      case '$eq': return candidates.some((entry) => equal(entry, expected));
      case '$ne': return expected === null
        ? value !== null && value !== undefined
        : !candidates.some((entry) => equal(entry, expected));
      case '$in': return candidates.some((entry) => expected.some((candidate) => equal(entry, candidate)));
      case '$nin': return !candidates.some((entry) => expected.some((candidate) => equal(entry, candidate)));
      case '$gt': return candidates.some((entry) => compare(entry, expected) > 0);
      case '$gte': return candidates.some((entry) => {
        const order = compare(entry, expected);
        return order !== null && order >= 0;
      });
      case '$lt': return candidates.some((entry) => compare(entry, expected) < 0);
      case '$lte': return candidates.some((entry) => {
        const order = compare(entry, expected);
        return order !== null && order <= 0;
      });
      case '$exists': return expected ? value !== undefined : value === undefined;
      case '$regex': {
        const regex = expected instanceof RegExp
          ? expected
          : new RegExp(expected, condition.$options || '');
        return candidates.some((entry) => regex.test(String(entry || '')));
      }
      case '$options': return true;
      case '$elemMatch': return candidates.some((entry) =>
        Array.isArray(entry) ? entry.some((item) => matches(item, expected)) : matches(entry, expected));
      case '$not': return !matchCondition(value, expected);
      default: return false;
    }
  });
};

const matches = (document, query = {}) => Object.entries(query).every(([key, condition]) => {
  if (key === '$or') return condition.some((entry) => matches(document, entry));
  if (key === '$and') return condition.every((entry) => matches(document, entry));
  if (key === '$nor') return !condition.some((entry) => matches(document, entry));
  return matchCondition(getPath(document, key), condition);
});

const applyUpdate = (document, update) => {
  const operators = Object.keys(update || {}).filter((key) => key.startsWith('$'));
  if (!operators.length) {
    for (const [key, value] of Object.entries(update || {})) setPath(document, key, clone(value));
    return document;
  }
  for (const [operator, values] of Object.entries(update)) {
    if (operator === '$set' || operator === '$setOnInsert') {
      for (const [path, value] of Object.entries(values)) setPath(document, path, clone(value));
    } else if (operator === '$unset') {
      for (const path of Object.keys(values)) unsetPath(document, path);
    } else if (operator === '$inc') {
      for (const [path, amount] of Object.entries(values)) {
        setPath(document, path, (Number(getPath(document, path)) || 0) + Number(amount));
      }
    } else if (operator === '$push' || operator === '$addToSet') {
      for (const [path, value] of Object.entries(values)) {
        const array = getPath(document, path) || [];
        const entries = value && value.$each ? value.$each : [value];
        const toAdd = operator === '$addToSet'
          ? entries.filter((entry) => !array.some((existing) => equal(existing, entry)))
          : entries;
        const next = [...array, ...clone(toAdd)];
        if (value && value.$slice !== undefined) {
          setPath(document, path, value.$slice < 0 ? next.slice(value.$slice) : next.slice(0, value.$slice));
        } else {
          setPath(document, path, next);
        }
      }
    } else if (operator === '$pull') {
      for (const [path, condition] of Object.entries(values)) {
        const array = getPath(document, path) || [];
        setPath(document, path, array.filter((entry) => {
          if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
            return !matches(entry, condition);
          }
          return !equal(entry, condition);
        }));
      }
    } else if (operator === '$min' || operator === '$max') {
      for (const [path, value] of Object.entries(values)) {
        const current = getPath(document, path);
        const order = compare(current, value);
        if (current === undefined || (operator === '$min' ? order > 0 : order < 0)) setPath(document, path, clone(value));
      }
    }
  }
  return document;
};

const project = (document, selection) => {
  if (!selection) return clone(document);
  const fields = Array.isArray(selection)
    ? selection
    : String(selection).split(/\s+/).filter(Boolean);
  const excludes = fields.filter((field) => field.startsWith('-')).map((field) => field.slice(1));
  const includes = fields.filter((field) => !field.startsWith('+') && !field.startsWith('-'));
  let result;
  if (includes.length) {
    result = {};
    for (const field of includes) {
      const value = getPath(document, field);
      if (value !== undefined) setPath(result, field, clone(value));
    }
    if (!fields.includes('-_id') && document._id !== undefined) result._id = document._id;
  } else {
    result = clone(document);
  }
  for (const field of excludes) unsetPath(result, field);
  return result;
};

const resolveExpression = (expression, document, variables = {}) => {
  if (typeof expression === 'string') {
    if (expression.startsWith('$$')) {
      const [variable, ...path] = expression.slice(2).split('.');
      const value = variables[variable];
      return path.length ? getPath(value, path.join('.')) : value;
    }
    return expression.startsWith('$') ? getPath(document, expression.slice(1)) : expression;
  }
  if (expression instanceof Date || expression === null || typeof expression !== 'object') return expression;
  if (Array.isArray(expression)) return expression.map((item) => resolveExpression(item, document, variables));

  const [operator, operand] = Object.entries(expression)[0] || [];
  const values = Array.isArray(operand)
    ? operand.map((item) => resolveExpression(item, document, variables))
    : undefined;
  switch (operator) {
    case '$literal': return operand;
    case '$ifNull': {
      const options = values || [resolveExpression(operand, document, variables)];
      return options.find((value) => value !== null && value !== undefined) ?? null;
    }
    case '$reduce': {
      const input = resolveExpression(operand.input, document, variables);
      if (input == null) return null;
      if (!Array.isArray(input)) throw new TypeError('$reduce input must resolve to an array');
      return input.reduce((value, item) => resolveExpression(operand.in, document, {
        ...variables,
        value,
        this: item
      }), resolveExpression(operand.initialValue, document, variables));
    }
    case '$eq': return equal(values[0], values[1]);
    case '$ne': return !equal(values[0], values[1]);
    case '$gt': return compare(values[0], values[1]) > 0;
    case '$gte': return compare(values[0], values[1]) >= 0;
    case '$lt': return compare(values[0], values[1]) < 0;
    case '$lte': return compare(values[0], values[1]) <= 0;
    case '$in': return (Array.isArray(values[1]) ? values[1] : []).some((value) => equal(values[0], value));
    case '$and': return values.every(Boolean);
    case '$or': return values.some(Boolean);
    case '$not': return !resolveExpression(operand[0], document, variables);
    case '$cond': {
      const args = Array.isArray(operand) ? operand : [operand.if, operand.then, operand.else];
      return resolveExpression(args[0], document, variables)
        ? resolveExpression(args[1], document, variables)
        : resolveExpression(args[2], document, variables);
    }
    case '$multiply': return values.reduce((total, value) => total * (Number(value) || 0), 1);
    case '$add': return values.reduce((total, value) => total + Number(value), 0);
    case '$subtract': {
      const [left, right] = values;
      return left instanceof Date || right instanceof Date || isDateLike(left) || isDateLike(right)
        ? new Date(left).getTime() - new Date(right).getTime()
        : Number(left) - Number(right);
    }
    case '$divide': return Number(values[0]) / Number(values[1]);
    case '$round': {
      const precision = Number(values[1]) || 0;
      const factor = 10 ** precision;
      return Math.round(Number(values[0]) * factor) / factor;
    }
    case '$arrayElemAt': {
      const array = Array.isArray(values[0]) ? values[0] : [];
      return array[Number(values[1])];
    }
    case '$size': return Array.isArray(resolveExpression(operand, document, variables))
      ? resolveExpression(operand, document, variables).length : null;
    case '$toLong': return Number(resolveExpression(operand, document, variables));
    case '$dateToString': {
      const { format, date, timezone } = operand;
      const dateValue = resolveExpression(date, document, variables);
      if (!dateValue) return null;
      const parsed = new Date(dateValue);
      const offset = typeof timezone === 'string' && /^\+\d{2}:\d{2}$/.test(timezone)
        ? Number(timezone.slice(1, 3)) * 60 + Number(timezone.slice(4, 6))
        : 0;
      const shifted = new Date(parsed.getTime() + offset * 60000);
      const parts = {
        '%Y': String(shifted.getUTCFullYear()),
        '%m': String(shifted.getUTCMonth() + 1).padStart(2, '0'),
        '%d': String(shifted.getUTCDate()).padStart(2, '0'),
        '%H': String(shifted.getUTCHours()).padStart(2, '0'),
        '%M': String(shifted.getUTCMinutes()).padStart(2, '0'),
        '%S': String(shifted.getUTCSeconds()).padStart(2, '0')
      };
      return Object.entries(parts).reduce((result, [token, replacement]) =>
        result.replace(new RegExp(token, 'g'), replacement), format);
    }
    default: {
      const result = {};
      for (const [key, value] of Object.entries(expression)) {
        result[key] = resolveExpression(value, document, variables);
      }
      return result;
    }
  }
};

const aggregate = async (documents, pipeline, model) => {
  let rows = documents.map(clone);
  for (const stage of pipeline) {
    const [operator, spec] = Object.entries(stage)[0] || [];
    if (operator === '$match') {
      rows = rows.filter((row) => matches(row, spec));
    } else if (operator === '$sort') {
      const entries = Object.entries(spec);
      rows.sort((a, b) => {
        for (const [field, direction] of entries) {
          const result = compare(getPath(a, field), getPath(b, field)) || 0;
          if (result) return result * direction;
        }
        return 0;
      });
    } else if (operator === '$limit') {
      rows = rows.slice(0, spec);
    } else if (operator === '$skip') {
      rows = rows.slice(spec);
    } else if (operator === '$unwind') {
      const path = typeof spec === 'string' ? spec : spec.path;
      const field = path.replace(/^\$/, '');
      const preserve = typeof spec === 'object' && spec.preserveNullAndEmptyArrays;
      rows = rows.flatMap((row) => {
        const value = getPath(row, field);
        if (Array.isArray(value) && value.length) {
          return value.map((entry) => {
            const expanded = clone(row);
            setPath(expanded, field, entry);
            return expanded;
          });
        }
        if (preserve) return [row];
        return [];
      });
    } else if (operator === '$lookup') {
      const foreignModel = modelRegistry.get(spec.from);
      const foreignRows = foreignModel ? await foreignModel._all() : [];
      rows = rows.map((row) => {
        const localValue = getPath(row, spec.localField);
        const matchesFound = foreignRows.filter((foreign) =>
          equal(getPath(foreign, spec.foreignField), localValue));
        const expanded = clone(row);
        setPath(expanded, spec.as, matchesFound);
        return expanded;
      });
    } else if (operator === '$addFields' || operator === '$set') {
      rows = rows.map((row) => {
        const expanded = clone(row);
        for (const [field, expression] of Object.entries(spec)) {
          setPath(expanded, field, resolveExpression(expression, row));
        }
        return expanded;
      });
    } else if (operator === '$project') {
      rows = rows.map((row) => {
        const include = Object.entries(spec).filter(([, value]) => value === 1 || value === true);
        const hasInclude = include.length > 0 || Object.values(spec).some((value) => value !== 0 && value !== false);
        const projected = hasInclude ? {} : clone(row);
        for (const [field, expression] of Object.entries(spec)) {
          if (expression === 0 || expression === false) unsetPath(projected, field);
          else if (expression === 1 || expression === true) {
            const value = getPath(row, field);
            if (value !== undefined) setPath(projected, field, clone(value));
          } else {
            setPath(projected, field, resolveExpression(expression, row));
          }
        }
        if (hasInclude && spec._id !== 0 && row._id !== undefined) projected._id = row._id;
        return projected;
      });
    } else if (operator === '$group') {
      const groups = new Map();
      for (const row of rows) {
        const id = resolveExpression(spec._id, row);
        const key = JSON.stringify(id);
        if (!groups.has(key)) {
          const entry = { _id: id };
          for (const [field, accumulator] of Object.entries(spec)) {
            if (field !== '_id' && accumulator && accumulator.$avg !== undefined) entry[field] = { sum: 0, count: 0 };
            else if (field !== '_id' && accumulator && accumulator.$push !== undefined) entry[field] = [];
            else if (field !== '_id' && accumulator && accumulator.$addToSet !== undefined) entry[field] = [];
            else if (field !== '_id' && accumulator && accumulator.$first !== undefined) entry[field] = undefined;
            else if (field !== '_id') entry[field] = 0;
          }
          groups.set(key, entry);
        }
        const entry = groups.get(key);
        for (const [field, accumulator] of Object.entries(spec)) {
          if (field === '_id') continue;
          if (accumulator.$sum !== undefined) {
            const value = accumulator.$sum === 1 ? 1 : resolveExpression(accumulator.$sum, row);
            entry[field] += Number(value) || 0;
          } else if (accumulator.$avg !== undefined) {
            const value = resolveExpression(accumulator.$avg, row);
            if (value !== null && value !== undefined && Number.isFinite(Number(value))) {
              entry[field].sum += Number(value);
              entry[field].count += 1;
            }
          } else if (accumulator.$push !== undefined) {
            entry[field].push(resolveExpression(accumulator.$push, row));
          } else if (accumulator.$addToSet !== undefined) {
            const value = resolveExpression(accumulator.$addToSet, row);
            if (!entry[field].some((existing) => equal(existing, value))) entry[field].push(value);
          } else if (accumulator.$first !== undefined && entry[field] === undefined) {
            entry[field] = resolveExpression(accumulator.$first, row, { ROOT: row });
          } else if (accumulator.$max !== undefined) {
            const value = resolveExpression(accumulator.$max, row);
            if (entry[field] === 0 || compare(entry[field], value) < 0) entry[field] = value;
          } else if (accumulator.$min !== undefined) {
            const value = resolveExpression(accumulator.$min, row);
            if (entry[field] === 0 || compare(entry[field], value) > 0) entry[field] = value;
          }
        }
      }
      rows = [...groups.values()].map((entry) => {
        for (const value of Object.values(entry)) {
          if (value && typeof value === 'object' && !Array.isArray(value) && 'sum' in value && 'count' in value) {
            const field = Object.keys(entry).find((key) => entry[key] === value);
            entry[field] = value.count ? value.sum / value.count : null;
          }
        }
        return entry;
      });
    } else if (operator === '$facet') {
      const result = {};
      for (const [field, subPipeline] of Object.entries(spec)) {
        result[field] = await aggregate(rows, subPipeline, model);
      }
      rows = [result];
    } else if (operator === '$count') {
      rows = rows.length ? [{ [spec]: rows.length }] : [];
    }
  }
  return rows;
};

const SQL_FILTER_OPERATORS = new Set([
  '$eq', '$ne', '$gt', '$gte', '$lt', '$lte', '$in', '$nin', '$exists', '$regex', '$options'
]);

const getSqlPrefilter = (filter = {}) => {
  const subset = {};

  for (const [field, condition] of Object.entries(filter)) {
    if (field === '$and' && Array.isArray(condition)) {
      const children = condition.map(getSqlPrefilter).filter(Boolean);
      if (children.length) subset.$and = children;
      continue;
    }

    if (field.startsWith('$') || field.includes('.')) continue;
    if (condition && typeof condition === 'object'
      && !(condition instanceof Date)
      && !(condition instanceof RegExp)
      && !Array.isArray(condition)) {
      const operators = Object.keys(condition);
      if (!operators.length || operators.some((operator) =>
        !operator.startsWith('$') || !SQL_FILTER_OPERATORS.has(operator))) continue;
    }

    subset[field] = condition;
  }

  return Object.keys(subset).length ? subset : null;
};

const createModel = (name, options = {}) => {
  const collection = options.collection || `${name.toLowerCase()}s`;
  const table = TABLES[name];
  if (!table) throw new Error(`No normalized MySQL table configured for model ${name}`);
  const defaults = options.defaults || {};
  const dateFields = (options.dateFields || []).map((field) => field.split('.').pop());
  const uniqueFields = options.uniqueFields || [];

  const prepare = (input = {}) => {
    const now = new Date();
    const values = Object.fromEntries(
      Object.entries(clone(input)).filter(([, value]) => value !== undefined)
    );
    const defaultValues = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [
      key,
      typeof value === 'function' ? value() : clone(value)
    ]));
    const result = { ...defaultValues, ...values };
    if (!result.createdAt) result.createdAt = now;
    result.updatedAt = now;
    if (options.timestamps) {
      if (!result.createdAt) result.createdAt = now;
    }
    if (result._id === undefined) result._id = objectId();
    if (name === 'Order') {
      if (result.deliveryTime !== undefined) result.deliveryTime = String(result.deliveryTime);
      result.items = (result.items || []).map((item) => ({ _id: item._id || objectId(), ...item }));
      result.statusHistory = (result.statusHistory || []).map((item) => ({ _id: item._id || objectId(), ...item }));
    }
    if (name === 'Ingredient') {
      result.purchases = (result.purchases || []).map((item) => ({ _id: item._id || objectId(), ...item }));
    }
    return result;
  };

  const reviveDocument = (record) => {
    const doc = new Document(Model, revive(record, '', dateFields));
    if (Array.isArray(doc.purchases)) {
      Object.defineProperty(doc.purchases, 'id', {
        enumerable: false,
        value: (id) => doc.purchases.find((item) => String(item._id) === String(id)) || null
      });
    }
    return doc;
  };

  const fieldsFor = (record) => {
    const aliases = COLUMN_FIELDS[name] || {};
    const fieldToColumn = Object.fromEntries(Object.entries(aliases).map(([column, field]) => [field, column]));
    const fields = {};
    for (const [field, value] of Object.entries(record)) {
      if (field.startsWith('_') && field !== '_id') continue;
      if (['items', 'statusHistory', 'purchases', 'ingredients', 'extraPermissions',
        'deniedPermissions', 'pageAccessOverrides', 'deliveryAddress', 'notificationsSent',
        'assignedAt', 'totalItems', 'totalPrice'].includes(field)) continue;
      let column = fieldToColumn[field] || toSnake(field);
      if (name === 'Order' && field === 'deliveryDuration') continue;
      if (name === 'MenuItem' && field === 'category') column = 'category_id';
      if (name === 'Ingredient' && field === 'category') column = 'category_name';
      if (name === 'Ingredient' && field === 'unit') column = 'unit_label';
      if (name === 'Ingredient' && field === 'supplier') column = 'supplier_name';
      if (name === 'Order' && field === 'change') column = 'change_amount';
      fields[column] = asDbValue(value);
    }
    if (name === 'Order') {
      fields.assigned_at_chef = record.assignedAt && record.assignedAt.chef || null;
      fields.assigned_at_delivery = record.assignedAt && record.assignedAt.delivery || null;
      fields.assigned_at_waiter = record.assignedAt && record.assignedAt.waiter || null;
    }
    return fields;
  };

  const insertChildRows = async (connection, childTable, ownerColumn, ownerId, rows) => {
    await connection.query(`DELETE FROM \`${childTable}\` WHERE \`${ownerColumn}\` = ?`, [ownerId]);
    for (const row of rows) {
      const columns = Object.keys(row);
      await connection.query(
        `INSERT INTO \`${childTable}\` (${columns.map((column) => `\`${column}\``).join(', ')})
         VALUES (${columns.map(() => '?').join(', ')})`,
        columns.map((column) => asDbValue(row[column]) ?? null)
      );
    }
  };

  const writeChildren = async (connection, doc) => {
    const id = String(doc._id);
    if (name === 'Order') {
      await insertChildRows(connection, 'order_items', 'order_id', id, (doc.items || []).map((item, position) => ({
        id: String(item._id || objectId()), order_id: id, menu_item_id: asDbValue(item.menuItem) || null,
        name: item.name || '', category: item.category || null, quantity: Number(item.quantity) || 0,
        price: Number(item.price) || 0, position
      })));
      await insertChildRows(connection, 'order_status_history', 'order_id', id, (doc.statusHistory || []).map((item, position) => ({
        id: String(item._id || objectId()), order_id: id, status: item.status || '',
        changed_by: asDbValue(item.changedBy) || null, changed_at: item.changedAt || null,
        notes: item.notes || null, position
      })));
      const flags = doc.notificationsSent || {};
      await connection.query(
        `INSERT INTO order_notification_flags
          (order_id, chef_assigned, delivery_assigned, order_ready, order_delivered)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE chef_assigned = VALUES(chef_assigned),
          delivery_assigned = VALUES(delivery_assigned), order_ready = VALUES(order_ready),
          order_delivered = VALUES(order_delivered)`,
        [id, Boolean(flags.chefAssigned), Boolean(flags.deliveryAssigned),
          Boolean(flags.orderReady), Boolean(flags.orderDelivered)]
      );
      const address = doc.deliveryAddress;
      await connection.query('DELETE FROM order_delivery_addresses WHERE order_id = ?', [id]);
      if (address && typeof address === 'object') {
        await connection.query(
          `INSERT INTO order_delivery_addresses
            (order_id, street, area, building, floor, city, additional_info)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, address.street || null, address.area || null, address.building || null,
            address.floor || null, address.city || null, address.additionalInfo || null]
        );
      }
    } else if (name === 'MenuItem') {
      const ingredients = await Promise.all((doc.ingredients || []).map(async (entry, position) => {
        const ingredientName = typeof entry === 'string' ? entry : entry.name || '';
        let ingredientId = asDbValue(entry && typeof entry === 'object' ? entry.ingredient || entry._id : null);
        if (!ingredientId && ingredientName) {
          const [matchesFound] = await connection.query('SELECT id FROM ingredients WHERE name = ? LIMIT 1', [ingredientName]);
          ingredientId = matchesFound[0] && matchesFound[0].id;
        }
        return {
          id: `${id}-${position}-${objectId()}`, menu_item_id: id,
          ingredient_id: ingredientId || null, ingredient_name: ingredientName, position
        };
      }));
      await insertChildRows(connection, 'menu_item_ingredients', 'menu_item_id', id, ingredients);
    } else if (name === 'Recipe' || name === 'RecipeVersion') {
      const ownerColumn = name === 'Recipe' ? 'recipe_id' : 'recipe_version_id';
      const rows = (doc.items || []).map((item, position) => ({
        id: String(item._id || objectId()), recipe_id: name === 'Recipe' ? id : null,
        recipe_version_id: name === 'RecipeVersion' ? id : null,
        ingredient_id: asDbValue(item.ingredient) || null, ingredient_name: item.ingredientName || '',
        unit_id: asDbValue(item.unit) || null, unit_abbreviation: item.unitAbbreviation || '',
        quantity: Number(item.quantity) || 0, notes: item.notes || null,
        unit_cost: Number(item.unitCost) || 0, total_cost: Number(item.totalCost) || 0, position
      }));
      await insertChildRows(connection, 'recipe_ingredients', ownerColumn, id, rows);
    } else if (name === 'PurchaseOrder') {
      await insertChildRows(connection, 'purchase_order_items', 'purchase_order_id', id,
        (doc.items || []).map((item, position) => ({
          id: String(item._id || objectId()), purchase_order_id: id,
          ingredient_id: asDbValue(item.ingredient) || null, ingredient_name: item.ingredientName || '',
          unit_id: asDbValue(item.unit) || null, unit_abbreviation: item.unitAbbreviation || '',
          ordered_quantity: Number(item.orderedQuantity) || 0,
          received_quantity: Number(item.receivedQuantity) || 0,
          unit_cost: Number(item.unitCost) || 0, total_cost: Number(item.totalCost) || 0,
          is_received: Boolean(item.isReceived), received_at: item.receivedAt || null,
          notes: item.notes || null, position
        })));
    } else if (name === 'Ingredient') {
      await insertChildRows(connection, 'ingredient_purchases', 'ingredient_id', id,
        (doc.purchases || []).map((item, position) => ({
          id: String(item._id || objectId()), ingredient_id: id,
          purchased_by: asDbValue(item.purchasedBy) || null, purchased_at: item.purchasedAt || null,
          quantity: item.quantity == null ? null : Number(item.quantity),
          unit_cost: item.unitCost == null ? null : Number(item.unitCost),
          supplier_name: item.supplier || null, notes: item.notes || null, position
        })));
    } else if (name === 'User') {
      const permissions = [
        ...(doc.extraPermissions || []).map((permission) => ({ user_id: id, permission: String(permission), permission_type: 'extra' })),
        ...(doc.deniedPermissions || []).map((permission) => ({ user_id: id, permission: String(permission), permission_type: 'denied' }))
      ];
      await insertChildRows(connection, 'user_permissions', 'user_id', id, permissions);
      const pageAccess = Object.entries(doc.pageAccessOverrides || {}).map(([page, value]) => ({
        user_id: id, page, can_read: value.canRead == null ? null : Boolean(value.canRead),
        can_write: value.canWrite == null ? null : Boolean(value.canWrite)
      }));
      await insertChildRows(connection, 'user_page_access', 'user_id', id, pageAccess);
    }
  };

  const rowsFrom = async (connection, lock = false, optionsArg = {}) => {
    const columnTypes = await getTableColumns(connection, table);
    const recentLimit = optionsArg.recentLimit;
    const orderByAndLimit = Number.isInteger(recentLimit)
      ? ' ORDER BY created_at DESC LIMIT ?'
      : '';
    const filter = optionsArg.filter
      ? compileSqlFilter(name, optionsArg.filter, name === 'Ingredient' ? 'i' : '')
      : { where: '', values: [] };
    const whereClause = filter.where ? ` WHERE ${filter.where}` : '';
    const limitClause = Number.isInteger(optionsArg.limit) ? ' LIMIT ?' : '';
    const lockClause = lock ? ' FOR UPDATE' : '';
    const selectSql = name === 'Ingredient'
      ? `SELECT i.*, category.name AS resolved_category_name,
          unit.abbreviation AS resolved_unit_label, supplier.name AS resolved_supplier_name
         FROM ingredients i
         LEFT JOIN ingredient_categories category ON category.id = i.category_id
         LEFT JOIN units_of_measure unit ON unit.id = i.unit_id
         LEFT JOIN suppliers supplier ON supplier.id = i.supplier_id`
      : `SELECT * FROM \`${table}\``;
    const orderedSelectSql = `${selectSql}${whereClause}${orderByAndLimit}${limitClause}${lockClause}`;
    const params = [
      ...filter.values,
      ...(Number.isInteger(recentLimit) ? [recentLimit] : []),
      ...(Number.isInteger(optionsArg.limit) ? [optionsArg.limit] : [])
    ];
    const [rows] = await connection.query(orderedSelectSql, params);
    const documents = rows.map((row) => mapRow(name, row, columnTypes));
    if (name === 'Ingredient') {
      documents.forEach((doc, index) => {
        doc.category = doc.category || rows[index].resolved_category_name || null;
        doc.unit = doc.unit || rows[index].resolved_unit_label || null;
        doc.supplier = doc.supplier || rows[index].resolved_supplier_name || null;
        delete doc.resolvedCategoryName;
        delete doc.resolvedUnitLabel;
        delete doc.resolvedSupplierName;
      });
    }
    if (!documents.length) return documents;
    const ids = documents.map((doc) => String(doc._id));
    const loadChildren = async (childTable, foreignKey, mapper) => {
      const values = new Map(ids.map((id) => [id, []]));
      for (let offset = 0; offset < ids.length; offset += 500) {
        const batch = ids.slice(offset, offset + 500);
        const [children] = await connection.query(
          `SELECT * FROM \`${childTable}\` WHERE \`${foreignKey}\` IN (${batch.map(() => '?').join(', ')}) ORDER BY position`,
          batch
        );
        for (const child of children) values.get(String(child[foreignKey])).push(mapper(child));
      }
      return values;
    };
    if (name === 'Order') {
      const [items, history, flags, addresses] = await Promise.all([
        loadChildren('order_items', 'order_id', (row) => ({
          _id: row.id, menuItem: row.menu_item_id, name: row.name, category: row.category,
          quantity: Number(row.quantity), price: Number(row.price)
        })),
        loadChildren('order_status_history', 'order_id', (row) => ({
          _id: row.id, status: row.status, changedBy: row.changed_by,
          changedAt: row.changed_at, notes: row.notes
        })),
        connection.query(`SELECT * FROM order_notification_flags WHERE order_id IN (${ids.map(() => '?').join(', ')})`, ids),
        connection.query(`SELECT * FROM order_delivery_addresses WHERE order_id IN (${ids.map(() => '?').join(', ')})`, ids)
      ]);
      const flagMap = new Map(flags[0].map((row) => [String(row.order_id), {
        chefAssigned: Boolean(row.chef_assigned), deliveryAssigned: Boolean(row.delivery_assigned),
        orderReady: Boolean(row.order_ready), orderDelivered: Boolean(row.order_delivered)
      }]));
      const addressMap = new Map(addresses[0].map((row) => [String(row.order_id), {
        street: row.street, area: row.area, building: row.building, floor: row.floor,
        city: row.city, additionalInfo: row.additional_info
      }]));
      documents.forEach((doc) => {
        doc.items = items.get(String(doc._id));
        doc.statusHistory = history.get(String(doc._id));
        doc.notificationsSent = flagMap.get(String(doc._id)) || {
          chefAssigned: false, deliveryAssigned: false, orderReady: false, orderDelivered: false
        };
        doc.deliveryAddress = addressMap.get(String(doc._id));
      });
    } else if (name === 'MenuItem') {
      const ingredients = await loadChildren('menu_item_ingredients', 'menu_item_id', (row) => row.ingredient_name);
      documents.forEach((doc) => { doc.ingredients = ingredients.get(String(doc._id)); });
      const [categories] = await connection.query(
        `SELECT mi.id, mc.value FROM menu_items mi LEFT JOIN menu_categories mc ON mc.id = mi.category_id
         WHERE mi.id IN (${ids.map(() => '?').join(', ')})`,
        ids
      );
      const categoryMap = new Map(categories.map((row) => [String(row.id), row.value]));
      documents.forEach((doc) => {
        const row = rows.find((entry) => String(entry.id) === String(doc._id));
        doc.category = categoryMap.get(String(doc._id)) || (row && row.category_id) || null;
      });
    } else if (name === 'Recipe' || name === 'RecipeVersion') {
      const ownerColumn = name === 'Recipe' ? 'recipe_id' : 'recipe_version_id';
      const items = await loadChildren('recipe_ingredients', ownerColumn, (row) => ({
        _id: row.id, ingredient: row.ingredient_id, ingredientName: row.ingredient_name,
        unit: row.unit_id, unitAbbreviation: row.unit_abbreviation,
        quantity: Number(row.quantity), notes: row.notes, unitCost: Number(row.unit_cost),
        totalCost: Number(row.total_cost)
      }));
      documents.forEach((doc) => { doc.items = items.get(String(doc._id)); });
    } else if (name === 'PurchaseOrder') {
      const items = await loadChildren('purchase_order_items', 'purchase_order_id', (row) => ({
        _id: row.id, ingredient: row.ingredient_id, ingredientName: row.ingredient_name,
        unit: row.unit_id, unitAbbreviation: row.unit_abbreviation,
        orderedQuantity: Number(row.ordered_quantity), receivedQuantity: Number(row.received_quantity),
        unitCost: Number(row.unit_cost), totalCost: Number(row.total_cost),
        isReceived: Boolean(row.is_received), receivedAt: row.received_at, notes: row.notes
      }));
      documents.forEach((doc) => { doc.items = items.get(String(doc._id)); });
    } else if (name === 'Ingredient') {
      const purchases = await loadChildren('ingredient_purchases', 'ingredient_id', (row) => ({
        _id: row.id, purchasedBy: row.purchased_by, purchasedAt: row.purchased_at,
        quantity: row.quantity == null ? null : Number(row.quantity),
        unitCost: row.unit_cost == null ? null : Number(row.unit_cost),
        supplier: row.supplier_name, notes: row.notes
      }));
      documents.forEach((doc) => { doc.purchases = purchases.get(String(doc._id)); });
    } else if (name === 'User') {
      const [permissions, pageAccess] = await Promise.all([
        connection.query(`SELECT * FROM user_permissions WHERE user_id IN (${ids.map(() => '?').join(', ')})`, ids),
        connection.query(`SELECT * FROM user_page_access WHERE user_id IN (${ids.map(() => '?').join(', ')})`, ids)
      ]);
      const permissionMap = new Map(ids.map((id) => [id, { extra: [], denied: [] }]));
      permissions[0].forEach((row) => {
        const values = permissionMap.get(String(row.user_id));
        if (row.permission_type === 'extra') values.extra.push(row.permission);
        if (row.permission_type === 'denied') values.denied.push(row.permission);
      });
      const accessMap = new Map(ids.map((id) => [id, {}]));
      pageAccess[0].forEach((row) => {
        accessMap.get(String(row.user_id))[row.page] = {
          canRead: row.can_read == null ? null : Boolean(row.can_read),
          canWrite: row.can_write == null ? null : Boolean(row.can_write)
        };
      });
      documents.forEach((doc) => {
        const userPermissions = permissionMap.get(String(doc._id));
        doc.extraPermissions = userPermissions.extra;
        doc.deniedPermissions = userPermissions.denied;
        doc.pageAccessOverrides = accessMap.get(String(doc._id));
      });
    }
    return documents;
  };

  const saveRecord = async (record, sessionConnection) => {
    const doc = prepare(record);
    if (options.validate) {
      try {
        options.validate(doc);
      } catch (error) {
        if (error.name === 'Error') error.name = 'ValidationError';
        throw error;
      }
    }
    const connection = sessionConnection || await database.getConnection();
    const closeConnection = !sessionConnection;
    try {
      if (!sessionConnection) await connection.beginTransaction();
      for (const field of uniqueFields) {
        const value = getPath(doc, field);
        if (value === undefined || value === null || value === '') continue;
        const uniqueColumn = columnForField(name, field);
        const [existingRows] = await connection.query(
          `SELECT 1 FROM \`${table}\` WHERE \`${uniqueColumn}\` = ? AND id <> ? LIMIT 1`,
          [asDbValue(value), String(doc._id)]
        );
        if (existingRows.length) {
          const error = new Error(`Duplicate value for ${field}`);
          error.code = 11000;
          error.keyPattern = { [field]: 1 };
          throw error;
        }
      }
      const columns = await getTableColumns(connection, table);
      const values = fieldsFor(doc);
      values.id = String(doc._id);
      values.created_at = doc.createdAt;
      values.updated_at = doc.updatedAt;
      if (name === 'MenuItem') {
        const category = doc.category;
        if (category != null) {
          const [categoryRows] = await connection.query(
            'SELECT id FROM menu_categories WHERE id = ? OR value = ? OR name = ? LIMIT 1',
            [String(category), String(category), String(category)]
          );
          values.category_id = categoryRows[0] ? categoryRows[0].id : null;
        }
      }
      if (name === 'Ingredient') {
        const categoryValue = asDbValue(doc.categoryId || doc.category);
        const unitValue = asDbValue(doc.unitId || doc.unit);
        const supplierValue = asDbValue(doc.supplierId || doc.supplier);
        const [categoryRows] = categoryValue
          ? await connection.query('SELECT id FROM ingredient_categories WHERE id = ? OR name = ? LIMIT 1', [String(categoryValue), String(categoryValue)])
          : [[]];
        const [unitRows] = unitValue
          ? await connection.query('SELECT id, abbreviation FROM units_of_measure WHERE id = ? OR name = ? OR abbreviation = ? LIMIT 1', [String(unitValue), String(unitValue), String(unitValue)])
          : [[]];
        const [supplierRows] = supplierValue
          ? await connection.query('SELECT id FROM suppliers WHERE id = ? OR name = ? LIMIT 1', [String(supplierValue), String(supplierValue)])
          : [[]];
        values.category_id = categoryRows[0] ? categoryRows[0].id : null;
        values.unit_id = unitRows[0] ? unitRows[0].id : null;
        values.supplier_id = supplierRows[0] ? supplierRows[0].id : null;
        values.category_name = categoryRows[0] ? null : (doc.category || null);
        values.unit_label = unitRows[0] ? null : (doc.unit || null);
        values.supplier_name = supplierRows[0] ? null : (doc.supplier || null);
      }
      for (const column of Object.keys(values)) {
        if (!columns.has(column)) delete values[column];
      }
      const fieldNames = Object.keys(values);
      await connection.query(
        `INSERT INTO \`${table}\` (${fieldNames.map((field) => `\`${field}\``).join(', ')})
         VALUES (${fieldNames.map(() => '?').join(', ')})
         ON DUPLICATE KEY UPDATE ${fieldNames.filter((field) => field !== 'id')
    .map((field) => `\`${field}\` = VALUES(\`${field}\`)`).join(', ') || '`id` = VALUES(`id`)'} `,
        fieldNames.map((field) => asDbValue(values[field]) ?? null)
      );
      await writeChildren(connection, doc);
      if (!sessionConnection) await connection.commit();
      return reviveDocument(doc);
    } catch (error) {
      if (!sessionConnection) await connection.rollback();
      throw error;
    } finally {
      if (closeConnection) connection.release();
    }
  };

  class Document {
    constructor(model, values) {
      Object.assign(this, values);
      Object.defineProperty(this, '_model', { value: model, enumerable: false });
    }

    async save(optionsArg = {}) {
      const sessionConnection = optionsArg && optionsArg.session && optionsArg.session.connection;
      const saved = await saveRecord(this, sessionConnection);
      for (const key of Object.keys(this)) delete this[key];
      Object.assign(this, saved);
      return this;
    }

    async deleteOne() {
      const connection = await database.getConnection();
      try {
        await connection.query(
          `DELETE FROM \`${table}\` WHERE id = ?`,
          [String(this._id)]
        );
        return { deletedCount: 1 };
      } finally {
        connection.release();
      }
    }

    async populate(path, projection, recordsCache) {
      const parts = path.split('.');
      const field = parts.pop();
      const populateModel = options.populate && (options.populate[path] || options.populate[parts[0] || field]);
      if (!populateModel) return this;
      const foreignModel = modelRegistry.get(populateModel);
      if (!foreignModel) return this;
      let recordsById = recordsCache && recordsCache.get(foreignModel);
      if (!recordsById) {
        const records = await foreignModel._all();
        recordsById = new Map(records.map((record) => [String(record._id), record]));
        if (recordsCache) recordsCache.set(foreignModel, recordsById);
      }
      let parents = [this];
      for (const part of parts) {
        parents = parents.flatMap((parent) => {
          const value = parent && parent[part];
          return Array.isArray(value) ? value : value ? [value] : [];
        });
      }
      for (const parent of parents) {
        if (parent && parent[field]) {
          const record = recordsById.get(String(parent[field]));
          parent[field] = record ? foreignModel._materialize(record, projection) : null;
        }
      }
      return this;
    }

    addStatusHistory(status, userId, notes = '') {
      this.statusHistory = this.statusHistory || [];
      this.statusHistory.push({ status, changedBy: userId, changedAt: new Date(), notes });
    }

    calculateCookingTime() {
      if (this.cookingStartedAt && this.cookingCompletedAt) {
        this.cookingTime = Math.round((this.cookingCompletedAt - this.cookingStartedAt) / 60000);
      }
    }

    calculateDeliveryTime() {
      if (this.deliveryStartedAt && this.deliveryCompletedAt) {
        this.deliveryTime = Math.round((this.deliveryCompletedAt - this.deliveryStartedAt) / 60000).toString();
      }
    }

    toObject() {
      const result = clone(this);
      if (name === 'Order') result.totalItems = (result.items || []).reduce((total, item) => total + Number(item.quantity || 0), 0);
      if (name === 'Ingredient') result.totalPrice = Number(result.unitPrice || 0) * Number(result.quantity || 0);
      return result;
    }

    toJSON() {
      const result = this.toObject();
      if (name === 'Order' && result.dailyOrderNumber) result.orderNumber = result.dailyOrderNumber;
      return result;
    }
  }

  class Query {
    constructor(executor) {
      this.executor = executor;
      this.selection = null;
      this.sortSpec = null;
      this.skipCount = 0;
      this.limitCount = null;
      this.populates = [];
      this.isLean = false;
      this.connection = null;
      this.promise = null;
    }
    select(fields) { this.selection = fields; return this; }
    sort(spec) { this.sortSpec = spec; return this; }
    skip(count) { this.skipCount = Number(count) || 0; return this; }
    limit(count) { this.limitCount = Number(count); return this; }
    populate(path, fields) {
      if (typeof path === 'object') this.populates.push(path);
      else this.populates.push({ path, select: fields });
      return this;
    }
    lean() { this.isLean = true; return this; }
    session(session) { this.connection = session && session.connection; return this; }
    then(resolve, reject) { return this.exec().then(resolve, reject); }
    catch(reject) { return this.exec().catch(reject); }
    finally(callback) { return this.exec().finally(callback); }
    async exec() {
      if (!this.promise) this.promise = this.run();
      return this.promise;
    }
    async run() {
      let result = await this.executor(this.connection);
      const list = Array.isArray(result) ? result : result == null ? [] : [result];
      let output = list.map((doc) => doc instanceof Document ? doc : reviveDocument(doc));
      if (this.sortSpec) {
        const entries = Object.entries(this.sortSpec);
        output = output.slice().sort((a, b) => {
          for (const [field, direction] of entries) {
            const order = compare(getPath(a, field), getPath(b, field)) || 0;
            if (order) return order * direction;
          }
          return 0;
        });
      }
      if (this.skipCount) output = output.slice(this.skipCount);
      if (this.limitCount !== null) output = output.slice(0, this.limitCount);
      const recordsCache = new Map();
      for (const populate of this.populates) {
        for (const doc of output) await doc.populate(populate.path, populate.select, recordsCache);
      }
      output = output.map((doc) => {
        const hidden = Model.hiddenFields || [];
        const selected = this.selection
          ? (Array.isArray(this.selection) ? this.selection : String(this.selection).split(/\s+/))
          : [];
        const defaultHidden = hidden
          .filter((field) => !selected.includes(`+${field}`))
          .map((field) => `-${field}`);
        const userSelection = Array.isArray(this.selection) ? this.selection.join(' ') : this.selection;
        const value = project(doc, [...defaultHidden, userSelection].filter(Boolean).join(' '));
        return this.isLean ? value : reviveDocument(value);
      });
      if (Array.isArray(result)) return output;
      return output[0] || null;
    }
  }

  class Model {
    static get collection() { return { name: collection }; }
    static get modelName() { return name; }
    static get hiddenFields() { return options.hiddenFields || []; }
    static _materialize(record, selection) {
      const doc = reviveDocument(record);
      const selected = selection
        ? (Array.isArray(selection) ? selection : String(selection).split(/\s+/))
        : [];
      const defaultHidden = Model.hiddenFields
        .filter((field) => !selected.includes(`+${field}`))
        .map((field) => `-${field}`);
      const userSelection = Array.isArray(selection) ? selection.join(' ') : selection;
      return reviveDocument(project(doc, [...defaultHidden, userSelection].filter(Boolean).join(' ')));
    }
    static async _all(connection, optionsArg = {}) {
      const own = connection || await database.getConnection();
      try { return await rowsFrom(own, false, optionsArg); }
      finally { if (!connection) own.release(); }
    }
    static findRecent(limit = 10) {
      const recentLimit = Math.min(100, Math.max(1, Math.trunc(Number(limit) || 10)));
      return new Query((connection) => Model._all(connection, { recentLimit }));
    }
    static find(query = {}, projection) {
      const sqlPrefilter = getSqlPrefilter(query);
      const q = new Query(async (connection) =>
        (await Model._all(connection, sqlPrefilter ? { filter: sqlPrefilter } : undefined))
          .filter((doc) => matches(doc, query)));
      if (projection) q.select(projection);
      return q;
    }
    static findSql(query = {}, projection) {
      const q = new Query(async (connection) =>
        (await Model._all(connection, { filter: query })).filter((doc) => matches(doc, query)));
      if (projection) q.select(projection);
      return q;
    }
    static findOne(query = {}, projection) {
      const sqlPrefilter = getSqlPrefilter(query);
      const q = new Query(async (connection) =>
        (await Model._all(connection, sqlPrefilter ? { filter: sqlPrefilter } : undefined))
          .find((doc) => matches(doc, query)) || null);
      if (projection) q.select(projection);
      return q;
    }
    static findById(id, projection) {
      const q = new Query(async (connection) =>
        (await Model._all(connection)).find((doc) => String(doc._id) === String(id)) || null);
      if (projection) q.select(projection);
      return q;
    }
    static async create(values, optionsArg = {}) {
      const connection = optionsArg.session && optionsArg.session.connection;
      if (Array.isArray(values)) {
        return Promise.all(values.map((value) => saveRecord(value, connection)));
      }
      return saveRecord(values, connection);
    }
    static async insertMany(values, optionsArg = {}) {
      const connection = optionsArg.session && optionsArg.session.connection;
      return Promise.all(values.map((value) => saveRecord(value, connection)));
    }
    static async countDocuments(query = {}) {
      return (await Model._all()).filter((doc) => matches(doc, query)).length;
    }
    static async exists(query = {}) {
      const filter = compileSqlFilter(name, query);
      const [rows] = await database.pool.query(
        `SELECT 1 FROM \`${table}\` WHERE ${filter.where} LIMIT 1`,
        filter.values
      );
      return rows.length > 0;
    }
    static async deleteMany(query = {}) {
      const connection = await database.getConnection();
      try {
        await connection.beginTransaction();
        const filter = compileSqlFilter(name, query);
        const [result] = await connection.query(
          `DELETE FROM \`${table}\` WHERE ${filter.where}`,
          filter.values
        );
        await connection.commit();
        return { deletedCount: result.affectedRows || 0 };
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally { connection.release(); }
    }
    static findByIdAndDelete(id) {
      return new Query(async () => {
        const doc = await Model.findById(id);
        if (doc) await doc.deleteOne();
        return doc;
      });
    }
    static findByIdAndUpdate(id, update, optionsArg = {}) {
      return Model.findOneAndUpdate({ _id: id }, update, optionsArg);
    }
    static findOneAndUpdate(query, update, optionsArg = {}) {
      return new Query(async () => {
        const connection = optionsArg.session && optionsArg.session.connection
          ? optionsArg.session.connection : await database.getConnection();
        const ownConnection = !(optionsArg.session && optionsArg.session.connection);
        try {
          if (ownConnection) await connection.beginTransaction();
          const rows = await rowsFrom(connection, true, { filter: query, limit: 1 });
          let record = rows[0] || null;
          const before = record ? clone(record) : null;
          if (!record && optionsArg.upsert) {
            record = {};
            for (const [key, value] of Object.entries(query)) {
              if (!key.startsWith('$') && (!value || typeof value !== 'object' || value instanceof Date)) {
                setPath(record, key, value);
              }
            }
            record = prepare(record);
            applyUpdate(record, update);
          } else if (record) {
            record = clone(record);
            applyUpdate(record, update);
          }
          if (record) {
            const saved = await saveRecord(record, connection);
            record = optionsArg.new || optionsArg.returnDocument === 'after' ? saved : (before ? reviveDocument(before) : saved);
          }
          if (ownConnection) await connection.commit();
          return record;
        } catch (error) {
          if (ownConnection) await connection.rollback();
          throw error;
        } finally { if (ownConnection) connection.release(); }
      });
    }
    static async updateMany(query, update, optionsArg = {}) {
      const connection = optionsArg.session && optionsArg.session.connection
        ? optionsArg.session.connection : await database.getConnection();
      const ownConnection = !(optionsArg.session && optionsArg.session.connection);
      try {
        if (ownConnection) await connection.beginTransaction();
        const operators = Object.keys(update || {}).filter((key) => key.startsWith('$'));
        const updateOperators = operators.length ? update : { $set: update || {} };
        const assignments = [];
        const updateValues = [];
        for (const [operator, values] of Object.entries(updateOperators)) {
          if (operator === '$set') {
            for (const [field, value] of Object.entries(values)) {
              assignments.push(`\`${columnForField(name, field)}\` = ?`);
              updateValues.push(asDbValue(value) ?? null);
            }
          } else if (operator === '$unset') {
            for (const field of Object.keys(values)) {
              assignments.push(`\`${columnForField(name, field)}\` = NULL`);
            }
          } else if (operator === '$inc') {
            for (const [field, value] of Object.entries(values)) {
              const increment = Number(value);
              if (!Number.isFinite(increment)) {
                throw new TypeError(`Invalid increment value for ${field}`);
              }
              const column = `\`${columnForField(name, field)}\``;
              assignments.push(`${column} = COALESCE(${column}, 0) + ?`);
              updateValues.push(increment);
            }
          } else if (operator !== '$setOnInsert') {
            throw new TypeError(`Unsupported updateMany operator: ${operator}`);
          }
        }
        if (!assignments.length) {
          if (ownConnection) await connection.commit();
          return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
        }
        const columns = await getTableColumns(connection, table);
        if (columns.has('updated_at') && !assignments.some((assignment) => assignment.startsWith('`updated_at` ='))) {
          assignments.push('`updated_at` = ?');
          updateValues.push(new Date());
        }
        const filter = compileSqlFilter(name, query);
        const [result] = await connection.query(
          `UPDATE \`${table}\` SET ${assignments.join(', ')} WHERE ${filter.where}`,
          [...updateValues, ...filter.values]
        );
        const modifiedCount = result.affectedRows || 0;
        if (ownConnection) await connection.commit();
        return { acknowledged: true, matchedCount: modifiedCount, modifiedCount };
      } catch (error) {
        if (ownConnection) await connection.rollback();
        throw error;
      } finally { if (ownConnection) connection.release(); }
    }
    static async bulkWrite(operations, optionsArg = {}) {
      const connection = optionsArg.session && optionsArg.session.connection
        ? optionsArg.session.connection : await database.getConnection();
      const ownConnection = !(optionsArg.session && optionsArg.session.connection);
      try {
        if (ownConnection) await connection.beginTransaction();
        let modifiedCount = 0;
        for (const operation of operations) {
          if (operation.updateOne) {
            const { filter, update, upsert } = operation.updateOne;
            const rows = await rowsFrom(connection, true, { filter, limit: 1 });
            let record = rows[0] || null;
            if (!record && upsert) {
              record = {};
              for (const [key, value] of Object.entries(filter)) {
                if (!key.startsWith('$') && (!value || typeof value !== 'object' || value instanceof Date)) {
                  setPath(record, key, value);
                }
              }
              record = prepare(record);
              applyUpdate(record, update);
              await saveRecord(record, connection);
              modifiedCount += 1;
              continue;
            }
            if (record) {
              applyUpdate(record, update);
              await saveRecord(record, connection);
              modifiedCount += 1;
            }
          }
        }
        if (ownConnection) await connection.commit();
        return { acknowledged: true, modifiedCount, matchedCount: modifiedCount };
      } catch (error) {
        if (ownConnection) await connection.rollback();
        throw error;
      } finally { if (ownConnection) connection.release(); }
    }
    static async aggregate(pipeline = []) {
      const sqlPrefilter = pipeline[0]?.$match
        ? getSqlPrefilter(pipeline[0].$match)
        : null;
      const documents = await Model._all(undefined, sqlPrefilter ? { filter: sqlPrefilter } : undefined);
      return aggregate(documents, pipeline, Model);
    }
    static async startSession() {
      const connection = await database.getConnection();
      let inTransaction = false;
      let ended = false;
      const session = {
        connection,
        withTransaction: async (callback) => {
          if (ended) throw new Error('Cannot use an ended session');
          if (inTransaction) throw new Error('A transaction is already active');
          await connection.beginTransaction();
          inTransaction = true;
          let result;
          try {
            result = await callback(session);
          } catch (error) {
            try {
              await connection.rollback();
            } catch (rollbackError) {
              error.rollbackError = rollbackError;
            }
            inTransaction = false;
            throw error;
          }
          try {
            await connection.commit();
            inTransaction = false;
            return result;
          } catch (error) {
            try {
              await connection.rollback();
            } catch (rollbackError) {
              error.rollbackError = rollbackError;
            }
            inTransaction = false;
            throw error;
          }
        },
        endSession: async () => {
          if (ended) return;
          ended = true;
          try {
            if (inTransaction) await connection.rollback();
          } finally {
            inTransaction = false;
            connection.release();
          }
        }
      };
      return session;
    }
    static isValidObjectId(value) { return isValidObjectId(value); }
  }

  modelRegistry.set(name, Model);
  modelRegistry.set(collection, Model);
  modelRegistry.set(table, Model);
  return Model;
};

module.exports = { createModel, isValidObjectId, objectId };
