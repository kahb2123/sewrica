// src/routes/adminRoutes.js
const express = require('express');
const router = express.Router();
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const User = require('../models/User');
const PDFDocument = require('pdfkit');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { requirePagePermission } = require('../middleware/roleMiddleware');
const bcrypt = require('bcryptjs');
const { isValidObjectId } = require('../utils/ids');
const { getUnifiedReport, buildCsv, buildPdf } = require('../services/reportService');
const database = require('../config/database');
const deleteLocalFile = require('../utils/deleteLocalFile');
const {
  referenceIdExpression,
  referenceIdClauses
} = require('../utils/orderReference');

const CAFE_TIMEZONE = 'Africa/Addis_Ababa';
const CAFE_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;

const getDateParts = (date) => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: CAFE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  return Object.fromEntries(parts
    .filter((part) => part.type !== 'literal')
    .map((part) => [part.type, Number(part.value)]));
};

const parseDateOnly = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1000
    || date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day) return null;
  return { year, month, day };
};

const cafeDayStart = ({ year, month, day }) =>
  new Date(Date.UTC(year, month - 1, day) - CAFE_UTC_OFFSET_MS);

const getOrderDateRange = ({ period, startDate, endDate }, now = new Date()) => {
  const hasStartDate = startDate !== undefined;
  const hasEndDate = endDate !== undefined;
  const selectedPeriod = String(period || (hasStartDate || hasEndDate ? 'custom' : 'daily')).toLowerCase();

  if (!['daily', 'weekly', 'monthly', 'custom', 'all'].includes(selectedPeriod)) {
    return { error: 'Invalid period. Use daily, weekly, monthly, custom, or all.' };
  }
  if (selectedPeriod === 'all') return { period: selectedPeriod };

  if (selectedPeriod === 'custom') {
    const startParts = parseDateOnly(startDate);
    const endParts = parseDateOnly(endDate);
    if (!startParts || !endParts) {
      return { error: 'Custom period requires valid startDate and endDate values (YYYY-MM-DD).' };
    }
    const start = cafeDayStart(startParts);
    const endExclusive = cafeDayStart({
      ...endParts,
      day: endParts.day + 1
    });
    if (start >= endExclusive) return { error: 'startDate must be on or before endDate.' };
    return { period: selectedPeriod, start, endExclusive };
  }

  const today = getDateParts(now);
  const endExclusive = cafeDayStart({ ...today, day: today.day + 1 });
  if (selectedPeriod === 'daily') {
    return { period: selectedPeriod, start: cafeDayStart(today), endExclusive };
  }
  if (selectedPeriod === 'weekly') {
    const firstDay = new Date(Date.UTC(today.year, today.month - 1, today.day - 6));
    return {
      period: selectedPeriod,
      start: cafeDayStart({
        year: firstDay.getUTCFullYear(),
        month: firstDay.getUTCMonth() + 1,
        day: firstDay.getUTCDate()
      }),
      endExclusive
    };
  }

  return {
    period: selectedPeriod,
    start: cafeDayStart({ ...today, day: 1 }),
    endExclusive
  };
};

// Protect admin routes; read-only reports are available to roles with report access.
router.use(protect);
router.use((req, res, next) => {
  if (req.method === 'GET' && req.path.startsWith('/reports/')) {
    return requirePagePermission('adminReports', 'read')(req, res, next);
  }
  return adminOnly(req, res, next);
});

// ========== STAFF MANAGEMENT ==========

// @desc    Create new staff member
// @route   POST /api/admin/staff
router.post('/staff', async (req, res) => {
  try {
    const { name, email, phone, password, role } = req.body;
    
    if (!name || !email || !phone || !password || !role) {
      return res.status(400).json({ 
        success: false,
        message: 'Please provide all required fields' 
      });
    }

    const validRoles = ['cook', 'delivery', 'cashier', 'waiter', 'supply_chain', 'admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid role. Must be one of: cook, delivery, cashier, waiter, supply_chain, admin'
      });
    }
    
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ 
        success: false,
        message: 'User with this email already exists' 
      });
    }
    
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    const staff = await User.create({
      name,
      email,
      phone,
      password: hashedPassword,
      role,
      isActive: true,
      extraPermissions: req.body.extraPermissions || [],
      deniedPermissions: req.body.deniedPermissions || [],
      pageAccessOverrides: req.body.pageAccessOverrides || {}
    });
    
    const staffResponse = User.serializeForResponse(staff);
    
    res.status(201).json({
      success: true,
      message: `${role} created successfully`,
      staff: staffResponse
    });
  } catch (error) {
    console.error('Error creating staff:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to create staff member' 
    });
  }
});

// @desc    Get staff member's permission overrides
// @route   GET /api/admin/staff/:id/permissions
router.get('/staff/:id/permissions', async (req, res) => {
  try {
    const staff = await User.findById(req.params.id).select('-password');
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }
    const profileImage = User.serializeForResponse(staff);
    res.json({
      success: true,
      staff: {
        _id: staff._id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        profileImageUrl: profileImage.profileImageUrl,
        profile_image_url: profileImage.profile_image_url,
        profilePicture: profileImage.profilePicture,
        avatar: profileImage.avatar
      },
      extraPermissions: staff.extraPermissions || [],
      deniedPermissions: staff.deniedPermissions || [],
      pageAccessOverrides: staff.pageAccessOverrides || {},
    });
  } catch (error) {
    console.error('Error fetching staff permissions:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch staff permissions' });
  }
});

// @desc    Update staff member's permission overrides
// @route   PUT /api/admin/staff/:id/permissions
router.put('/staff/:id/permissions', async (req, res) => {
  try {
    const { extraPermissions, deniedPermissions, pageAccessOverrides } = req.body;

    const staff = await User.findById(req.params.id);
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }

    if (extraPermissions) staff.extraPermissions = extraPermissions;
    if (deniedPermissions) staff.deniedPermissions = deniedPermissions;
    if (pageAccessOverrides) staff.pageAccessOverrides = pageAccessOverrides;

    await staff.save();

    res.json({
      success: true,
      message: 'Staff permissions updated',
      extraPermissions: staff.extraPermissions,
      deniedPermissions: staff.deniedPermissions,
      pageAccessOverrides: staff.pageAccessOverrides,
    });
  } catch (error) {
    console.error('Error updating staff permissions:', error);
    res.status(500).json({ success: false, message: 'Failed to update staff permissions' });
  }
});

// @desc    Delete staff member
// @route   DELETE /api/admin/staff/:id
router.delete('/staff/:id', async (req, res) => {
  try {
    const staff = await User.findById(req.params.id);

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found'
      });
    }

    await staff.deleteOne();
    await deleteLocalFile(staff.profileImageUrl);

    res.json({
      success: true,
      message: 'Staff member deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting staff:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete staff member'
    });
  }
});

// @desc    Get all staff members
// @route   GET /api/admin/staff
router.get('/staff', async (req, res) => {
  try {
    const { role } = req.query;
    let query = {};
    
    if (role && ['cook', 'delivery', 'cashier', 'waiter', 'supply_chain', 'admin'].includes(role)) {
      query.role = role;
    } else if (!role) {
      query.role = { $in: ['cook', 'delivery', 'cashier', 'waiter', 'supply_chain', 'admin'] };
    }
    
    const staff = await User.findSql(query)
      .select('-password')
      .sort({ createdAt: -1 });
    const [orderCountRows] = await database.pool.query(`
      SELECT 'chef' AS staff_role, assigned_chef AS staff_id,
        SUM(CASE WHEN status NOT IN ('ready', 'delivered', 'cancelled') THEN 1 ELSE 0 END) AS assigned_orders,
        SUM(CASE WHEN status IN ('ready', 'delivered') THEN 1 ELSE 0 END) AS completed_orders
      FROM orders WHERE assigned_chef IS NOT NULL GROUP BY assigned_chef
      UNION ALL
      SELECT 'delivery' AS staff_role, assigned_delivery AS staff_id,
        SUM(CASE WHEN status NOT IN ('delivered', 'cancelled') THEN 1 ELSE 0 END) AS assigned_orders,
        SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS completed_orders
      FROM orders WHERE assigned_delivery IS NOT NULL GROUP BY assigned_delivery
      UNION ALL
      SELECT 'waiter' AS staff_role, assigned_waiter AS staff_id,
        SUM(CASE WHEN waiter_completed_at IS NULL AND status <> 'cancelled' THEN 1 ELSE 0 END) AS assigned_orders,
        SUM(CASE WHEN waiter_completed_at IS NOT NULL THEN 1 ELSE 0 END) AS completed_orders
      FROM orders WHERE assigned_waiter IS NOT NULL GROUP BY assigned_waiter
      UNION ALL
      SELECT 'cashier' AS staff_role, processed_by AS staff_id,
        SUM(CASE WHEN payment_status <> 'completed' THEN 1 ELSE 0 END) AS assigned_orders,
        SUM(CASE WHEN payment_status = 'completed' THEN 1 ELSE 0 END) AS completed_orders
      FROM orders WHERE processed_by IS NOT NULL GROUP BY processed_by
    `);

    const toCountMap = (role) => new Map(orderCountRows
      .filter((row) => row.staff_role === role)
      .map((row) => [String(row.staff_id), {
        assignedOrders: Number(row.assigned_orders) || 0,
        completedOrders: Number(row.completed_orders) || 0
      }]));
    const countsByRole = {
      cook: toCountMap('chef'),
      chef: toCountMap('chef'),
      delivery: toCountMap('delivery'),
      waiter: toCountMap('waiter'),
      cashier: toCountMap('cashier')
    };
    const staffWithCounts = staff.map((member) => {
      const counts = countsByRole[member.role]?.get(String(member._id));
      return {
        ...User.serializeForResponse(member),
        assignedOrders: counts?.assignedOrders || 0,
        completedOrders: counts?.completedOrders || 0
      };
    });
    
    res.json({
      success: true,
      count: staff.length,
      staff: staffWithCounts
    });
  } catch (error) {
    console.error('Error fetching staff:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to fetch staff members' 
    });
  }
});

// ========== ASSIGNMENT ENDPOINTS ==========

// @desc    Assign chef to order
// @route   POST /api/admin/orders/:orderId/assign-chef
router.post('/orders/:orderId/assign-chef', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { chefId, notes } = req.body;

    console.log('≡ƒæ¿ΓÇì≡ƒì│ Assigning chef to order:', orderId);
    console.log('   Chef ID:', chefId);
    console.log('   Notes:', notes);

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ 
        success: false, 
        message: 'Order not found' 
      });
    }

    const chef = await User.findOne({ _id: chefId, role: 'cook', isActive: true });
    if (!chef) {
      return res.status(400).json({ 
        success: false, 
        message: 'Chef not found or not available' 
      });
    }

    const isReassignment = order.assignedChef && order.assignedChef.toString() !== chefId;

    order.assignedChef = chefId;
    if (!order.assignedAt) order.assignedAt = {};
    order.assignedAt.chef = new Date();
    if (notes) order.chefNotes = notes;
    order.status = 'confirmed';
    
    if (!order.statusHistory) order.statusHistory = [];
    order.statusHistory.push({
      status: 'confirmed',
      changedBy: req.user._id,
      changedAt: new Date(),
       notes: `Assigned to chef: ${chef.name}${notes ? ` (${notes})` : ''}${isReassignment ? ' (Reassigned)' : ''}`
    });

    await order.save();
    await order.populate('customer', 'name email');
    await order.populate('assignedChef', 'name email');

    const io = req.app.get('io');
    if (io) {
      io.to(`chef-${chefId}`).emit('order-assigned', {
        orderId: order._id,
        orderNumber: order.dailyOrderNumber || order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        totalAmount: order.totalAmount,
        items: order.items.map(item => ({ name: item.name, quantity: item.quantity })),
        assignedAt: order.assignedAt.chef
      });
      
      io.to('staff-admin').emit('order-assigned-chef', {
        orderId: order._id,
        orderNumber: order.dailyOrderNumber || order.orderNumber,
        chefName: chef.name
      });
      io.to('staff-admin').emit('staff-task-assigned', {
        orderId: order._id,
        orderNumber: order.dailyOrderNumber || order.orderNumber,
        role: 'chef',
        staffName: chef.name
      });
    }

    res.json({
      success: true,
      message: `Order assigned to chef ${chef.name}`,
      order
    });
  } catch (error) {
    console.error('Γ¥î Assign chef error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to assign chef',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// @desc    Assign delivery to order
// @route   POST /api/admin/orders/:orderId/assign-delivery
router.post('/orders/:orderId/assign-delivery', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { deliveryId, notes } = req.body;

    if (!isValidObjectId(orderId)
      || (deliveryId && !isValidObjectId(deliveryId))) {
      return res.status(400).json({ success: false, message: 'Valid order and delivery IDs are required' });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.status === 'cancelled' || order.status === 'delivered' || order.deliveryCompletedAt) {
      return res.status(409).json({ success: false, message: 'Cancelled or completed delivery tasks cannot be assigned' });
    }

    if (deliveryId && order.assignedWaiter) {
      return res.status(409).json({
        success: false,
        message: 'An order cannot be assigned to both a waiter and a delivery person'
      });
    }

    const delivery = deliveryId
      ? await User.findOne({ _id: deliveryId, role: 'delivery', isActive: true })
      : null;
    if (deliveryId && !delivery) {
      return res.status(400).json({ success: false, message: 'Delivery person not found or not available' });
    }

    const isReassignment = delivery
      && order.assignedDelivery
      && order.assignedDelivery.toString() !== deliveryId;
    order.assignedDelivery = delivery?._id || null;
    if (!order.assignedAt) order.assignedAt = {};
    order.assignedAt.delivery = delivery ? new Date() : null;
    if (delivery && notes) order.deliveryNotes = notes;
    
    if (delivery) {
      if (!order.statusHistory) order.statusHistory = [];
      order.statusHistory.push({
        status: 'ready',
        changedBy: req.user._id,
        changedAt: new Date(),
        notes: `Assigned to delivery: ${delivery.name}${notes ? ` (${notes})` : ''}${isReassignment ? ' (Reassigned)' : ''}`
      });
    }

    await order.save();
    await order.populate('customer', 'name email phone address');
    await order.populate('assignedDelivery', 'name email phone');
    await order.populate('assignedWaiter', 'name email');

    const io = req.app.get('io');
    if (io) {
      if (delivery) {
        io.to(`delivery-${delivery._id}`).emit('order-assigned', {
          orderId: order._id,
          orderNumber: order.dailyOrderNumber || order.orderNumber,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          deliveryAddress: order.deliveryAddress,
          totalAmount: order.totalAmount,
          items: order.items.map(item => ({ name: item.name, quantity: item.quantity })),
          assignedAt: order.assignedAt.delivery
        });
        io.to('staff-admin').emit('staff-task-assigned', {
          orderId: order._id,
          orderNumber: order.dailyOrderNumber || order.orderNumber,
          role: 'delivery',
          staffName: delivery.name
        });
      }

      io.to('staff-admin').to('staff-cashier').emit('order-updated', {
        orderId: order._id,
        orderNumber: order.dailyOrderNumber || order.orderNumber,
        assignedDelivery: order.assignedDelivery?._id || null
      });
    }

    res.json({
      success: true,
      message: delivery ? `Order assigned to delivery person ${delivery.name}` : 'Delivery assignment cleared',
      order
    });
  } catch (error) {
    console.error('Γ¥î Assign delivery error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to assign delivery',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// @desc    Assign waiter to order
// @route   POST /api/admin/orders/:orderId/assign-waiter
router.post('/orders/:orderId/assign-waiter', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { waiterId } = req.body;

    if (!isValidObjectId(orderId)
      || (waiterId && !isValidObjectId(waiterId))) {
      return res.status(400).json({ success: false, message: 'Valid order and waiter IDs are required' });
    }

    const [order, waiter] = await Promise.all([
      Order.findById(orderId),
      waiterId ? User.findOne({ _id: waiterId, role: 'waiter', isActive: true }) : null
    ]);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (waiterId && !waiter) {
      return res.status(400).json({ success: false, message: 'Waiter not found or not available' });
    }
    if (order.status === 'cancelled' || order.status === 'delivered' || order.waiterCompletedAt) {
      return res.status(409).json({ success: false, message: 'Cancelled or completed waiter tasks cannot be assigned' });
    }
    if (waiter && order.assignedDelivery) {
      return res.status(409).json({
        success: false,
        message: 'An order cannot be assigned to both a waiter and a delivery person'
      });
    }

    order.assignedWaiter = waiter?._id || null;
    if (!order.assignedAt) order.assignedAt = {};
    order.assignedAt.waiter = waiter ? new Date() : null;
    await order.save();
    await order.populate('assignedChef', 'name');
    await order.populate('assignedDelivery', 'name');
    await order.populate('assignedWaiter', 'name email');

    const io = req.app.get('io');
    if (io) {
      if (waiter) {
        io.to(`waiter-${waiter._id}`).emit('order-assigned', {
          orderId: order._id,
          orderNumber: order.dailyOrderNumber || order.orderNumber,
          waiterName: waiter.name
        });
        io.to('staff-admin').emit('staff-task-assigned', {
          orderId: order._id,
          orderNumber: order.dailyOrderNumber || order.orderNumber,
          role: 'waiter',
          staffName: waiter.name
        });
      }
      io.to('staff-admin').to('staff-cashier').emit('order-updated', {
        orderId: order._id,
        orderNumber: order.dailyOrderNumber || order.orderNumber,
        assignedWaiter: order.assignedWaiter?._id || null
      });
    }

    res.json({
      success: true,
      message: waiter ? `Order assigned to waiter ${waiter.name}` : 'Waiter assignment cleared',
      order
    });
  } catch (error) {
    console.error('Assign waiter error:', error);
    res.status(500).json({ success: false, message: 'Failed to assign waiter' });
  }
});

// ========== DASHBOARD STATS ==========

// @desc    Get dashboard statistics
// @route   GET /api/admin/stats
router.get('/stats', async (req, res) => {
  try {
    const businessTimeZone = 'Africa/Addis_Ababa';
    const dateParts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: businessTimeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(new Date()).map(part => [part.type, part.value])
    );
    const businessDayStart = new Date(Date.UTC(
      Number(dateParts.year),
      Number(dateParts.month) - 1,
      Number(dateParts.day)
    ) - (3 * 60 * 60 * 1000));
    const dayInMilliseconds = 24 * 60 * 60 * 1000;
    const today = businessDayStart;
    const tomorrow = new Date(today.getTime() + dayInMilliseconds);
    const sevenDaysAgo = new Date(today.getTime() - (6 * dayInMilliseconds));
    const [statsRows] = await database.pool.query(`
      WITH summary AS (
        SELECT
          COUNT(*) AS total_orders,
          COALESCE(SUM(CASE WHEN status = 'delivered' THEN total_amount ELSE 0 END), 0) AS total_revenue,
          COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_orders,
          COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0) AS today_orders,
          COALESCE(SUM(CASE
            WHEN status = 'delivered' AND created_at >= ? AND created_at < ? THEN total_amount
            ELSE 0
          END), 0) AS today_revenue,
          (SELECT COUNT(*) FROM menu_items) AS total_menu_items,
          (SELECT COUNT(*) FROM users) AS total_users
        FROM orders
      ),
      status_counts AS (
        SELECT COALESCE(status, 'unknown') AS status, COUNT(*) AS order_count
        FROM orders
        GROUP BY COALESCE(status, 'unknown')
      ),
      daily_counts AS (
        SELECT
          DATE(DATE_ADD(created_at, INTERVAL 3 HOUR)) AS business_date,
          COUNT(*) AS order_count,
          COALESCE(SUM(CASE WHEN status = 'delivered' THEN total_amount ELSE 0 END), 0) AS delivered_revenue
        FROM orders
        WHERE created_at >= ? AND created_at < ?
        GROUP BY DATE(DATE_ADD(created_at, INTERVAL 3 HOUR))
      ),
      top_items AS (
        SELECT
          MIN(COALESCE(order_item.name, 'Menu item')) AS name,
          SUM(COALESCE(order_item.quantity, 0)) AS units_sold,
          ROUND(SUM(COALESCE(order_item.price, 0) * COALESCE(order_item.quantity, 0)), 2) AS revenue
        FROM orders AS cafe_order
        INNER JOIN order_items AS order_item ON order_item.order_id = cafe_order.id
        WHERE cafe_order.status = 'delivered'
        GROUP BY COALESCE(CAST(order_item.menu_item_id AS CHAR), order_item.name)
        ORDER BY revenue DESC, units_sold DESC
        LIMIT 6
      )
      SELECT
        'summary' AS section, NULL AS label,
        total_orders AS metric1, total_revenue AS metric2, pending_orders AS metric3,
        today_orders AS metric4, today_revenue AS metric5,
        total_menu_items AS metric6, total_users AS metric7
      FROM summary
      UNION ALL
      SELECT 'status', CAST(status AS CHAR), order_count, NULL, NULL, NULL, NULL, NULL, NULL
      FROM status_counts
      UNION ALL
      SELECT 'daily', DATE_FORMAT(business_date, '%Y-%m-%d'),
        order_count, delivered_revenue, NULL, NULL, NULL, NULL, NULL
      FROM daily_counts
      UNION ALL
      SELECT 'top-item', name, units_sold, revenue, NULL, NULL, NULL, NULL, NULL
      FROM top_items
    `, [today, tomorrow, today, tomorrow, sevenDaysAgo, tomorrow]);

    const summary = statsRows.find((row) => row.section === 'summary');
    const dailyTrendByDate = new Map(statsRows
      .filter((row) => row.section === 'daily')
      .map((row) => [row.label, {
        orders: Number(row.metric1) || 0,
        deliveredRevenue: Number(row.metric2) || 0
      }]));
    const dailyTrends = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(sevenDaysAgo.getTime() + (index * dayInMilliseconds));
      const dateKey = new Intl.DateTimeFormat('en-CA', {
        timeZone: businessTimeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(date);
      const dayData = dailyTrendByDate.get(dateKey);
      return {
        date: dateKey,
        orders: dayData ? dayData.orders : 0,
        deliveredRevenue: dayData ? dayData.deliveredRevenue : 0
      };
    });
    const orderStatusBreakdown = statsRows
      .filter((row) => row.section === 'status')
      .map((row) => ({ status: row.label, count: Number(row.metric1) || 0 }));
    orderStatusBreakdown.sort((a, b) => a.status.localeCompare(b.status));
    const topMenuItems = statsRows
      .filter((row) => row.section === 'top-item')
      .map((row) => ({
        name: row.label,
        unitsSold: Number(row.metric1) || 0,
        revenue: Number(row.metric2) || 0
      }));
    topMenuItems.sort((a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold);

    res.json({
      totalOrders: Number(summary.metric1) || 0,
      totalRevenue: Number(summary.metric2) || 0,
      pendingOrders: Number(summary.metric3) || 0,
      totalMenuItems: Number(summary.metric6) || 0,
      totalUsers: Number(summary.metric7) || 0,
      todayOrders: Number(summary.metric4) || 0,
      todayRevenue: Number(summary.metric5) || 0,
      dailyTrends,
      orderStatusBreakdown,
      topMenuItems
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @desc    Get recent orders
// @route   GET /api/admin/recent-orders
router.get('/recent-orders', async (req, res) => {
  try {
    const recentOrders = await Order.findRecent(10)
      .populate('customer', 'name email')
      .lean();
    
    res.json(recentOrders.map((order) => ({
      ...order,
      orderNumber: order.dailyOrderNumber || order.orderNumber
    })));
  } catch (error) {
    console.error('Recent orders error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @desc    Get all orders with filter
// @route   GET /api/admin/orders
router.get('/orders', async (req, res) => {
  try {
    const { status } = req.query;
    const range = getOrderDateRange(req.query);
    if (range.error) {
      return res.status(400).json({ success: false, message: range.error });
    }

    const query = {};
    
    if (status && status !== 'all') {
      query.status = status;
    }
    if (range.start && range.endExclusive) {
      query.createdAt = { $gte: range.start, $lt: range.endExclusive };
    }
    
    const orders = await Order.findSql(query)
      .sort({ createdAt: -1 })
      .populate('customer', 'name email phone')
      .populate('assignedChef', 'name email')
      .populate('assignedDelivery', 'name email')
      .populate('assignedWaiter', 'name email')
      .lean();
    
    res.json(orders.map((order) => ({
      ...order,
      orderNumber: order.dailyOrderNumber || order.orderNumber
    })));
  } catch (error) {
    console.error('Orders error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @desc    Update order status
// @route   PUT /api/admin/orders/:id
router.put('/orders/:id', async (req, res) => {
  try {
    const { status, assignedTo } = req.body;
    
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    order.status = status;
    if (assignedTo) {
      order.assignedTo = assignedTo;
    }
    
    await order.save();
    
    res.json(order);
  } catch (error) {
    console.error('Update order error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @desc    Get all users
// @route   GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').lean();
    res.json(users.map((user) => User.serializeForResponse(user)));
  } catch (error) {
    console.error('Users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @desc    Update user role
// @route   PUT /api/admin/users/:id/role
router.put('/users/:id/role', async (req, res) => {
  try {
    const { role } = req.body;

    if (!['customer', 'admin', 'cashier', 'cook', 'delivery', 'waiter', 'supply_chain'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid user role' });
    }
    
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    user.role = role;
    await user.save();
    
    res.json({ message: 'User role updated', user: User.serializeForResponse(user) });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @desc    Toggle user status
// @route   PATCH /api/admin/users/:id/toggle-status
router.patch('/users/:id/toggle-status', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    user.status = user.status === 'active' ? 'inactive' : 'active';
    await user.save();
    
    res.json({ message: 'User status updated', status: user.status });
  } catch (error) {
    console.error('Toggle status error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ========== UNIFIED REPORTS ==========
// One endpoint replaces /reports/{daily,weekly,monthly,custom} and /reports/export/:type.
// The optional `section` query param (sales | items | staff) skips the unneeded
// aggregations, so an export can be focused on just the staff or just the items.

const isValidationError = (message) =>
  !message || /Invalid date range|Start date must be before/i.test(message);

router.get('/reports/unified', async (req, res) => {
  try {
    const report = await getUnifiedReport({
      start: req.query.start,
      end: req.query.end,
      role: req.query.role,
      staffId: req.query.staffId,
      section: req.query.section
    });
    res.json({ success: true, data: report });
  } catch (error) {
    const status = isValidationError(error.message) ? 400 : 500;
    res.status(status).json({ success: false, message: error.message || 'Failed to build report' });
  }
});

router.get('/reports/export', async (req, res) => {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    if (!['csv', 'pdf'].includes(format)) {
      return res.status(400).json({ success: false, message: 'Format must be csv or pdf' });
    }
    if (req.query.staffId && !isValidObjectId(req.query.staffId)) {
      return res.status(400).json({ success: false, message: 'Invalid staff ID' });
    }

    const report = await getUnifiedReport({
      start: req.query.start,
      end: req.query.end,
      role: req.query.role,
      staffId: req.query.staffId,
      section: req.query.section || (
        req.query.type === 'items' || req.query.type === 'staff' ? req.query.type : undefined
      )
    });
    if (req.query.staffId && !report.staffDetail) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }
    const reportLabel = report.staffDetail
      ? `staff-${String(report.staffDetail.name || 'individual').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      : report.section === 'items' ? 'items' : report.section === 'staff' ? 'staff' : 'business';
    const filename = `sewrica-${reportLabel}-report-${report.period.start}-to-${report.period.end}.${format}`;

    if (format === 'csv') {
      res.set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`
      });
      return res.send(buildCsv(report));
    }

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`
    });
    return buildPdf(report, PDFDocument).pipe(res);
  } catch (error) {
    const status = isValidationError(error.message) ? 400 : 500;
    res.status(status).json({ success: false, message: error.message || 'Failed to export report' });
  }
});

// @desc    Staff performance report ΓÇö revenue and orders per staff member
// @route   GET /api/admin/reports/staff-performance
router.get('/reports/staff-performance', async (req, res) => {
  try {
    const range = {};
    if (req.query.start) range.$gte = new Date(req.query.start);
    if (req.query.end) {
      range.$lte = new Date(req.query.end);
      range.$lte.setHours(23, 59, 59, 999);
    }

    const match = { ...(Object.keys(range).length ? { createdAt: range } : {}) };

    const [cashierData, chefData, deliveryData, waiterData, allStaff] = await Promise.all([
      Order.aggregate([
        { $match: { ...match, processedBy: { $ne: null } } },
        { $group: { _id: referenceIdExpression('processedBy'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
      ]),
      Order.aggregate([
        { $match: { ...match, assignedChef: { $ne: null } } },
        { $group: { _id: referenceIdExpression('assignedChef'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
      ]),
      Order.aggregate([
        { $match: { ...match, assignedDelivery: { $ne: null } } },
        { $group: { _id: referenceIdExpression('assignedDelivery'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
      ]),
      Order.aggregate([
        { $match: { ...match, assignedWaiter: { $ne: null } } },
        { $group: { _id: referenceIdExpression('assignedWaiter'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
      ]),
      User.find({ isActive: true, role: { $in: ['cook', 'delivery', 'cashier', 'waiter'] } }).lean()
    ]);

    const allStaffIds = new Set();
    const mergedMap = new Map();

    [cashierData, chefData, deliveryData, waiterData].forEach((dataList) => {
      dataList.forEach((row) => {
        const id = String(row._id);
        allStaffIds.add(id);
        const existing = mergedMap.get(id) || { totalOrders: 0, totalRevenue: 0 };
        mergedMap.set(id, {
          totalOrders: existing.totalOrders + row.totalOrders,
          totalRevenue: existing.totalRevenue + row.totalRevenue
        });
      });
    });

    const staffIdMap = new Map();
    (allStaff || []).forEach((u) => {
      staffIdMap.set(String(u._id), u);
    });

    const staffData = Array.from(mergedMap.entries()).map(([id, data]) => {
      const user = staffIdMap.get(id) || {};
      return {
        staffId: id,
        name: user.name || 'Unassigned',
        role: user.role || 'unknown',
        totalOrders: data.totalOrders,
        totalRevenue: Math.round(data.totalRevenue * 100) / 100
      };
    }).sort((a, b) => b.totalRevenue - a.totalRevenue);

    res.json({ success: true, data: { staff: staffData, allStaff } });
  } catch (error) {
    console.error('Staff performance report error:', error);
    res.status(500).json({ success: false, message: 'Failed to build staff performance report' });
  }
});

// @desc    Item performance report ΓÇö units sold and revenue per menu item
// @route   GET /api/admin/reports/item-performance
router.get('/reports/item-performance', async (req, res) => {
  try {
    const range = {};
    if (req.query.start) range.$gte = new Date(req.query.start);
    if (req.query.end) {
      range.$lte = new Date(req.query.end);
      range.$lte.setHours(23, 59, 59, 999);
    }

    const match = { ...(Object.keys(range).length ? { createdAt: range } : {}) };

    const pipeline = [
      { $match: match },
      { $unwind: '$items' },
      { $group: {
        _id: '$items.menuItem',
        name: { $first: '$items.name' },
        category: { $first: '$items.category' },
        unitsSold: { $sum: '$items.quantity' },
        totalRevenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
        orderCount: { $sum: 1 },
      }},
      { $lookup: { from: 'menuitems', localField: '_id', foreignField: '_id', as: 'menuItem' } },
      { $unwind: { path: '$menuItem', preserveNullAndEmptyArrays: true } },
      { $project: {
        _id: 1,
        name: 1,
        category: 1,
        unitsSold: 1,
        totalRevenue: { $round: ['$totalRevenue', 2] },
        orderCount: 1,
        currentStock: '$menuItem.stockQuantity',
        isAvailable: '$menuItem.isAvailable',
        image: '$menuItem.image',
      }},
      { $sort: { totalRevenue: -1 } }
    ];

    const items = await Order.aggregate(pipeline);
    res.json({ success: true, data: { items } });
  } catch (error) {
    console.error('Item performance report error:', error);
    res.status(500).json({ success: false, message: 'Failed to build item performance report' });
  }
});

// @desc    Export staff or item performance report as CSV or PDF
// @route   GET /api/admin/reports/export
router.get('/reports/export', async (req, res) => {
  try {
    const { format = 'csv', type = 'staff', start, end, staffId } = req.query;
    const range = {};
    if (start) range.$gte = new Date(start);
    if (end) {
      range.$lte = new Date(end);
      range.$lte.setHours(23, 59, 59, 999);
    }

    const dateFilter = Object.keys(range).length ? { createdAt: range } : {};
    let rows = [];

    if (type === 'items') {
      rows = await Order.aggregate([
        { $match: dateFilter },
        { $unwind: { path: '$items', preserveNullAndEmptyArrays: true } },
        { $group: {
          _id: '$items.menuItem',
          name: { $first: '$items.name' },
          category: { $first: '$items.category' },
          unitsSold: { $sum: { $ifNull: ['$items.quantity', 0] } },
          totalRevenue: { $sum: { $multiply: [{ $ifNull: ['$items.price', 0] }, { $ifNull: ['$items.quantity', 0] }] } },
          orderCount: { $sum: { $cond: [{ $ifNull: ['$items._id', false] }, 1, 0] } }
        }},
        { $sort: { totalRevenue: -1 } }
      ]);
    } else {
      const staffFilter = staffId && isValidObjectId(staffId)
        ? {
            $or: ['processedBy', 'assignedChef', 'assignedDelivery', 'assignedWaiter']
              .flatMap((field) => referenceIdClauses(field, staffId))
          }
        : {};

      const [cashierRows, chefRows, deliveryRows, waiterRows, allStaffList] = await Promise.all([
        Order.aggregate([
          { $match: { ...staffFilter, processedBy: { $ne: null } } },
          { $group: { _id: referenceIdExpression('processedBy'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
        ]),
        Order.aggregate([
          { $match: { ...staffFilter, assignedChef: { $ne: null } } },
          { $group: { _id: referenceIdExpression('assignedChef'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
        ]),
        Order.aggregate([
          { $match: { ...staffFilter, assignedDelivery: { $ne: null } } },
          { $group: { _id: referenceIdExpression('assignedDelivery'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
        ]),
        Order.aggregate([
          { $match: { ...staffFilter, assignedWaiter: { $ne: null } } },
          { $group: { _id: referenceIdExpression('assignedWaiter'), totalOrders: { $sum: 1 }, totalRevenue: { $sum: '$totalAmount' } } }
        ]),
        User.find({ isActive: true, role: { $in: ['cook', 'delivery', 'cashier', 'waiter'] } }).lean()
      ]);

      const staffIdMap = new Map();
      (allStaffList || []).forEach((u) => staffIdMap.set(String(u._id), u));

      const mergedMap = new Map();
      [cashierRows, chefRows, deliveryRows, waiterRows].forEach((dataList) => {
        dataList.forEach((row) => {
          const id = String(row._id);
          const existing = mergedMap.get(id) || { totalOrders: 0, totalRevenue: 0 };
          mergedMap.set(id, {
            totalOrders: existing.totalOrders + row.totalOrders,
            totalRevenue: existing.totalRevenue + row.totalRevenue
          });
        });
      });

      rows = Array.from(mergedMap.entries()).map(([id, data]) => {
        const user = staffIdMap.get(id) || {};
        return {
          staffId: id,
          name: user.name || 'Unassigned',
          role: user.role || 'unknown',
          totalOrders: data.totalOrders,
          totalRevenue: Math.round(data.totalRevenue * 100) / 100
        };
      }).sort((a, b) => b.totalRevenue - a.totalRevenue);
    }

    if (format === 'csv') {
      const headers = type === 'items'
        ? ['Menu Item', 'Category', 'Units Sold', 'Revenue (ETB)', 'Orders']
        : ['Name', 'Role', 'Orders Handled', 'Revenue (ETB)'];
      const csvRows = [
        headers.join(','),
        ...rows.map((row) => {
          const values = type === 'items'
            ? [row.name, row.category || 'N/A', row.unitsSold, Number(row.totalRevenue).toFixed(2), row.orderCount]
            : [row.name || 'Unassigned', row.role || 'N/A', row.totalOrders, Number(row.totalRevenue).toFixed(2)];
          return values.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
        })
      ];
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="sewrica-report-${type}-${start || 'start'}-to-${end || 'end'}.csv"`);
      return res.send(csvRows.join('\n'));
    }

    if (format === 'pdf') {
      const PDFDocument = require('pdfkit');
      const doc = new PDFDocument({ margin: 50 });
      const filename = `sewrica-report-${type}-${start || 'start'}-to-${end || 'end'}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      doc.fontSize(18).text('Sewrica Cafe - Report');
      doc.fontSize(12).text(`${type === 'items' ? 'Item Performance' : 'Staff Performance'} Report`, { paragraphGap: 10 });
      doc.text(`Period: ${start || 'All time'} to ${end || 'Present'}`);
      doc.moveDown();
      doc.fontSize(10);
      if (type === 'items') {
        doc.text('Menu Item | Category | Units Sold | Revenue (ETB) | Orders');
        rows.forEach((row) => {
          doc.text(`${row.name} | ${row.category || 'N/A'} | ${row.unitsSold} | ${Number(row.totalRevenue).toFixed(2)} | ${row.orderCount}`);
        });
      } else {
        doc.text('Name | Role | Orders Handled | Revenue (ETB)');
        rows.forEach((row) => {
          doc.text(`${row.name || 'Unassigned'} | ${row.role || 'N/A'} | ${row.totalOrders} | ${Number(row.totalRevenue).toFixed(2)}`);
        });
      }
      doc.pipe(res);
      doc.end();
      return;
    }

    res.status(400).json({ success: false, message: 'Format must be csv or pdf' });
  } catch (error) {
    console.error('Export report error:', error);
    res.status(500).json({ success: false, message: 'Failed to export report' });
  }
});

// @desc    Staff detail report with item breakdown
// @route   GET /api/admin/reports/staff/:staffId
router.get('/reports/staff/:staffId', async (req, res) => {
  try {
    const { staffId } = req.params;
    const range = {};
    if (req.query.start) range.$gte = new Date(req.query.start);
    if (req.query.end) {
      range.$lte = new Date(req.query.end);
      range.$lte.setHours(23, 59, 59, 999);
    }

    if (!isValidObjectId(staffId)) {
      return res.status(400).json({ success: false, message: 'Invalid staff ID' });
    }

    const staffObjId = String(staffId);
    const dateMatch = Object.keys(range).length ? { createdAt: range } : {};

    let staffInfo = null, orders = [], items = [];
    try {
      [staffInfo, orders] = await Promise.all([
        User.findById(staffId, 'name role email phone').lean(),
        Order.find({
          ...dateMatch,
          $or: ['processedBy', 'assignedChef', 'assignedDelivery', 'assignedWaiter']
            .flatMap((field) => referenceIdClauses(field, staffObjId))
        }).select('orderNumber dailyOrderNumber status paymentStatus totalAmount items createdAt').lean()
      ]);
    } catch (queryError) {
      console.error('Staff detail query error:', queryError);
      throw queryError;
    }

    const itemsMap = new Map();
    (orders || []).forEach((order) => {
      (order.items || []).forEach((item) => {
        const itemName = item?.name || 'Unknown item';
        const qty = Number(item?.quantity) || 0;
        const price = Number(item?.price) || 0;
        const existing = itemsMap.get(itemName) || { quantity: 0, revenue: 0 };
        itemsMap.set(itemName, {
          quantity: existing.quantity + qty,
          revenue: existing.revenue + (price * qty)
        });
      });
    });

    items = Array.from(itemsMap.entries()).map(([name, data]) => ({
      _id: name,
      quantity: data.quantity,
      revenue: data.revenue
    })).sort((a, b) => b.quantity - a.quantity);

    if (!staffInfo) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }

    const detail = {
      staffId: staffInfo._id,
      name: staffInfo.name,
      role: staffInfo.role,
      email: staffInfo.email || '',
      phone: staffInfo.phone || '',
      summary: {
        totalOrders: orders.length,
        totalRevenue: Number(orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)).toFixed(2),
        avgOrderValue: orders.length ? Number(orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0) / orders.length).toFixed(2) : '0.00'
      },
      itemsBreakdown: Object.fromEntries(items.map((row) => [row._id, row.quantity])),
      recentOrders: orders.slice(0, 20).map((order) => ({
        orderId: order._id,
        orderNumber: order.dailyOrderNumber || order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        totalAmount: Number(order.totalAmount || 0).toFixed(2),
        itemCount: order.items?.length || 0,
        createdAt: order.createdAt
      }))
    };

    res.json({ success: true, data: { staffDetail: detail } });
  } catch (error) {
    console.error('Staff detail report error:', error.message, error.stack);
    res.status(500).json({ success: false, message: 'Failed to build staff detail report', error: error.message });
  }
});

module.exports = router;
