import { db } from "../db.ts";
import { generateInvoiceForOrder, recordInvoicePayment } from "../services/invoiceService.ts";

export interface BillingSummary {
  total_invoices: number;
  paid_count: number;
  unpaid_count: number;
  collected_amount: number;
  pending_amount: number;
  unpaidInvoices: unknown[];
}

export function billingGetSummary(businessId: number): BillingSummary {
  const counts = db
    .prepare(
      `SELECT
         COUNT(*) as total_invoices,
         COALESCE(SUM(CASE WHEN i.status = 'paid' THEN 1 ELSE 0 END), 0) as paid_count,
         COALESCE(SUM(CASE WHEN i.status IN ('unpaid', 'overdue') AND o.status != 'cancelled' THEN 1 ELSE 0 END), 0) as unpaid_count,
         COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.total_amount ELSE 0 END), 0) as collected_amount,
         COALESCE(SUM(CASE WHEN i.status IN ('unpaid', 'overdue') AND o.status != 'cancelled' THEN i.total_amount ELSE 0 END), 0) as pending_amount
       FROM invoices i
       JOIN orders o ON o.id = i.order_id
       WHERE i.business_id = ?`
    )
    .get(businessId) as Omit<BillingSummary, "unpaidInvoices">;

  const unpaidInvoices = db
    .prepare(
      `SELECT i.id, i.invoice_number, o.order_number, c.name as customer_name, i.total_amount, i.status, i.issued_at
       FROM invoices i
       JOIN orders o ON o.id = i.order_id
       JOIN customers c ON c.id = i.customer_id
       WHERE i.business_id = ? AND i.status IN ('unpaid', 'overdue') AND o.status != 'cancelled'
       ORDER BY i.issued_at DESC
       LIMIT 10`
    )
    .all(businessId);

  return {
    total_invoices: counts?.total_invoices ?? 0,
    paid_count: counts?.paid_count ?? 0,
    unpaid_count: counts?.unpaid_count ?? 0,
    collected_amount: counts?.collected_amount ?? 0,
    pending_amount: counts?.pending_amount ?? 0,
    unpaidInvoices,
  };
}

export function billingGenerateInvoiceForOrder(
  businessId: number,
  orderIdentifier: string | number,
  actorId?: number | null
) {
  let orderRow: { id: number; order_number: string; status: string } | undefined;

  if (typeof orderIdentifier === "number" || /^\d+$/.test(String(orderIdentifier))) {
    orderRow = db
      .prepare("SELECT id, order_number, status FROM orders WHERE id = ? AND business_id = ?")
      .get(Number(orderIdentifier), businessId) as typeof orderRow;
  } else {
    orderRow = db
      .prepare("SELECT id, order_number, status FROM orders WHERE order_number = ? AND business_id = ?")
      .get(String(orderIdentifier).trim(), businessId) as typeof orderRow;
  }

  if (!orderRow) {
    // Try latest confirmed order without invoice
    orderRow = db
      .prepare(
        `SELECT o.id, o.order_number, o.status
         FROM orders o
         LEFT JOIN invoices i ON i.order_id = o.id
         WHERE o.business_id = ? AND o.status != 'cancelled' AND i.id IS NULL
         ORDER BY o.created_at DESC
         LIMIT 1`
      )
      .get(businessId) as typeof orderRow;
  }

  if (!orderRow) {
    return {
      success: false,
      message: "No matching un-invoiced order found. All active orders already have invoices.",
    };
  }

  const result = generateInvoiceForOrder(businessId, orderRow.id, actorId, "Smart Billing Agent");
  return {
    success: true,
    created: result.created,
    invoice: result.invoice,
    message: result.created
      ? `Generated GST invoice ${result.invoice.invoice_number} for order ${orderRow.order_number} (Total ₹${result.invoice.total_amount.toLocaleString("en-IN")}).`
      : `Invoice ${result.invoice.invoice_number} already exists for order ${orderRow.order_number} (duplicate billing prevented).`,
  };
}

export function billingMarkPaid(businessId: number, invoiceNumber: string, method = "UPI", actorId?: number | null) {
  const inv = db
    .prepare("SELECT id FROM invoices WHERE invoice_number = ? AND business_id = ?")
    .get(invoiceNumber.trim(), businessId) as { id: number } | undefined;
  if (!inv) {
    return { success: false, message: `Invoice ${invoiceNumber} not found.` };
  }
  const updated = recordInvoicePayment({
    businessId,
    invoiceId: inv.id,
    method,
    actorId,
    actorRole: "Smart Billing Agent",
  });
  return {
    success: true,
    invoice: updated,
    message: `Invoice ${updated.invoice_number} marked as paid via ${method}.`,
  };
}
