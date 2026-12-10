import QRCode from "qrcode";
import { db } from "../db.ts";
import { createNotification, logActivity } from "./notificationService.ts";

export interface InvoiceRecord {
  id: number;
  business_id: number;
  order_id: number;
  customer_id: number;
  invoice_number: string;
  subtotal: number;
  discount_amount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  status: "unpaid" | "paid" | "overdue";
  qr_payload: string;
  issued_at: string;
  paid_at: string | null;
  order_number?: string;
  customer_name?: string;
  customer_email?: string;
  customer_address?: string;
  qr_data_url?: string;
}

export function generateInvoiceForOrder(
  businessId: number,
  orderId: number,
  actorId?: number | null,
  actorRole = "Billing Agent"
): { invoice: InvoiceRecord; created: boolean } {
  const runTx = db.transaction(() => {
    const existing = db
      .prepare("SELECT * FROM invoices WHERE order_id = ? AND business_id = ?")
      .get(orderId, businessId) as InvoiceRecord | undefined;

    if (existing) {
      return { invoice: existing, created: false };
    }

    const order = db
      .prepare("SELECT * FROM orders WHERE id = ? AND business_id = ?")
      .get(orderId, businessId) as
      | {
          id: number;
          business_id: number;
          customer_id: number;
          order_number: string;
          status: string;
          subtotal: number;
          discount_amount: number;
          gst_amount: number;
          total_amount: number;
        }
      | undefined;

    if (!order) {
      throw new Error(`Order #${orderId} not found for this business.`);
    }

    if (order.status === "cancelled") {
      throw new Error(`Cannot generate an invoice for cancelled order ${order.order_number}.`);
    }

    const biz = db
      .prepare("SELECT name, gstin, gst_rate, currency FROM businesses WHERE id = ?")
      .get(businessId) as { name: string; gstin: string; gst_rate: number; currency: string };

    const seqRow = db
      .prepare("SELECT COALESCE(MAX(id), 0) + 1001 as next_num FROM invoices")
      .get() as { next_num: number };

    const invoiceNumber = `INV-2026-${seqRow.next_num}`;
    const qrPayload = JSON.stringify({
      invoice: invoiceNumber,
      order: order.order_number,
      business: biz.name,
      gstin: biz.gstin,
      amount: order.total_amount,
      currency: biz.currency,
    });

    const insertRes = db
      .prepare(
        `INSERT INTO invoices (business_id, order_id, customer_id, invoice_number, subtotal, discount_amount, gst_rate, gst_amount, total_amount, status, qr_payload)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', ?)`
      )
      .run(
        businessId,
        order.id,
        order.customer_id,
        invoiceNumber,
        order.subtotal,
        order.discount_amount,
        biz.gst_rate,
        order.gst_amount,
        order.total_amount,
        qrPayload
      );

    const createdInvoice = db
      .prepare("SELECT * FROM invoices WHERE id = ?")
      .get(Number(insertRes.lastInsertRowid)) as InvoiceRecord;

    const cust = db
      .prepare("SELECT user_id, name FROM customers WHERE id = ?")
      .get(order.customer_id) as { user_id: number | null; name: string } | undefined;

    if (cust?.user_id) {
      createNotification({
        businessId,
        targetRole: "customer",
        userId: cust.user_id,
        title: `Invoice ${invoiceNumber} Ready`,
        message: `Your invoice for order ${order.order_number} (₹${order.total_amount.toLocaleString("en-IN")}) has been generated.`,
        type: "success",
      });
    }

    logActivity({
      businessId,
      actorId: actorId ?? null,
      actorRole,
      action: "INVOICE_GENERATED",
      entityType: "invoice",
      entityId: createdInvoice.id,
      details: `Generated ${invoiceNumber} for order ${order.order_number} (₹${order.total_amount.toFixed(2)}).`,
    });

    return { invoice: createdInvoice, created: true };
  });

  return runTx();
}

export function recordInvoicePayment(params: {
  businessId: number;
  invoiceId: number;
  method: string;
  actorId?: number | null;
  actorRole: string;
}): InvoiceRecord {
  const runTx = db.transaction(() => {
    const invoice = db
      .prepare("SELECT * FROM invoices WHERE id = ? AND business_id = ?")
      .get(params.invoiceId, params.businessId) as InvoiceRecord | undefined;

    if (!invoice) {
      throw new Error("Invoice not found.");
    }
    if (invoice.status === "paid") {
      return invoice;
    }

    const refId = `PAY-${Date.now().toString(36).toUpperCase()}`;
    db.prepare(
      `INSERT INTO payments (business_id, invoice_id, customer_id, amount, method, reference_id, status)
       VALUES (?, ?, ?, ?, ?, ?, 'completed')`
    ).run(params.businessId, invoice.id, invoice.customer_id, invoice.total_amount, params.method, refId);

    db.prepare(
      `UPDATE invoices SET status = 'paid', paid_at = datetime('now') WHERE id = ?`
    ).run(invoice.id);

    const cust = db
      .prepare("SELECT user_id, name FROM customers WHERE id = ?")
      .get(invoice.customer_id) as { user_id: number | null; name: string } | undefined;

    createNotification({
      businessId: params.businessId,
      targetRole: "admin",
      title: `Payment Received: ${invoice.invoice_number}`,
      message: `${cust?.name ?? "Customer"} paid ₹${invoice.total_amount.toLocaleString("en-IN")} via ${params.method} (${refId}).`,
      type: "success",
    });

    logActivity({
      businessId: params.businessId,
      actorId: params.actorId ?? null,
      actorRole: params.actorRole,
      action: "PAYMENT_RECORDED",
      entityType: "invoice",
      entityId: invoice.id,
      details: `Marked ${invoice.invoice_number} paid via ${params.method} (Ref: ${refId}).`,
    });

    return db.prepare("SELECT * FROM invoices WHERE id = ?").get(invoice.id) as InvoiceRecord;
  });

  return runTx();
}

export async function attachQrToInvoice(invoice: InvoiceRecord): Promise<InvoiceRecord> {
  const payload = invoice.qr_payload || invoice.invoice_number;
  const qrDataUrl = await QRCode.toDataURL(payload, {
    width: 180,
    margin: 1,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });
  return { ...invoice, qr_data_url: qrDataUrl };
}
