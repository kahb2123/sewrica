require('dotenv').config();

const crypto = require('crypto');
const database = require('../src/config/database');

const BATCH_SIZE = 250;
const idOf = (value) => {
  if (value && typeof value === 'object') return value._id || value.id || null;
  return value == null || value === '' ? null : String(value);
};
const text = (value, fallback = null) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'object') return fallback;
  return String(value);
};
const number = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const boolean = (value, fallback = false) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['false', '0', 'no'].includes(normalized)) return false;
    if (['true', '1', 'yes'].includes(normalized)) return true;
  }
  return Boolean(value);
};
const date = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
};
const documentId = (document, row) => String(idOf(document._id) || row.document_id);
const property = (document, ...keys) => {
  for (const key of keys) {
    if (document[key] !== undefined && document[key] !== null) return document[key];
  }
  return undefined;
};

const readDocuments = async (connection) => {
  const [rows] = await connection.query(
    `SELECT collection_name, document_id, document_json, created_at, updated_at
     FROM app_documents
     ORDER BY collection_name, document_id`
  );
  const collections = new Map();
  for (const row of rows) {
    const document = typeof row.document_json === 'string'
      ? JSON.parse(row.document_json)
      : row.document_json;
    if (!document || typeof document !== 'object' || Array.isArray(document)) {
      throw new Error(`Invalid document JSON for ${row.collection_name}/${row.document_id}`);
    }
    if (!document._id) document._id = row.document_id;
    if (!document.createdAt && row.created_at) document.createdAt = row.created_at;
    if (!document.updatedAt && row.updated_at) document.updatedAt = row.updated_at;
    if (!collections.has(row.collection_name)) collections.set(row.collection_name, []);
    collections.get(row.collection_name).push({ document, row });
  }
  return collections;
};

const rowsById = (collections) => {
  const result = new Map();
  for (const [collection, rows] of collections) {
    result.set(collection, new Set(rows.map(({ document, row }) => documentId(document, row))));
  }
  return result;
};

const loadValidParentIds = async (connection) => {
  const tables = [
    'users', 'menu_items', 'ingredients', 'units_of_measure',
    'orders', 'recipes', 'recipe_versions', 'purchase_orders'
  ];
  const result = new Map();
  for (const table of tables) {
    const [rows] = await connection.query(`SELECT id FROM \`${table}\``);
    result.set(table, new Set(rows.map(({ id }) => String(id))));
  }
  return result;
};

const reference = (collectionsById, collection, value) => {
  const id = idOf(value);
  return id && collectionsById.get(collection)?.has(String(id)) ? String(id) : null;
};
const findIdByName = (collections, collection, name) => {
  const normalized = String(name || '').trim().toLowerCase();
  if (!normalized) return null;
  const matches = collections.get(collection) || [];
  const match = matches.find(({ document }) => String(document.name || '').trim().toLowerCase() === normalized);
  return match ? String(match.document._id) : null;
};
const findUnitId = (collections, ids, value) => {
  const direct = reference(ids, 'unitofmeasures', value);
  if (direct) return direct;
  const unitName = String(value || '').trim().toLowerCase();
  if (!unitName) return null;
  const matches = collections.get('unitofmeasures') || [];
  const match = matches.find(({ document }) =>
    [document.name, document.abbreviation].some((candidate) =>
      String(candidate || '').trim().toLowerCase() === unitName));
  return match ? String(match.document._id) : null;
};
const ensureMenuCategories = async (connection, collections) => {
  const [existingRows] = await connection.query('SELECT value FROM menu_categories');
  const existing = new Set(existingRows.map(({ value }) => String(value)));
  const values = new Set((collections.get('menuitems') || [])
    .map(({ document }) => text(document.category, ''))
    .filter(Boolean));
  for (const value of values) {
    if (existing.has(value)) continue;
    const id = `legacy-${crypto.createHash('sha1').update(value).digest('hex')}`;
    await connection.query(
      `INSERT IGNORE INTO menu_categories (id, name, value) VALUES (?, ?, ?)`,
      [id, value, value]
    );
  }
  const [rows] = await connection.query('SELECT id, value FROM menu_categories');
  return new Map(rows.map(({ id, value }) => [String(value), String(id)]));
};
const timestampFields = (document) => ({
  created_at: date(document.createdAt),
  updated_at: date(document.updatedAt)
});

const entityMappers = [
  {
    collection: 'users',
    table: 'users',
    map: (d, id) => ({
      id, name: text(d.name, ''), email: text(d.email, ''), password: text(d.password, ''),
      phone: text(d.phone, ''), role: text(d.role, 'customer'),
      profile_image_url: text(d.profileImageUrl), is_active: boolean(d.isActive, true),
      ...timestampFields(d)
    })
  },
  {
    collection: 'menucategories',
    table: 'menu_categories',
    map: (d, id) => ({
      id, name: text(d.name, ''), value: text(d.value, ''),
      ...timestampFields(d)
    })
  },
  {
    collection: 'suppliers',
    table: 'suppliers',
    map: (d, id, context) => ({
      id, name: text(d.name, ''), contact_person: text(d.contactPerson, ''),
      phone: text(d.phone, ''), email: text(d.email, ''), address: text(d.address, ''),
      tin: text(d.tin, ''), is_active: boolean(d.isActive, true),
      notes: text(d.notes, ''), created_by: reference(context.ids, 'users', d.createdBy),
      created_by_name: text(d.createdByName), ...timestampFields(d)
    })
  },
  {
    collection: 'ingredientcategories',
    table: 'ingredient_categories',
    map: (d, id, context) => ({
      id, name: text(d.name, ''), name_am: text(d.nameAm, ''),
      description: text(d.description, ''), is_active: boolean(d.isActive, true),
      created_by: reference(context.ids, 'users', d.createdBy), ...timestampFields(d)
    })
  },
  {
    collection: 'unitofmeasures',
    table: 'units_of_measure',
    map: (d, id, context) => ({
      id, name: text(d.name, ''), abbreviation: text(d.abbreviation, ''),
      type: text(d.type, ''), base_unit: text(d.baseUnit, ''),
      conversion_factor: number(d.conversionFactor, 1),
      is_system: boolean(d.isSystem), is_active: boolean(d.isActive, true),
      created_by: reference(context.ids, 'users', d.createdBy), ...timestampFields(d)
    })
  },
  {
    collection: 'taxperiods',
    table: 'tax_periods',
    map: (d, id, context) => ({
      id, period_key: text(d.periodKey, ''), period_type: text(d.periodType, ''),
      start_date: date(d.startDate), end_date: date(d.endDate),
      status: text(d.status, 'open'), vat_output: number(d.vatOutput),
      vat_input: number(d.vatInput), vat_payable: number(d.vatPayable),
      taxable_sales: number(d.taxableSales), exempt_sales: number(d.exemptSales),
      zero_rated_sales: number(d.zeroRatedSales), estimated_income_tax: number(d.estimatedIncomeTax),
      filed_date: date(d.filedDate), filed_by: reference(context.ids, 'users', d.filedBy),
      notes: text(d.notes, ''), ...timestampFields(d)
    })
  },
  {
    collection: 'menuitems',
    table: 'menu_items',
    map: (d, id, context) => ({
      id, name: text(d.name, ''), name_am: text(d.nameAm, ''),
      description: text(d.description, ''), full_description: text(d.fullDescription, ''),
      price: number(d.price), category_id: context.menuCategoryIds.get(text(d.category, '')) || null,
      image: text(d.image, 'default-food.jpg'), spice_level: text(d.spiceLevel, ''),
      prep_time: text(d.prepTime, ''), calories: text(d.calories, ''),
      greek_text: text(d.greekText, ''), rating: d.rating == null ? null : number(d.rating),
      is_vegetarian: boolean(d.isVegetarian), is_spicy: boolean(d.isSpicy),
      is_popular: boolean(d.isPopular), is_signature: boolean(d.isSignature),
      is_available: boolean(d.isAvailable, true), stock_quantity: number(d.stockQuantity, 100),
      reorder_level: number(d.reorderLevel, 10), ...timestampFields(d)
    })
  },
  {
    collection: 'ingredients',
    table: 'ingredients',
    map: (d, id, context) => {
      const supplierValue = d.supplier;
      const supplierId = reference(context.ids, 'suppliers', supplierValue);
      const categoryValue = property(d, 'categoryId', 'category');
      const categoryId = reference(context.ids, 'ingredientcategories', categoryValue)
        || findIdByName(context.collections, 'ingredientcategories', categoryValue);
      const unitId = findUnitId(context.collections, context.ids, d.unit);
      return {
        id, name: text(d.name, ''), category_id: categoryId,
        category_name: categoryId ? null : (typeof categoryValue === 'string' ? categoryValue : text(categoryValue?.name)),
        unit_id: unitId, unit_label: unitId ? null : text(d.unit),
        quantity: number(d.quantity), unit_price: number(d.unitPrice),
        avg_cost: number(d.avgCost), reorder_level: number(d.reorderLevel),
        supplier_id: supplierId,
        supplier_name: supplierId ? null : (typeof supplierValue === 'string' ? supplierValue : text(supplierValue?.name)),
        is_archived: boolean(d.isArchived), archived_by: reference(context.ids, 'users', d.archivedBy),
        archived_by_name: text(d.archivedByName, ''), archived_at: date(d.archivedAt),
        archive_reason: text(d.archiveReason, ''), ...timestampFields(d)
      };
    }
  },
  {
    collection: 'unitconversions',
    table: 'unit_conversions',
    map: (d, id, context) => ({
      id, from_unit: text(d.fromUnit), to_unit: text(d.toUnit),
      from_unit_id: reference(context.ids, 'unitofmeasures', property(d, 'fromUnitId', 'fromUnit')),
      to_unit_id: reference(context.ids, 'unitofmeasures', property(d, 'toUnitId', 'toUnit')),
      conversion_factor: number(d.conversionFactor, 1), is_system: boolean(d.isSystem),
      created_by: reference(context.ids, 'users', d.createdBy), ...timestampFields(d)
    })
  },
  {
    collection: 'deliverymaterials',
    table: 'delivery_materials',
    map: (d, id, context) => ({
      id, name: text(d.name, ''), description: text(d.description, ''),
      category: text(d.category, 'other'), custom_category: text(d.customCategory, ''),
      price: number(d.price), quantity_in_stock: number(d.quantityInStock),
      is_active: boolean(d.isActive, true), created_by: reference(context.ids, 'users', d.createdBy),
      created_by_name: text(d.createdByName, ''), ...timestampFields(d)
    })
  },
  {
    collection: 'orders',
    table: 'orders',
    map: (d, id, context) => ({
      id, order_number: text(d.orderNumber, ''), daily_order_number: text(d.dailyOrderNumber),
      order_date_key: text(d.orderDateKey), customer_id: reference(context.ids, 'users', d.customer),
      created_by: reference(context.ids, 'users', d.createdBy),
      processed_by: reference(context.ids, 'users', d.processedBy),
      assigned_chef: reference(context.ids, 'users', d.assignedChef),
      assigned_delivery: reference(context.ids, 'users', d.assignedDelivery),
      assigned_waiter: reference(context.ids, 'users', d.assignedWaiter),
      customer_name: text(d.customerName, ''), customer_phone: text(d.customerPhone, ''),
      customer_email: text(d.customerEmail, ''), table_number: text(d.tableNumber, ''),
      order_name: text(d.orderName, ''), subtotal: number(d.subtotal),
      total_amount: number(d.totalAmount), amount_received: d.amountReceived == null ? null : number(d.amountReceived),
      change_amount: d.change == null ? null : number(d.change), payment_method: text(d.paymentMethod, ''),
      payment_status: text(d.paymentStatus, 'pending'), delivery_method: text(d.deliveryMethod, ''),
      delivery_time: text(d.deliveryTime, 'asap'), special_requests: text(d.specialRequests, ''),
      status: text(d.status, 'pending'), order_source: text(d.orderSource),
      stripe_payment_intent_id: text(d.stripePaymentIntentId), paid_at: date(d.paidAt),
      processed_at: date(d.processedAt), cooking_started_at: date(d.cookingStartedAt),
      cooking_completed_at: date(d.cookingCompletedAt), delivery_started_at: date(d.deliveryStartedAt),
      delivery_completed_at: date(d.deliveryCompletedAt), waiter_completed_at: date(d.waiterCompletedAt),
      cooking_time: d.cookingTime == null ? null : number(d.cookingTime),
      delivery_duration: text(d.deliveryTime), chef_accepted: boolean(d.chefAccepted),
      chef_accepted_at: date(d.chefAcceptedAt), chef_rejected: boolean(d.chefRejected),
      chef_rejected_at: date(d.chefRejectedAt), chef_notes: text(d.chefNotes, ''),
      delivery_accepted: boolean(d.deliveryAccepted), delivery_accepted_at: date(d.deliveryAcceptedAt),
      delivery_rejected: boolean(d.deliveryRejected), delivery_rejected_at: date(d.deliveryRejectedAt),
      chef_rejection_reason: text(d.chefRejectionReason), delivery_rejection_reason: text(d.deliveryRejectionReason),
      delivery_notes: text(d.deliveryNotes, ''), assigned_at_chef: date(d.assignedAt?.chef),
      assigned_at_delivery: date(d.assignedAt?.delivery), assigned_at_waiter: date(d.assignedAt?.waiter),
      processed_by_name: text(d.processedByName, ''), assigned_to: text(d.assignedTo),
      lottery_eligible: boolean(d.lotteryEligible, true),
      lottery_won: boolean(d.lotteryWon), lottery_prize_claimed: boolean(d.lotteryPrizeClaimed),
      lottery_prize_claimed_at: date(d.lotteryPrizeClaimedAt), lottery_ticket_number: text(d.lotteryTicketNumber) || null,
      lottery_prize: text(d.lotteryPrize), stock_deducted: boolean(d.stockDeducted),
      cogs_amount: d.cogsAmount == null ? null : number(d.cogsAmount),
      refund_reason: text(d.refundReason), refunded_at: date(d.refundedAt),
      guest_access_token_hash: text(d.guestAccessTokenHash), ...timestampFields(d)
    })
  },
  {
    collection: 'recipes',
    table: 'recipes',
    map: (d, id, context) => ({
      id, menu_item_id: reference(context.ids, 'menuitems', d.menuItem),
      menu_item_name: text(d.menuItemName, ''), menu_item_selling_price: number(d.menuItemSellingPrice),
      unit_abbreviation: text(d.unitAbbreviation, ''), notes: text(d.notes, ''),
      category: text(d.category, 'other'), prep_time: text(d.prepTime, ''),
      preparation_yield: number(d.preparationYield, 1), portion_size: text(d.portionSize, '1 portion'),
      instructions: text(d.instructions, ''), is_active: boolean(d.isActive, true),
      current_version: number(d.currentVersion, 1), created_by: reference(context.ids, 'users', d.createdBy),
      created_by_name: text(d.createdByName), updated_by: reference(context.ids, 'users', d.updatedBy),
      ...timestampFields(d)
    })
  },
  {
    collection: 'recipeversions',
    table: 'recipe_versions',
    map: (d, id, context) => ({
      id, recipe_id: reference(context.ids, 'recipes', d.recipe),
      version_number: number(d.versionNumber, 1), effective_date: date(d.effectiveDate),
      menu_item_name: text(d.menuItemName), menu_item_selling_price: number(d.menuItemSellingPrice),
      unit_abbreviation: text(d.unitAbbreviation, ''), unit_cost: number(d.unitCost),
      total_cost: number(d.totalCost), notes: text(d.notes, ''), category: text(d.category, 'other'),
      prep_time: text(d.prepTime, ''), preparation_yield: number(d.preparationYield, 1),
      portion_size: text(d.portionSize, '1 portion'), instructions: text(d.instructions, ''),
      total_recipe_cost: number(d.totalRecipeCost), gross_profit: number(d.grossProfit),
      food_cost_percent: number(d.foodCostPercent), gross_profit_margin_percent: number(d.grossProfitMarginPercent),
      change_reason: text(d.changeReason, ''), changed_by: reference(context.ids, 'users', d.changedBy),
      changed_by_name: text(d.changedByName, ''), ...timestampFields(d)
    })
  },
  {
    collection: 'purchaseorders',
    table: 'purchase_orders',
    map: (d, id, context) => ({
      id, purchase_order_number: text(d.purchaseOrderNumber, ''),
      supplier_id: reference(context.ids, 'suppliers', d.supplier),
      supplier_name: text(d.supplierName, ''), unit_abbreviation: text(d.unitAbbreviation, ''),
      received_quantity: number(d.receivedQuantity), total_cost: number(d.totalCost),
      is_received: boolean(d.isReceived), status: text(d.status, 'draft'),
      subtotal: number(d.subtotal), tax_amount: number(d.taxAmount),
      total_amount: number(d.totalAmount), payment_status: text(d.paymentStatus, 'pending'),
      amount_paid: number(d.amountPaid), invoice_number: text(d.invoiceNumber, ''),
      order_date: date(d.orderDate), expected_delivery_date: date(d.expectedDeliveryDate),
      received_date: date(d.receivedDate), notes: text(d.notes, ''),
      created_by: reference(context.ids, 'users', d.createdBy),
      created_by_name: text(d.createdByName, ''), received_by: reference(context.ids, 'users', d.receivedBy),
      ...timestampFields(d)
    })
  },
  {
    collection: 'taxrates',
    table: 'tax_rates',
    map: (d, id, context) => ({
      id, tax_type: text(d.taxType, ''), rate: number(d.rate),
      effective_from: date(d.effectiveFrom), effective_to: date(d.effectiveTo),
      is_active: boolean(d.isActive, true), legal_reference: text(d.legalReference, ''),
      notes: text(d.notes, ''), created_by: reference(context.ids, 'users', d.createdBy),
      ...timestampFields(d)
    })
  },
  {
    collection: 'taxsettings',
    table: 'tax_settings',
    map: (d, id, context) => ({
      id, business_name: text(d.businessName, ''), tin: text(d.tin, ''),
      vat_registration_status: text(d.vatRegistrationStatus, 'not_registered'),
      vat_registration_number: text(d.vatRegistrationNumber, ''), vat_rate: number(d.vatRate, 15),
      tax_period: text(d.taxPeriod, 'monthly'), taxpayer_category: text(d.taxpayerCategory, ''),
      price_includes_tax: boolean(d.priceIncludesTax, true),
      withholding_tax_rate: number(d.withholdingTaxRate), effective_date: date(d.effectiveDate),
      is_active: boolean(d.isActive, true), notes: text(d.notes, ''),
      updated_by: reference(context.ids, 'users', d.updatedBy),
      updated_by_name: text(d.updatedByName, ''), ...timestampFields(d)
    })
  },
  {
    collection: 'giveaways',
    table: 'giveaways',
    map: (d, id, context) => ({
      id, title: text(d.title, ''), description: text(d.description, ''),
      prize: text(d.prize, ''), image: text(d.image, ''), image_url: text(d.imageUrl, ''),
      image_public_id: text(d.imagePublicId, ''), start_date: date(d.startDate),
      end_date: date(d.endDate), is_active: boolean(d.isActive, true),
      created_by: reference(context.ids, 'users', d.createdBy), ...timestampFields(d)
    })
  },
  {
    collection: 'counters',
    table: 'counters',
    map: (d, id) => ({
      id, sequence: number(d.sequence), ...timestampFields(d)
    })
  },
  {
    collection: 'expenses',
    table: 'expenses',
    map: (d, id, context) => ({
      id, category: text(d.category, ''), description: text(d.description, ''),
      amount: number(d.amount), currency: text(d.currency, 'ETB'),
      expense_date: date(d.expenseDate), payment_method: text(d.paymentMethod, 'cash'),
      supplier: text(d.supplier, ''), receipt_number: text(d.receiptNumber, ''),
      notes: text(d.notes, ''), recorded_by: reference(context.ids, 'users', d.recordedBy),
      recorded_by_name: text(d.recordedByName), approved: boolean(d.approved),
      approved_by: reference(context.ids, 'users', d.approvedBy), ...timestampFields(d)
    })
  },
  {
    collection: 'financialtransactions',
    table: 'financial_transactions',
    map: (d, id, context) => ({
      id, transaction_number: text(d.transactionNumber, ''), type: text(d.type, ''),
      category: text(d.category, ''), description: text(d.description, ''),
      amount: number(d.amount), currency: text(d.currency, 'ETB'), date: date(d.date),
      payment_method: text(d.paymentMethod, 'cash'), reference_type: text(d.referenceType, ''),
      reference_id: text(idOf(d.referenceId)), reference_number: text(d.referenceNumber, ''),
      recorded_by: reference(context.ids, 'users', d.recordedBy),
      recorded_by_name: text(d.recordedByName), created_by: reference(context.ids, 'users', d.createdBy),
      reversal_of: null, is_reversed: boolean(d.isReversed), reversal_reason: text(d.reversalReason, ''),
      ...timestampFields(d)
    })
  },
  {
    collection: 'supplierpayments',
    table: 'supplier_payments',
    map: (d, id, context) => ({
      id, supplier_id: reference(context.ids, 'suppliers', d.supplier),
      supplier_name: text(d.supplierName, ''),
      purchase_order_id: reference(context.ids, 'purchaseorders', d.purchaseOrder),
      purchase_order_number: text(d.purchaseOrderNumber, ''), amount: number(d.amount),
      payment_method: text(d.paymentMethod, 'cash'), payment_date: date(d.paymentDate),
      reference_number: text(d.referenceNumber, ''), notes: text(d.notes, ''),
      recorded_by: reference(context.ids, 'users', d.recordedBy),
      recorded_by_name: text(d.recordedByName), ...timestampFields(d)
    })
  },
  {
    collection: 'taxtransactions',
    table: 'tax_transactions',
    map: (d, id, context) => ({
      id, tax_period_id: reference(context.ids, 'taxperiods', d.taxPeriod),
      transaction_type: text(d.transactionType, ''), reference_type: text(d.referenceType, ''),
      reference_id: text(idOf(d.referenceId), ''), reference_number: text(d.referenceNumber, ''),
      customer_tin: text(d.customerTin, ''), taxable_amount: number(d.taxableAmount),
      vat_rate: number(d.vatRate), vat_amount: number(d.vatAmount),
      is_exempt: boolean(d.isExempt), is_zero_rated: boolean(d.isZeroRated),
      is_input_tax_eligible: boolean(d.isInputTaxEligible), transaction_date: date(d.transactionDate),
      invoice_number: text(d.invoiceNumber, ''), fiscal_receipt_reference: text(d.fiscalReceiptReference, ''),
      created_by: reference(context.ids, 'users', d.createdBy),
      recorded_by: reference(context.ids, 'users', d.recordedBy), ...timestampFields(d)
    })
  },
  {
    collection: 'stockadjustments',
    table: 'stock_adjustments',
    map: (d, id, context) => ({
      id, ingredient_id: reference(context.ids, 'ingredients', d.ingredient),
      ingredient_name: text(d.ingredientName, ''), unit: text(d.unit, ''),
      unit_abbreviation: text(d.unitAbbreviation, ''), quantity: number(d.quantity),
      adjustment_type: text(d.adjustmentType, ''), unit_cost: number(d.unitCost),
      total_value: number(d.totalValue), reason: text(d.reason, ''),
      reason_label: text(d.reasonLabel, ''), previous_quantity: d.previousQuantity == null ? null : number(d.previousQuantity),
      new_quantity: d.newQuantity == null ? null : number(d.newQuantity), date: date(d.date),
      performed_by: reference(context.ids, 'users', d.performedBy),
      performed_by_name: text(d.performedByName, ''), order_id: reference(context.ids, 'orders', d.order),
      order_number: text(d.orderNumber, ''), notes: text(d.notes, ''), ...timestampFields(d)
    })
  },
  {
    collection: 'wasterecords',
    table: 'waste_records',
    map: (d, id, context) => ({
      id, ingredient_id: reference(context.ids, 'ingredients', d.ingredient),
      ingredient_name: text(d.ingredientName, ''), unit: text(d.unit, ''),
      unit_abbreviation: text(d.unitAbbreviation, ''), quantity: number(d.quantity),
      unit_cost: number(d.unitCost), total_loss_value: number(d.totalLossValue),
      reason: text(d.reason, ''), reason_label: text(d.reasonLabel, ''),
      date: date(d.date), responsible_employee: reference(context.ids, 'users', d.responsibleEmployee),
      responsible_employee_name: text(d.responsibleEmployeeName, ''),
      order_id: reference(context.ids, 'orders', d.order), order_number: text(d.orderNumber, ''),
      notes: text(d.notes, ''), ...timestampFields(d)
    })
  },
  {
    collection: 'materialrequests',
    table: 'material_requests',
    map: (d, id, context) => ({
      id, requested_by: reference(context.ids, 'users', d.requestedBy),
      requested_by_name: text(d.requestedByName, ''),
      material_id: reference(context.ids, 'deliverymaterials', d.material),
      material_name: text(d.materialName, ''), material_category: text(d.materialCategory, ''),
      custom_category: text(d.customCategory, ''), quantity: number(d.quantity),
      unit: text(d.unit, ''), unit_price: number(d.unitPrice),
      order_id: reference(context.ids, 'orders', d.orderId), order_number: text(d.orderNumber, ''),
      status: text(d.status, 'pending'), fulfilled_by: reference(context.ids, 'users', d.fulfilledBy),
      fulfilled_by_name: text(d.fulfilledByName, ''), fulfilled_at: date(d.fulfilledAt),
      returned_by: reference(context.ids, 'users', d.returnedBy),
      returned_by_name: text(d.returnedByName, ''), returned_at: date(d.returnedAt),
      notes: text(d.notes, ''), ...timestampFields(d)
    })
  },
  {
    collection: 'ingredientwithdrawals',
    table: 'ingredient_withdrawals',
    map: (d, id, context) => ({
      id, ingredient_id: reference(context.ids, 'ingredients', d.ingredient),
      ingredient_name: text(d.ingredientName, ''), unit: text(d.unit, ''),
      quantity: number(d.quantity), unit_price: number(d.unitPrice),
      total_value: number(d.totalValue), reason: text(d.reason, 'consumption'),
      note: text(d.note, ''), remaining_after: number(d.remainingAfter),
      performed_by: reference(context.ids, 'users', d.performedBy),
      performed_by_name: text(d.performedByName, ''), ...timestampFields(d)
    })
  }
];

const embeddedRows = (entries, parentId, namespace, mapEntry) => (Array.isArray(entries) ? entries : [])
  .map((entry, index) => {
    const sourceId = idOf(entry) || index;
    const childId = `${namespace}-${crypto.createHash('sha1')
      .update(`${parentId}\u0000${sourceId}\u0000${index}`).digest('hex')}`;
    return mapEntry(entry, index, childId);
  });

const upsertRows = async (connection, table, rows, logProgress = false) => {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
    const batch = rows.slice(offset, offset + BATCH_SIZE);
    const values = batch.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ');
    const updates = columns.filter((column) => column !== 'id')
      .map((column) => `\`${column}\` = VALUES(\`${column}\`)`);
    const sql = `INSERT INTO \`${table}\` (${columns.map((column) => `\`${column}\``).join(', ')})
      VALUES ${values}
      ON DUPLICATE KEY UPDATE ${updates.length ? updates.join(', ') : '`id` = VALUES(`id`)'}`;
    await connection.query(sql, batch.flatMap((row) => columns.map((column) => row[column] ?? null)));
    if (logProgress) {
      console.log(`Upserted ${Math.min(offset + batch.length, rows.length)}/${rows.length} rows into ${table}`);
    }
  }
};

const migrateChildren = async (connection, collections, context) => {
  const { ids } = context;
  const childTables = new Map();
  const registerOwner = (table, ownerTable, ownerColumn, ownerId) => {
    const validOwners = context.validParentIds.get(ownerTable);
    if (!validOwners?.has(String(ownerId))) {
      console.warn(`Skipped ${table} rows because parent ${ownerTable}/${ownerId} is missing`);
      return null;
    }

    if (!childTables.has(table)) {
      childTables.set(table, { rows: [], owners: new Map() });
    }
    const target = childTables.get(table);
    const ownerKey = `${ownerTable}:${ownerColumn}`;
    if (!target.owners.has(ownerKey)) {
      target.owners.set(ownerKey, { table: ownerTable, column: ownerColumn, ids: new Set() });
    }
    target.owners.get(ownerKey).ids.add(String(ownerId));
    return target;
  };
  const collectRows = (table, ownerTable, ownerColumn, ownerId, rows, nullableForeignKeys = []) => {
    const target = registerOwner(table, ownerTable, ownerColumn, ownerId);
    if (!target) return;
    for (const row of rows) {
      for (const { column, parentTable } of nullableForeignKeys) {
        if (row[column] != null && !context.validParentIds.get(parentTable)?.has(String(row[column]))) {
          row[column] = null;
        }
      }
      target.rows.push(row);
    }
  };

  for (const { document, row } of collections.get('menuitems') || []) {
    const parentId = documentId(document, row);
    const items = embeddedRows(document.ingredients, parentId, 'menu-ingredient', (entry, position, childId) => {
      const ingredientName = typeof entry === 'string' ? entry : text(entry?.name, '');
      return {
        id: childId, menu_item_id: parentId,
        ingredient_id: reference(ids, 'ingredients', entry?.ingredient || entry)
          || findIdByName(collections, 'ingredients', ingredientName),
        ingredient_name: ingredientName, position
      };
    });
    collectRows('menu_item_ingredients', 'menu_items', 'menu_item_id', parentId, items,
      [{ column: 'ingredient_id', parentTable: 'ingredients' }]);
  }

  for (const { document, row } of collections.get('orders') || []) {
    const parentId = documentId(document, row);
    const items = embeddedRows(document.items, parentId, 'order-item', (entry, position, childId) => ({
      id: childId, order_id: parentId,
      menu_item_id: reference(ids, 'menuitems', entry?.menuItem),
      name: text(entry?.name, ''), category: text(entry?.category),
      quantity: number(entry?.quantity), price: number(entry?.price), position
    }));
    collectRows('order_items', 'orders', 'order_id', parentId, items,
      [{ column: 'menu_item_id', parentTable: 'menu_items' }]);

    const history = embeddedRows(document.statusHistory, parentId, 'order-status', (entry, position, childId) => ({
      id: childId, order_id: parentId,
      status: text(entry?.status, ''), changed_by: reference(ids, 'users', entry?.changedBy),
      changed_at: date(entry?.changedAt), notes: text(entry?.notes, ''), position
    }));
    collectRows('order_status_history', 'orders', 'order_id', parentId, history,
      [{ column: 'changed_by', parentTable: 'users' }]);

    const notifications = document.notificationsSent || {};
    collectRows('order_notification_flags', 'orders', 'order_id', parentId, [{
      order_id: parentId, chef_assigned: boolean(notifications.chefAssigned),
      delivery_assigned: boolean(notifications.deliveryAssigned),
      order_ready: boolean(notifications.orderReady),
      order_delivered: boolean(notifications.orderDelivered)
    }]);

    const address = document.deliveryAddress;
    collectRows('order_delivery_addresses', 'orders', 'order_id', parentId,
      address && typeof address === 'object' ? [{
        order_id: parentId, street: text(address.street), area: text(address.area),
        building: text(address.building), floor: text(address.floor),
        city: text(address.city), additional_info: text(address.additionalInfo)
      }] : []);
  }

  for (const { document, row } of collections.get('recipes') || []) {
    const parentId = documentId(document, row);
    const items = embeddedRows(document.items, parentId, 'recipe-ingredient', (entry, position, childId) => ({
      id: childId, recipe_id: parentId, recipe_version_id: null,
      ingredient_id: reference(ids, 'ingredients', entry?.ingredient),
      ingredient_name: text(entry?.ingredientName, ''), unit_id: reference(ids, 'unitofmeasures', entry?.unit),
      unit_abbreviation: text(entry?.unitAbbreviation, ''), quantity: number(entry?.quantity),
      notes: text(entry?.notes, ''), unit_cost: number(entry?.unitCost),
      total_cost: number(entry?.totalCost), position
    }));
    collectRows('recipe_ingredients', 'recipes', 'recipe_id', parentId, items, [
        { column: 'recipe_id', parentTable: 'recipes' },
        { column: 'recipe_version_id', parentTable: 'recipe_versions' },
        { column: 'ingredient_id', parentTable: 'ingredients' },
        { column: 'unit_id', parentTable: 'units_of_measure' }
      ]);
  }

  const versionsWithoutRecipes = [];
  for (const { document, row } of collections.get('recipeversions') || []) {
    const parentId = documentId(document, row);
    const recipeId = reference(ids, 'recipes', document.recipe);
    if (!recipeId || !context.validParentIds.get('recipes')?.has(recipeId)) {
      versionsWithoutRecipes.push(parentId);
    }
    const items = embeddedRows(document.items, parentId, 'recipe-version-ingredient', (entry, position, childId) => ({
      id: childId, recipe_id: null, recipe_version_id: parentId,
      ingredient_id: reference(ids, 'ingredients', entry?.ingredient),
      ingredient_name: text(entry?.ingredientName, ''), unit_id: reference(ids, 'unitofmeasures', entry?.unit),
      unit_abbreviation: text(entry?.unitAbbreviation, ''), quantity: number(entry?.quantity),
      notes: text(entry?.notes, ''), unit_cost: number(entry?.unitCost),
      total_cost: number(entry?.totalCost), position
    }));
    collectRows('recipe_ingredients', 'recipe_versions', 'recipe_version_id', parentId, items, [
        { column: 'recipe_id', parentTable: 'recipes' },
        { column: 'recipe_version_id', parentTable: 'recipe_versions' },
        { column: 'ingredient_id', parentTable: 'ingredients' },
        { column: 'unit_id', parentTable: 'units_of_measure' }
      ]);
  }

  for (const { document, row } of collections.get('purchaseorders') || []) {
    const parentId = documentId(document, row);
    const items = embeddedRows(document.items, parentId, 'purchase-order-item', (entry, position, childId) => ({
      id: childId, purchase_order_id: parentId,
      ingredient_id: reference(ids, 'ingredients', entry?.ingredient),
      ingredient_name: text(entry?.ingredientName, ''),
      unit_id: reference(ids, 'unitofmeasures', entry?.unit),
      unit_abbreviation: text(entry?.unitAbbreviation, ''),
      ordered_quantity: number(entry?.orderedQuantity), received_quantity: number(entry?.receivedQuantity),
      unit_cost: number(entry?.unitCost), total_cost: number(entry?.totalCost),
      is_received: boolean(entry?.isReceived), received_at: date(entry?.receivedAt),
      notes: text(entry?.notes, ''), position
    }));
    collectRows('purchase_order_items', 'purchase_orders', 'purchase_order_id', parentId, items, [
        { column: 'ingredient_id', parentTable: 'ingredients' },
        { column: 'unit_id', parentTable: 'units_of_measure' }
      ]);
  }

  for (const { document, row } of collections.get('ingredients') || []) {
    const parentId = documentId(document, row);
    const purchases = embeddedRows(document.purchases, parentId, 'ingredient-purchase', (entry, position, childId) => ({
      id: childId, ingredient_id: parentId,
      purchased_by: reference(ids, 'users', entry?.purchasedBy),
      purchased_at: date(entry?.purchasedAt), quantity: entry?.quantity == null ? null : number(entry.quantity),
      unit_cost: entry?.unitCost == null ? null : number(entry.unitCost),
      supplier_name: text(entry?.supplier), position
    }));
    collectRows('ingredient_purchases', 'ingredients', 'ingredient_id', parentId, purchases,
      [{ column: 'purchased_by', parentTable: 'users' }]);
  }

  for (const { document, row } of collections.get('users') || []) {
    const userId = documentId(document, row);
    const permissions = [];
    for (const permission of Array.isArray(document.extraPermissions) ? document.extraPermissions : []) {
      permissions.push({
        user_id: userId, permission: String(permission), permission_type: 'extra'
      });
    }
    for (const permission of Array.isArray(document.deniedPermissions) ? document.deniedPermissions : []) {
      permissions.push({
        user_id: userId, permission: String(permission), permission_type: 'denied'
      });
    }
    collectRows('user_permissions', 'users', 'user_id', userId, permissions);
    const pageAccess = Object.entries(document.pageAccessOverrides || {}).map(([page, value]) => ({
      user_id: userId, page,
      can_read: value?.canRead == null ? null : boolean(value.canRead),
      can_write: value?.canWrite == null ? null : boolean(value.canWrite)
    }));
    collectRows('user_page_access', 'users', 'user_id', userId, pageAccess);
  }

  for (const [table, { rows, owners }] of childTables) {
    await connection.beginTransaction();
    try {
      for (const { column, ids: parentIds } of owners.values()) {
        const ownerIds = [...parentIds];
        for (let offset = 0; offset < ownerIds.length; offset += BATCH_SIZE) {
          const batch = ownerIds.slice(offset, offset + BATCH_SIZE);
          await connection.query(
            `DELETE FROM \`${table}\` WHERE \`${column}\` IN (${batch.map(() => '?').join(', ')})`,
            batch
          );
        }
      }
      await upsertRows(connection, table, rows, true);
      await connection.commit();
      console.log(`Backfilled ${rows.length} ${table} rows`);
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  }

  for (let offset = 0; offset < versionsWithoutRecipes.length; offset += BATCH_SIZE) {
    const batch = versionsWithoutRecipes.slice(offset, offset + BATCH_SIZE);
    await connection.query(
      `UPDATE recipe_versions SET recipe_id = NULL WHERE id IN (${batch.map(() => '?').join(', ')})`,
      batch
    );
  }
};

const migrate = async () => {
  let connection;
  try {
    await database.initialize();
    connection = await database.getConnection();
    const collections = await readDocuments(connection);
    const ids = rowsById(collections);
    const context = { collections, ids };
    context.menuCategoryIds = new Map();
    const mappedCollections = new Set(entityMappers.map(({ collection }) => collection));
    const unknownCollections = [...collections.keys()].filter((name) => !mappedCollections.has(name));

    for (const mapper of entityMappers) {
      const sourceRows = collections.get(mapper.collection) || [];
      const mapped = sourceRows.map(({ document, row }) =>
        mapper.map(document, documentId(document, row), context));
      for (let offset = 0; offset < mapped.length; offset += BATCH_SIZE) {
        await connection.beginTransaction();
        try {
          await upsertRows(connection, mapper.table, mapped.slice(offset, offset + BATCH_SIZE));
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        }
      }
      console.log(`Backfilled ${mapped.length} ${mapper.table} rows`);
      if (mapper.collection === 'menucategories') {
        context.menuCategoryIds = await ensureMenuCategories(connection, collections);
      }
    }

    context.validParentIds = await loadValidParentIds(connection);

    for (const { document, row } of collections.get('financialtransactions') || []) {
      const transactionId = documentId(document, row);
      const reversalId = reference(ids, 'financialtransactions', document.reversalOf);
      if (reversalId) {
        await connection.query(
          'UPDATE financial_transactions SET reversal_of = ? WHERE id = ?',
          [reversalId, transactionId]
        );
      }
    }

    await migrateChildren(connection, collections, context);
    if (unknownCollections.length) {
      console.warn(`No normalized mapping is defined for collections: ${unknownCollections.join(', ')}`);
    }
    console.log(`Read ${[...collections.values()].reduce((total, rows) => total + rows.length, 0)} app_documents rows`);
    console.log('Backfill complete. app_documents was read-only and has not been changed.');
  } finally {
    if (connection) connection.release();
    await database.close();
  }
};

if (require.main === module) {
  migrate().catch((error) => {
    console.error('Document normalization backfill failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { entityMappers, migrateChildren, upsertRows };
