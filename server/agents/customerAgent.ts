import { db } from "../db.ts";
import { createNotification, logActivity } from "../services/notificationService.ts";

export function customerGetOrderLookup(params: {
  businessId: number;
  customerId?: number; // If provided, strictly isolate to this customer
  orderNumber?: string;
}) {
  if (params.customerId) {
    const orders = db
      .prepare(
        `SELECT o.id, o.order_number, o.status, o.subtotal, o.gst_amount, o.total_amount, o.created_at,
                i.invoice_number, i.status as invoice_status
         FROM orders o
         LEFT JOIN invoices i ON i.order_id = o.id
         WHERE o.business_id = ? AND o.customer_id = ?
         ORDER BY o.created_at DESC
         LIMIT 10`
      )
      .all(params.businessId, params.customerId);
    return { scope: "customer_only", orders };
  }

  if (params.orderNumber) {
    const order = db
      .prepare(
        `SELECT o.*, c.name as customer_name, c.email as customer_email,
                i.invoice_number, i.status as invoice_status
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
         LEFT JOIN invoices i ON i.order_id = o.id
         WHERE o.business_id = ? AND o.order_number = ?`
      )
      .get(params.businessId, params.orderNumber.trim());
    return { scope: "admin", order };
  }

  const pendingOrders = db
    .prepare(
      `SELECT o.id, o.order_number, c.name as customer_name, c.email as customer_email,
              o.status, o.total_amount, o.created_at
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.business_id = ? AND o.status = 'pending'
       ORDER BY o.created_at DESC`
    )
    .all(params.businessId);

  return { scope: "admin", pendingOrders };
}

export function customerDraftFollowUp(params: {
  businessId: number;
  customerId: number;
  purpose: string;
  draftMessage: string;
}) {
  const cust = db
    .prepare("SELECT id, name, email, user_id FROM customers WHERE id = ? AND business_id = ?")
    .get(params.customerId, params.businessId) as
    | { id: number; name: string; email: string; user_id: number | null }
    | undefined;

  if (!cust) {
    return { success: false, message: "Customer not found." };
  }

  const res = db
    .prepare(
      `INSERT INTO agent_approvals (business_id, agent_name, action_type, title, summary, payload_json, status)
       VALUES (?, 'Customer Communication Agent', 'send_customer_message', ?, ?, ?, 'pending')`
    )
    .run(
      params.businessId,
      `Message to ${cust.name}: ${params.purpose}`,
      `Requires admin approval before dispatching to ${cust.email}`,
      JSON.stringify({
        customer_id: cust.id,
        customer_name: cust.name,
        email: cust.email,
        user_id: cust.user_id,
        purpose: params.purpose,
        draft_message: params.draftMessage,
      })
    );

  logActivity({
    businessId: params.businessId,
    actorRole: "Customer Communication Agent",
    action: "MESSAGE_QUEUED_FOR_APPROVAL",
    entityType: "agent_approval",
    entityId: Number(res.lastInsertRowid),
    details: `Drafted "${params.purpose}" message for ${cust.name}, awaiting admin approval.`,
  });

  return {
    success: true,
    approvalId: Number(res.lastInsertRowid),
    message: `Drafted message for ${cust.name} and placed it in the Admin Approvals queue before sending.`,
  };
}

export function executeApprovedCustomerMessage(businessId: number, approvalId: number, adminId: number) {
  const row = db
    .prepare("SELECT * FROM agent_approvals WHERE id = ? AND business_id = ?")
    .get(approvalId, businessId) as { id: number; payload_json: string; title: string; status: string } | undefined;

  if (!row || row.status !== "pending") return;

  const payload = JSON.parse(row.payload_json) as {
    customer_name?: string;
    email?: string;
    user_id?: number | null;
    draft_message?: string;
  };

  if (payload.user_id) {
    createNotification({
      businessId,
      targetRole: "customer",
      userId: payload.user_id,
      title: row.title,
      message: payload.draft_message ?? row.title,
      type: "info",
    });
  }

  logActivity({
    businessId,
    actorId: adminId,
    actorRole: "Admin + Customer Communication Agent",
    action: "CUSTOMER_MESSAGE_DISPATCHED",
    entityType: "agent_approval",
    entityId: row.id,
    details: `Approved and delivered message to ${payload.customer_name ?? "customer"} (${payload.email ?? ""}).`,
  });
}
