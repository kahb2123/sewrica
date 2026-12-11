const PERMISSION_LABELS = {
  'expenses:manage': 'Manage Expenses',
  'financials:manage': 'Manage Financials',
  'financials:view': 'View Financials',
  'ingredients:manage': 'Manage Ingredients',
  'materials:manage': 'Manage Materials',
  'materials:request': 'Request Materials',
  'materials:view_all': 'View All Material Requests',
  'menu:manage': 'Manage Menu',
  'orders:accept': 'Accept Orders',
  'orders:all': 'Manage All Orders',
  'orders:assign_chef': 'Assign Chefs',
  'orders:assign_delivery': 'Assign Delivery',
  'orders:complete_cooking': 'Complete Cooking',
  'orders:complete_delivery': 'Complete Deliveries',
  'orders:create': 'Create Orders',
  'orders:reject': 'Reject Orders',
  'orders:start_cooking': 'Start Cooking',
  'orders:start_delivery': 'Start Deliveries',
  'orders:update_status': 'Update Order Status',
  'orders:view': 'View Orders',
  'orders:view_assigned': 'View Assigned Orders',
  'payments:process': 'Process Payments',
  'payments:view': 'View Payments',
  'purchase_orders:manage': 'Manage Purchase Orders',
  'recipes:manage': 'Manage Recipes',
  'reports:export': 'Export Reports',
  'reports:view': 'View Reports',
  'staff:create': 'Create Staff',
  'staff:delete': 'Delete Staff',
  'staff:task_complete': 'Complete Staff Tasks',
  'staff:tasks_view': 'View Staff Tasks',
  'staff:update': 'Update Staff',
  'staff:view': 'View Staff',
  'stock_adjustments:manage': 'Manage Stock Adjustments',
  'suppliers:manage': 'Manage Suppliers',
  'tax:manage': 'Manage Tax',
  'uom:manage': 'Manage Units of Measure',
  'waste_records:manage': 'Manage Waste Records',
};

const PERMISSION_DESCRIPTIONS = {
  'orders:create': 'Allows creating new orders.',
  'orders:view': 'Allows viewing orders.',
  'orders:all': 'Allows managing all orders.',
  'orders:assign_chef': 'Allows assigning chefs to orders.',
  'orders:assign_delivery': 'Allows assigning delivery staff.',
  'orders:update_status': 'Allows changing order status.',
  'orders:accept': 'Allows accepting assigned work.',
  'orders:reject': 'Allows rejecting assigned work.',
  'orders:start_cooking': 'Allows starting order preparation.',
  'orders:complete_cooking': 'Allows marking preparation complete.',
  'orders:start_delivery': 'Allows starting a delivery.',
  'orders:complete_delivery': 'Allows completing a delivery.',
  'orders:view_assigned': 'Allows viewing assigned orders.',
  'staff:task_complete': 'Allows completing staff tasks.',
  'staff:tasks_view': 'Allows viewing staff tasks.',
};

export const formatIdentifier = (value = '') =>
  value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_:-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export const getPermissionLabel = (permission) => {
  if (PERMISSION_LABELS[permission]) return PERMISSION_LABELS[permission];
  const [domain, action] = permission.split(':');
  return `${formatIdentifier(action || permission)} ${formatIdentifier(domain || '')}`.trim();
};

export const getPermissionDescription = (permission) =>
  PERMISSION_DESCRIPTIONS[permission] || `${getPermissionLabel(permission)} access.`;
