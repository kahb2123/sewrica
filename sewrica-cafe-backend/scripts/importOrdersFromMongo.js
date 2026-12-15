require('dotenv').config();

const { MongoClient } = require('mongodb');
const database = require('../src/config/database');

const BATCH_SIZE = 100;
const ORDER_NUMBER_COUNTER_ID = 'orderNumber';
const ORDER_COLUMNS = [
  'id', 'order_number', 'daily_order_number', 'order_date_key', 'customer_id',
  'created_by', 'processed_by', 'assigned_chef', 'assigned_delivery', 'assigned_waiter',
  'customer_name', 'customer_phone', 'customer_email', 'table_number', 'order_name',
  'subtotal', 'total_amount', 'amount_received', 'change_amount', 'payment_method',
  'payment_status', 'delivery_method', 'delivery_time', 'special_requests', 'status',
  'order_source', 'stripe_payment_intent_id', 'paid_at', 'processed_at',
  'cooking_started_at', 'cooking_completed_at', 'delivery_started_at',
  'delivery_completed_at', 'waiter_completed_at', 'cooking_time', 'delivery_duration',
  'chef_accepted', 'chef_accepted_at', 'chef_rejected', 'chef_rejected_at',
  'chef_rejection_reason', 'chef_notes', 'delivery_accepted', 'delivery_accepted_at',
  'delivery_rejected', 'delivery_rejected_at', 'delivery_rejection_reason',
  'delivery_notes', 'assigned_at_chef', 'assigned_at_delivery', 'assigned_at_waiter',
  'processed_by_name', 'assigned_to', 'lottery_eligible', 'lottery_won',
  'lottery_prize_claimed', 'lottery_prize_claimed_at', 'lottery_ticket_number',
  'lottery_prize', 'stock_deducted', 'cogs_amount', 'refund_reason', 'refunded_at',
  'guest_access_token_hash', 'created_at', 'updated_at'
];
const ORDER_ITEM_COLUMNS = [
  'id', 'order_id', 'menu_item_id', 'name', 'category', 'quantity', 'price', 'position'
];
const USER_REFERENCE_FIELDS = [
  ['customer_id', ['customer', 'customerId', 'user', 'userId']],
  ['created_by', ['createdBy']],
  ['processed_by', ['processedBy']],
  ['assigned_chef', ['assignedChef']],
  ['assigned_delivery', ['assignedDelivery']],
  ['assigned_waiter', ['assignedWaiter']]
];

const idOf = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value.toHexString === 'function') return value.toHexString();
  if (typeof value === 'object') return idOf(value._id ?? value.id);
  return String(value);
};

const property = (document, ...keys) => {
  for (const key of keys) {
    if (document[key] !== undefined && document[key] !== null) return document[key];
  }
  return undefined;
};

const text = (value, fallback = null, maxLength = Infinity) => {
  if (value === undefined || value === null || typeof value === 'object') return fallback;
  const result = String(value).trim();
  return result ? result.slice(0, maxLength) : fallback;
};

const number = (value, fallback = 0) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
};

const nullableNumber = (value) => value === undefined || value === null || value === ''
  ? null
  : number(value, null);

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
  const result = value instanceof Date ? value : new Date(value);
  return Number.isFinite(result.getTime()) ? result : null;
};

const parseSince = (args) => {
  const argument = args.find((value) => value.startsWith('--since='));
  if (!argument) return null;
  const value = argument.slice('--since='.length);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('--since must use YYYY-MM-DD format');
  }
  const result = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(result.getTime()) || result.toISOString().slice(0, 10) !== value) {
    throw new Error('--since must be a valid calendar date');
  }
  return result;
};

const resolveReference = async (connection, table, value, cache) => {
  const id = idOf(value);
  if (!id || id.length > 64) return null;
  const key = `${table}:${id}`;
  if (cache.has(key)) return cache.get(key) ? id : null;
  const [rows] = await connection.query(
    `SELECT id FROM \`${table}\` WHERE id = ? LIMIT 1`,
    [id]
  );
  const exists = rows.length > 0;
  cache.set(key, exists);
  return exists ? id : null;
};

const chooseOrderNumber = async (connection, source, orderId) => {
  const preferred = text(property(source, 'orderNumber', 'order_number'), null, 128)
    || text(property(source, 'dailyOrderNumber', 'daily_order_number'), null, 128);
  const candidates = [...new Set([preferred, `legacy-${orderId}`, `mongo-${orderId}`].filter(Boolean))];
  for (const candidate of candidates) {
    const [rows] = await connection.query(
      'SELECT id FROM orders WHERE order_number = ? LIMIT 1',
      [candidate]
    );
    if (!rows.length || String(rows[0].id) === orderId) return candidate;
  }
  throw new Error(`Could not allocate a unique order_number for ${orderId}`);
};

const mapOrder = async (connection, source, id, referenceCache) => {
  const userReferences = {};
  for (const [column, keys] of USER_REFERENCE_FIELDS) {
    userReferences[column] = await resolveReference(
      connection,
      'users',
      idOf(property(source, ...keys)),
      referenceCache
    );
  }

  const createdAt = date(property(source, 'createdAt', 'created_at'));
  const updatedAt = date(property(source, 'updatedAt', 'updated_at')) || createdAt;
  const assignedAt = source.assignedAt || {};

  return {
    id,
    order_number: await chooseOrderNumber(connection, source, id),
    daily_order_number: text(property(source, 'dailyOrderNumber', 'daily_order_number'), null, 128),
    order_date_key: text(property(source, 'orderDateKey', 'order_date_key'), null, 32),
    ...userReferences,
    customer_name: text(property(source, 'customerName', 'customer_name')
      ?? source.customer?.name ?? source.orderName ?? source.order_name, null, 255),
    customer_phone: text(property(source, 'customerPhone', 'customer_phone')
      ?? source.customer?.phone, null, 64),
    customer_email: text(property(source, 'customerEmail', 'customer_email')
      ?? source.customer?.email, null, 320),
    table_number: text(property(source, 'tableNumber', 'table_number'), null, 64),
    order_name: text(property(source, 'orderName', 'order_name'), null, 255),
    subtotal: number(source.subtotal),
    total_amount: number(property(source, 'totalAmount', 'total_amount')),
    amount_received: nullableNumber(property(source, 'amountReceived', 'amount_received')),
    change_amount: nullableNumber(property(source, 'change', 'changeAmount', 'change_amount')),
    payment_method: text(property(source, 'paymentMethod', 'payment_method'), 'cash', 32),
    payment_status: text(property(source, 'paymentStatus', 'payment_status'), 'pending', 32),
    delivery_method: text(property(source, 'deliveryMethod', 'delivery_method', 'orderType', 'order_type'), 'pickup', 32),
    delivery_time: text(property(source, 'deliveryTime', 'delivery_time'), 'asap', 64),
    special_requests: text(property(source, 'specialRequests', 'special_requests')),
    status: text(source.status, 'pending', 32),
    order_source: text(property(source, 'orderSource', 'order_source'), null, 64),
    stripe_payment_intent_id: text(property(source, 'stripePaymentIntentId', 'stripe_payment_intent_id'), null, 255),
    paid_at: date(property(source, 'paidAt', 'paid_at')),
    processed_at: date(property(source, 'processedAt', 'processed_at')),
    cooking_started_at: date(property(source, 'cookingStartedAt', 'cooking_started_at')),
    cooking_completed_at: date(property(source, 'cookingCompletedAt', 'cooking_completed_at')),
    delivery_started_at: date(property(source, 'deliveryStartedAt', 'delivery_started_at')),
    delivery_completed_at: date(property(source, 'deliveryCompletedAt', 'delivery_completed_at')),
    waiter_completed_at: date(property(source, 'waiterCompletedAt', 'waiter_completed_at')),
    cooking_time: nullableNumber(property(source, 'cookingTime', 'cooking_time')),
    delivery_duration: text(property(source, 'deliveryDuration', 'delivery_duration', 'deliveryTime', 'delivery_time'), null, 64),
    chef_accepted: boolean(property(source, 'chefAccepted', 'chef_accepted')),
    chef_accepted_at: date(property(source, 'chefAcceptedAt', 'chef_accepted_at')),
    chef_rejected: boolean(property(source, 'chefRejected', 'chef_rejected')),
    chef_rejected_at: date(property(source, 'chefRejectedAt', 'chef_rejected_at')),
    chef_rejection_reason: text(property(source, 'chefRejectionReason', 'chef_rejection_reason')),
    chef_notes: text(property(source, 'chefNotes', 'chef_notes')),
    delivery_accepted: boolean(property(source, 'deliveryAccepted', 'delivery_accepted')),
    delivery_accepted_at: date(property(source, 'deliveryAcceptedAt', 'delivery_accepted_at')),
    delivery_rejected: boolean(property(source, 'deliveryRejected', 'delivery_rejected')),
    delivery_rejected_at: date(property(source, 'deliveryRejectedAt', 'delivery_rejected_at')),
    delivery_rejection_reason: text(property(source, 'deliveryRejectionReason', 'delivery_rejection_reason')),
    delivery_notes: text(property(source, 'deliveryNotes', 'delivery_notes')),
    assigned_at_chef: date(assignedAt.chef || property(source, 'assigned_at_chef')),
    assigned_at_delivery: date(assignedAt.delivery || property(source, 'assigned_at_delivery')),
    assigned_at_waiter: date(assignedAt.waiter || property(source, 'assigned_at_waiter')),
    processed_by_name: text(property(source, 'processedByName', 'processed_by_name'), null, 255),
    assigned_to: text(property(source, 'assignedTo', 'assigned_to'), null, 255),
    lottery_eligible: boolean(property(source, 'lotteryEligible', 'lottery_eligible'), true),
    lottery_won: boolean(property(source, 'lotteryWon', 'lottery_won')),
    lottery_prize_claimed: boolean(property(source, 'lotteryPrizeClaimed', 'lottery_prize_claimed')),
    lottery_prize_claimed_at: date(property(source, 'lotteryPrizeClaimedAt', 'lottery_prize_claimed_at')),
    lottery_ticket_number: text(property(source, 'lotteryTicketNumber', 'lottery_ticket_number'), null, 128),
    lottery_prize: text(property(source, 'lotteryPrize', 'lottery_prize'), null, 255),
    stock_deducted: boolean(property(source, 'stockDeducted', 'stock_deducted')),
    cogs_amount: nullableNumber(property(source, 'cogsAmount', 'cogs_amount')),
    refund_reason: text(property(source, 'refundReason', 'refund_reason')),
    refunded_at: date(property(source, 'refundedAt', 'refunded_at')),
    guest_access_token_hash: text(property(source, 'guestAccessTokenHash', 'guest_access_token_hash'), null, 255),
    created_at: createdAt,
    updated_at: updatedAt
  };
};

const mapOrderItems = async (connection, source, orderId, referenceCache) => {
  const items = Array.isArray(source.items) ? source.items : [];
  const result = [];
  for (let position = 0; position < items.length; position += 1) {
    const item = items[position] || {};
    const menuItemReference = property(item, 'menuItem', 'menuItemId', 'menu_item_id');
    let id = idOf(item._id);
    if (!id || id.length > 128) id = `${orderId}:${position}`;
    result.push({
      id,
      order_id: orderId,
      menu_item_id: await resolveReference(
        connection,
        'menu_items',
        menuItemReference,
        referenceCache
      ),
      name: text(item.name ?? item.menuItem?.name ?? item.menuItemName, 'Historical item', 255),
      category: text(item.category, null, 128),
      quantity: number(item.quantity),
      price: number(property(item, 'price', 'unitPrice', 'unit_price'))
    });
  }
  return result.map((item, position) => ({ ...item, position }));
};

const insertRows = async (connection, table, columns, rows) => {
  if (!rows.length) return;
  const placeholders = rows.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ');
  const sql = `INSERT INTO \`${table}\` (${columns.map((column) => `\`${column}\``).join(', ')})
    VALUES ${placeholders}`;
  await connection.query(sql, rows.flatMap((row) => columns.map((column) => row[column] ?? null)));
};

const importOrder = async (source, referenceCache) => {
  const id = idOf(source._id);
  if (!id || id.length > 64) throw new Error('Order _id is missing or exceeds VARCHAR(64)');

  const connection = await database.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [existing] = await connection.query('SELECT id FROM orders WHERE id = ? LIMIT 1', [id]);
    if (existing.length) {
      await connection.commit();
      transactionStarted = false;
      return 'skipped';
    }

    const order = await mapOrder(connection, source, id, referenceCache);
    const items = await mapOrderItems(connection, source, id, referenceCache);
    await insertRows(connection, 'orders', ORDER_COLUMNS, [order]);
    await insertRows(connection, 'order_items', ORDER_ITEM_COLUMNS, items);
    await connection.commit();
    transactionStarted = false;
    return 'imported';
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      const [existing] = await connection.query('SELECT id FROM orders WHERE id = ? LIMIT 1', [id]);
      if (existing.length) return 'skipped';
    }
    throw error;
  } finally {
    connection.release();
  }
};

const syncOrderNumberCounter = async () => {
  const [rows] = await database.pool.query(
    `SELECT COALESCE(MAX(CAST(order_number AS UNSIGNED)), 0) AS highest_order_number
     FROM orders
     WHERE order_number REGEXP '^[0-9]+$'`
  );
  const highestOrderNumber = Number(rows[0].highest_order_number);
  if (!Number.isSafeInteger(highestOrderNumber) || highestOrderNumber < 0) {
    throw new Error('Could not determine the highest numeric order_number');
  }

  await database.pool.query(
    `INSERT INTO counters (id, sequence, created_at, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE
       sequence = GREATEST(sequence, VALUES(sequence)),
       updated_at = VALUES(updated_at)`,
    [ORDER_NUMBER_COUNTER_ID, highestOrderNumber]
  );
  return highestOrderNumber;
};

const runImport = async (args = process.argv.slice(2)) => {
  const sourceUri = process.env.SOURCE_MONGODB_URI || process.env.MONGODB_URI;
  if (!sourceUri) throw new Error('Set SOURCE_MONGODB_URI or MONGODB_URI to the source MongoDB connection string');

  const since = parseSince(args);
  const client = new MongoClient(sourceUri);
  const referenceCache = new Map();
  const summary = { scanned: 0, imported: 0, skipped: 0, failed: 0 };

  try {
    await client.connect();
    const sourceDb = process.env.SOURCE_MONGODB_DATABASE
      ? client.db(process.env.SOURCE_MONGODB_DATABASE)
      : client.db();
    const filter = since ? { createdAt: { $gte: since } } : {};
    const cursor = sourceDb.collection('orders')
      .find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .batchSize(BATCH_SIZE);

    console.log(`Importing source orders${since ? ` since ${since.toISOString().slice(0, 10)}` : ''}...`);
    for await (const sourceOrder of cursor) {
      summary.scanned += 1;
      try {
        const result = await importOrder(sourceOrder, referenceCache);
        summary[result] += 1;
      } catch (error) {
        summary.failed += 1;
        console.error(`Failed order ${idOf(sourceOrder._id) || '(missing id)'}: ${error.message}`);
      }
    }
    await syncOrderNumberCounter();
  } finally {
    try {
      await client.close();
    } finally {
      await database.close();
    }
  }

  console.log(
    `Scanned ${summary.scanned} orders | Imported ${summary.imported} new orders | `
    + `Skipped ${summary.skipped} existing orders | Failed ${summary.failed}`
  );
  if (summary.failed) process.exitCode = 1;
  return summary;
};

if (require.main === module) {
  runImport().catch((error) => {
    console.error('MongoDB order import failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  importOrder,
  mapOrder,
  mapOrderItems,
  parseSince,
  runImport,
  syncOrderNumberCounter
};
