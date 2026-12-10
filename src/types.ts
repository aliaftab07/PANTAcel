export type UserRole = "admin" | "customer";

export interface AuthUser {
  id: number;
  business_id: number;
  name: string;
  email: string;
  role: UserRole;
  customer_id?: number;
}

export interface BusinessProfile {
  id: number;
  name: string;
  gstin: string;
  gst_rate: number;
  address: string;
  phone: string;
  email: string;
  currency: string;
  low_stock_threshold: number;
}

export interface CustomerProfile {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  total_spent: number;
  orders_count: number;
  created_at?: string;
}

export interface ProductCategory {
  id: number;
  name: string;
  description: string;
}

export interface ProductItem {
  id: number;
  category_id: number | null;
  category_name: string | null;
  sku: string;
  name: string;
  description: string;
  price: number;
  cost_price?: number;
  stock_qty: number;
  low_stock_threshold: number;
  image_url: string;
  sales_count: number;
  units_sold?: number;
}

export interface OrderItemLine {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  customer_id: number;
  customer_name?: string;
  customer_email?: string;
  status: "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";
  subtotal: number;
  discount_amount: number;
  gst_amount: number;
  total_amount: number;
  notes: string;
  refund_status?: "none" | "requested" | "refunded";
  refund_amount?: number;
  refund_note?: string;
  cancellation_reason?: string;
  cancelled_at?: string | null;
  refunded_at?: string | null;
  created_at: string;
  confirmed_at: string | null;
  invoice_id?: number | null;
  invoice_number?: string | null;
  invoice_status?: "unpaid" | "paid" | "overdue" | null;
  items: OrderItemLine[];
}

export interface InvoiceRecord {
  id: number;
  order_id: number;
  order_number: string;
  customer_id: number;
  customer_name: string;
  customer_email: string;
  customer_address?: string;
  invoice_number: string;
  subtotal: number;
  discount_amount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  status: "unpaid" | "paid" | "overdue";
  qr_payload: string;
  qr_data_url?: string;
  issued_at: string;
  paid_at: string | null;
  items?: OrderItemLine[];
}

export interface DashboardData {
  metrics: {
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
  };
  opsSummary: {
    issues: string[];
    recommendations: string[];
    pendingOrdersCount: number;
    lowStockCount: number;
    unpaidInvoicesCount: number;
    pendingApprovalsCount: number;
  };
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "alert";
  is_read: number;
  created_at: string;
}

export interface ActivityLogItem {
  id: number;
  actor_role: string;
  action: string;
  entity_type: string;
  details: string;
  created_at: string;
}

export interface AgentApprovalItem {
  id: number;
  agent_name: string;
  action_type: string;
  title: string;
  summary: string;
  payload_json: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export interface ChatMessageItem {
  id?: number;
  role: "user" | "assistant";
  agent_used: string;
  message: string;
  tool_calls?: Array<{ tool: string; agent: string; summary: string }>;
  mode?: "gemini" | "demo";
  created_at?: string;
}
