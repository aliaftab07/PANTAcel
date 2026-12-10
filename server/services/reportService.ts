import { db } from "../db.ts";

export interface DashboardMetrics {
  totalRevenue: number;
  todaySales: number;
  totalOrders: number;
  totalCustomers: number;
  totalProducts: number;
  lowStockProductsCount: number;
  pendingPaymentsAmount: number;
  pendingPaymentsCount: number;
  monthlyRevenue: number;
  grossProfit: number;
  monthlySeries: Array<{ label: string; revenue: number; orders: number }>;
  weeklySeries: Array<{ label: string; revenue: number }>;
  bestSellingProducts: Array<{
    id: number;
    sku: string;
    name: string;
    price: number;
    stock_qty: number;
    units_sold: number;
    revenue: number;
  }>;
  lowStockProducts: Array<{
    id: number;
    sku: string;
    name: string;
    stock_qty: number;
    low_stock_threshold: number;
    price: number;
  }>;
  recentOrders: Array<{
    id: number;
    order_number: string;
    customer_name: string;
    status: string;
    total_amount: number;
    created_at: string;
  }>;
  recentTransactions: Array<{
    id: number;
    invoice_number: string;
    customer_name: string;
    amount: number;
    method: string;
    reference_id: string;
    paid_at: string;
  }>;
  recentActivities: Array<{
    id: number;
    actor_role: string;
    action: string;
    entity_type: string;
    details: string;
    created_at: string;
  }>;
}

export function getDashboardMetrics(businessId: number): DashboardMetrics {
  const revRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount), 0) as total
       FROM orders
       WHERE business_id = ? AND status != 'cancelled'`
    )
    .get(businessId) as { total: number };

  const todayRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount), 0) as total
       FROM orders
       WHERE business_id = ? AND status != 'cancelled' AND date(created_at) = date('now')`
    )
    .get(businessId) as { total: number };

  const monthRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount), 0) as total
       FROM orders
       WHERE business_id = ? AND status != 'cancelled' AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')`
    )
    .get(businessId) as { total: number };

  const ordersCountRow = db
    .prepare(`SELECT COUNT(*) as c FROM orders WHERE business_id = ?`)
    .get(businessId) as { c: number };

  const customersCountRow = db
    .prepare(`SELECT COUNT(*) as c FROM customers WHERE business_id = ?`)
    .get(businessId) as { c: number };

  const productsCountRow = db
    .prepare(`SELECT COUNT(*) as c FROM products WHERE business_id = ? AND is_active = 1`)
    .get(businessId) as { c: number };

  const lowStockProducts = db
    .prepare(
      `SELECT id, sku, name, stock_qty, low_stock_threshold, price
       FROM products
       WHERE business_id = ? AND is_active = 1 AND stock_qty <= low_stock_threshold
       ORDER BY stock_qty ASC`
    )
    .all(businessId) as DashboardMetrics["lowStockProducts"];

  const pendingInvRow = db
    .prepare(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(i.total_amount), 0) as amt
       FROM invoices i
       JOIN orders o ON o.id = i.order_id
       WHERE i.business_id = ? AND i.status IN ('unpaid', 'overdue') AND o.status != 'cancelled'`
    )
    .get(businessId) as { cnt: number; amt: number };

  const profitRow = db
    .prepare(
      `SELECT COALESCE(SUM((oi.unit_price - p.cost_price) * oi.quantity), 0) as profit
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       WHERE o.business_id = ? AND o.status != 'cancelled'`
    )
    .get(businessId) as { profit: number };

  // Build 6-month series from real DB
  const monthlyRaw = db
    .prepare(
      `SELECT strftime('%Y-%m', created_at) as ym,
              COALESCE(SUM(total_amount), 0) as revenue,
              COUNT(*) as orders
       FROM orders
       WHERE business_id = ? AND status != 'cancelled'
       GROUP BY ym
       ORDER BY ym ASC`
    )
    .all(businessId) as Array<{ ym: string; revenue: number; orders: number }>;

  const monthlyMap = new Map(monthlyRaw.map((r) => [r.ym, r]));
  const monthlySeries: DashboardMetrics["monthlySeries"] = [];
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const hit = monthlyMap.get(ym);
    monthlySeries.push({
      label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      revenue: Math.round((hit?.revenue ?? 0) * 100) / 100,
      orders: hit?.orders ?? 0,
    });
  }

  // Build 7-day series from real DB
  const weeklyRaw = db
    .prepare(
      `SELECT date(created_at) as d, COALESCE(SUM(total_amount), 0) as revenue
       FROM orders
       WHERE business_id = ? AND status != 'cancelled' AND date(created_at) >= date('now', '-6 days')
       GROUP BY d`
    )
    .all(businessId) as Array<{ d: string; revenue: number }>;

  const weeklyMap = new Map(weeklyRaw.map((r) => [r.d, r.revenue]));
  const weeklySeries: DashboardMetrics["weeklySeries"] = [];
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const isoDate = d.toISOString().slice(0, 10);
    weeklySeries.push({
      label: i === 0 ? "Today" : dayNames[d.getDay()],
      revenue: Math.round((weeklyMap.get(isoDate) ?? 0) * 100) / 100,
    });
  }

  const bestSellingProducts = db
    .prepare(
      `SELECT p.id, p.sku, p.name, p.price, p.stock_qty,
              COALESCE(SUM(oi.quantity), 0) as units_sold,
              COALESCE(SUM(oi.total_price), 0) as revenue
       FROM products p
       LEFT JOIN order_items oi ON oi.product_id = p.id
       LEFT JOIN orders o ON o.id = oi.order_id AND o.status != 'cancelled'
       WHERE p.business_id = ? AND p.is_active = 1
       GROUP BY p.id
       ORDER BY units_sold DESC, revenue DESC
       LIMIT 6`
    )
    .all(businessId) as DashboardMetrics["bestSellingProducts"];

  const recentOrders = db
    .prepare(
      `SELECT o.id, o.order_number, c.name as customer_name, o.status, o.total_amount, o.created_at
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.business_id = ?
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT 6`
    )
    .all(businessId) as DashboardMetrics["recentOrders"];

  const recentTransactions = db
    .prepare(
      `SELECT p.id, i.invoice_number, c.name as customer_name, p.amount, p.method, p.reference_id, p.paid_at
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN customers c ON c.id = p.customer_id
       WHERE p.business_id = ?
       ORDER BY p.paid_at DESC, p.id DESC
       LIMIT 6`
    )
    .all(businessId) as DashboardMetrics["recentTransactions"];

  const recentActivities = db
    .prepare(
      `SELECT id, actor_role, action, entity_type, details, created_at
       FROM activity_logs
       WHERE business_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 8`
    )
    .all(businessId) as DashboardMetrics["recentActivities"];

  return {
    totalRevenue: Math.round(revRow.total * 100) / 100,
    todaySales: Math.round(todayRow.total * 100) / 100,
    totalOrders: ordersCountRow.c,
    totalCustomers: customersCountRow.c,
    totalProducts: productsCountRow.c,
    lowStockProductsCount: lowStockProducts.length,
    pendingPaymentsAmount: Math.round(pendingInvRow.amt * 100) / 100,
    pendingPaymentsCount: pendingInvRow.cnt,
    monthlyRevenue: Math.round(monthRow.total * 100) / 100,
    grossProfit: Math.round(profitRow.profit * 100) / 100,
    monthlySeries,
    weeklySeries,
    bestSellingProducts,
    lowStockProducts,
    recentOrders,
    recentTransactions,
    recentActivities,
  };
}

export function generateSalesReportCsv(businessId: number): string {
  const rows = db
    .prepare(
      `SELECT o.order_number, o.created_at, c.name as customer_name, c.email as customer_email,
              o.status, o.subtotal, o.discount_amount, o.gst_amount, o.total_amount,
              COALESCE(i.invoice_number, 'UNINVOICED') as invoice_number,
              COALESCE(i.status, 'pending') as payment_status
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       LEFT JOIN invoices i ON i.order_id = o.id
       WHERE o.business_id = ?
       ORDER BY o.created_at DESC`
    )
    .all(businessId) as Array<Record<string, string | number>>;

  const headers = [
    "Order Number",
    "Created At",
    "Customer Name",
    "Customer Email",
    "Order Status",
    "Subtotal (INR)",
    "Discount (INR)",
    "GST (INR)",
    "Total (INR)",
    "Invoice Number",
    "Payment Status",
  ];

  const escapeCsv = (val: string | number) => {
    const s = String(val ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  };

  const lines = [headers.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.order_number,
        r.created_at,
        r.customer_name,
        r.customer_email,
        r.status,
        r.subtotal,
        r.discount_amount,
        r.gst_amount,
        r.total_amount,
        r.invoice_number,
        r.payment_status,
      ]
        .map(escapeCsv)
        .join(",")
    );
  }
  return lines.join("\n");
}
