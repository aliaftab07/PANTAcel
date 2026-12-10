import { db } from "../db.ts";
import { generateInvoiceForOrder } from "./invoiceService.ts";
import { createNotification, logActivity } from "./notificationService.ts";

export interface ConfirmOrderParams {
  businessId: number;
  orderIdOrNumber: number | string;
  actorId?: number | null;
  actorRole?: string;
}

export function confirmOrderTransaction(params: ConfirmOrderParams) {
  const confirmTx = db.transaction(() => {
    let order:
      | {
          id: number;
          business_id: number;
          customer_id: number;
          order_number: string;
          status: string;
          total_amount: number;
        }
      | undefined;

    const raw = String(params.orderIdOrNumber ?? "").trim();
    if (typeof params.orderIdOrNumber === "number" || /^\d+$/.test(raw)) {
      order = db
        .prepare("SELECT * FROM orders WHERE id = ? AND business_id = ?")
        .get(Number(raw), params.businessId) as typeof order;
    } else if (raw) {
      order = db
        .prepare("SELECT * FROM orders WHERE LOWER(order_number) = LOWER(?) AND business_id = ?")
        .get(raw, params.businessId) as typeof order;
    } else {
      order = db
        .prepare("SELECT * FROM orders WHERE business_id = ? AND status = 'pending' ORDER BY created_at DESC, id DESC LIMIT 1")
        .get(params.businessId) as typeof order;
    }

    if (!order) {
      throw new Error(raw ? `Order "${raw}" not found.` : "No pending customer orders available to confirm.");
    }
    if (order.status !== "pending") {
      throw new Error(`Order ${order.order_number} is already "${order.status}". Duplicate confirmation prevented.`);
    }

    const items = db
      .prepare("SELECT * FROM order_items WHERE order_id = ?")
      .all(order.id) as Array<{ product_id: number; product_name: string; quantity: number }>;

    for (const item of items) {
      const prod = db
        .prepare("SELECT id, name, sku, stock_qty, low_stock_threshold FROM products WHERE id = ? AND business_id = ?")
        .get(item.product_id, params.businessId) as {
        id: number;
        name: string;
        sku: string;
        stock_qty: number;
        low_stock_threshold: number;
      };

      if (!prod) {
        throw new Error(`Product "${item.product_name}" is missing from catalog.`);
      }
      if (prod.stock_qty < item.quantity) {
        throw new Error(
          `Insufficient stock for ${prod.name} (Available: ${prod.stock_qty}, Needed: ${item.quantity}).`
        );
      }

      const newQty = prod.stock_qty - item.quantity;
      db.prepare("UPDATE products SET stock_qty = ?, sales_count = sales_count + ? WHERE id = ?").run(
        newQty,
        item.quantity,
        prod.id
      );

      db.prepare(
        `INSERT INTO inventory_transactions (business_id, product_id, change_qty, previous_qty, new_qty, reason, reference_type, reference_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 'order', ?, ?)`
      ).run(
        params.businessId,
        prod.id,
        -item.quantity,
        prod.stock_qty,
        newQty,
        `Order ${order.order_number} confirmed`,
        order.id,
        "Smart Inventory Agent"
      );

      if (newQty <= prod.low_stock_threshold) {
        createNotification({
          businessId: params.businessId,
          targetRole: "admin",
          title: `Low Stock Alert: ${prod.name}`,
          message: `Order ${order.order_number} reduced ${prod.sku} to ${newQty} units (threshold ${prod.low_stock_threshold}).`,
          type: "warning",
        });
      }
    }

    db.prepare(`UPDATE orders SET status = 'confirmed', confirmed_at = datetime('now') WHERE id = ?`).run(order.id);
    db.prepare(`UPDATE customers SET total_spent = total_spent + ?, orders_count = orders_count + 1 WHERE id = ?`).run(
      order.total_amount,
      order.customer_id
    );

    const cust = db.prepare("SELECT user_id, name FROM customers WHERE id = ?").get(order.customer_id) as {
      user_id: number | null;
      name: string;
    };

    if (cust?.user_id) {
      createNotification({
        businessId: params.businessId,
        targetRole: "customer",
        userId: cust.user_id,
        title: `Order ${order.order_number} Confirmed`,
        message: `Your order has been confirmed and your GST invoice is ready in your portal.`,
        type: "success",
      });
    }

    logActivity({
      businessId: params.businessId,
      actorId: params.actorId ?? null,
      actorRole: params.actorRole ?? "Admin + Inventory Agent",
      action: "ORDER_CONFIRMED",
      entityType: "order",
      entityId: order.id,
      details: `Confirmed order ${order.order_number}, deducted stock for ${items.length} line item(s).`,
    });

    const invoiceRes = generateInvoiceForOrder(
      params.businessId,
      order.id,
      params.actorId ?? null,
      "Smart Billing Agent"
    );

    return {
      orderNumber: order.order_number,
      customerName: cust?.name ?? "Customer",
      itemCount: items.length,
      invoice: invoiceRes.invoice,
    };
  });

  return confirmTx();
}

export function cancelOrderTransaction(params: {
  businessId: number;
  orderId: number;
  customerId?: number;
  actorId?: number | null;
  actorRole: "customer" | "admin";
  reason?: string;
}) {
  const cancelTx = db.transaction(() => {
    const order = params.customerId
      ? (db
          .prepare("SELECT * FROM orders WHERE id = ? AND business_id = ? AND customer_id = ?")
          .get(params.orderId, params.businessId, params.customerId) as any)
      : (db
          .prepare("SELECT * FROM orders WHERE id = ? AND business_id = ?")
          .get(params.orderId, params.businessId) as any);

    if (!order) {
      throw new Error("Order not found.");
    }
    if (order.status === "cancelled") {
      throw new Error(`Order ${order.order_number} is already cancelled.`);
    }
    if (params.actorRole === "customer" && !["pending", "confirmed"].includes(order.status)) {
      throw new Error(`Order ${order.order_number} cannot be cancelled because it is already "${order.status}".`);
    }

    const wasConfirmedOrShipped = ["confirmed", "shipped", "delivered"].includes(order.status);
    if (wasConfirmedOrShipped) {
      const items = db
        .prepare("SELECT * FROM order_items WHERE order_id = ?")
        .all(order.id) as Array<{ product_id: number; quantity: number }>;

      for (const item of items) {
        const prod = db
          .prepare("SELECT id, stock_qty FROM products WHERE id = ? AND business_id = ?")
          .get(item.product_id, params.businessId) as { id: number; stock_qty: number } | undefined;
        if (prod) {
          const newQty = prod.stock_qty + item.quantity;
          db.prepare("UPDATE products SET stock_qty = ?, sales_count = MAX(0, sales_count - ?) WHERE id = ?").run(
            newQty,
            item.quantity,
            prod.id
          );
          db.prepare(
            `INSERT INTO inventory_transactions (business_id, product_id, change_qty, previous_qty, new_qty, reason, reference_type, reference_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?, 'order', ?, ?)`
          ).run(
            params.businessId,
            prod.id,
            item.quantity,
            prod.stock_qty,
            newQty,
            `Order ${order.order_number} cancelled (${params.actorRole})`,
            order.id,
            "Smart Inventory Agent"
          );
        }
      }

      db.prepare(
        `UPDATE customers SET total_spent = MAX(0, total_spent - ?), orders_count = MAX(0, orders_count - 1) WHERE id = ?`
      ).run(order.total_amount, order.customer_id);
    }

    // Check whether customer already paid an invoice for this order
    const inv = db
      .prepare("SELECT id, invoice_number, status, total_amount FROM invoices WHERE order_id = ? AND business_id = ?")
      .get(order.id, params.businessId) as
      | { id: number; invoice_number: string; status: string; total_amount: number }
      | undefined;

    let paidTotal = 0;
    if (inv) {
      const payRow = db
        .prepare("SELECT COALESCE(SUM(amount), 0) as paid FROM payments WHERE invoice_id = ? AND status = 'completed' AND amount > 0")
        .get(inv.id) as { paid: number };
      paidTotal = payRow.paid > 0 ? payRow.paid : inv.status === "paid" ? inv.total_amount : 0;
    }

    const refundNeeded = paidTotal > 0;
    const refundStatus = refundNeeded ? "requested" : "none";
    const refundAmount = refundNeeded ? Math.round(paidTotal * 100) / 100 : 0;
    const cleanReason = String(params.reason ?? "").trim();

    if (params.actorRole === "customer" && !cleanReason) {
      throw new Error("Please select or enter a reason for cancelling this order.");
    }

    db.prepare(
      `UPDATE orders
       SET status = 'cancelled',
           cancelled_at = datetime('now'),
           refund_status = ?,
           refund_amount = ?,
           cancellation_reason = ?
       WHERE id = ?`
    ).run(refundStatus, refundAmount, cleanReason, order.id);

    const cust = db
      .prepare("SELECT id, user_id, name FROM customers WHERE id = ?")
      .get(order.customer_id) as { id: number; user_id: number | null; name: string };

    if (params.actorRole === "customer") {
      createNotification({
        businessId: params.businessId,
        targetRole: "admin",
        title: refundNeeded
          ? `Refund Requested: ${order.order_number} Cancelled`
          : `Order ${order.order_number} Cancelled by Customer`,
        message: refundNeeded
          ? `${cust?.name ?? "Customer"} cancelled paid order ${order.order_number}. Admin refund review required for ₹${refundAmount.toLocaleString("en-IN")}.`
          : `${cust?.name ?? "Customer"} cancelled order ${order.order_number}${cleanReason ? ` (${cleanReason})` : ""}.`,
        type: refundNeeded ? "warning" : "info",
      });
    } else if (cust?.user_id) {
      createNotification({
        businessId: params.businessId,
        targetRole: "customer",
        userId: cust.user_id,
        title: `Order ${order.order_number} Cancelled`,
        message: refundNeeded
          ? `Order ${order.order_number} has been cancelled. An administrator will process your refund of ₹${refundAmount.toLocaleString("en-IN")}.`
          : `Order ${order.order_number} has been cancelled.`,
        type: "info",
      });
    }

    logActivity({
      businessId: params.businessId,
      actorId: params.actorId ?? null,
      actorRole: params.actorRole,
      action: "ORDER_CANCELLED",
      entityType: "order",
      entityId: order.id,
      details: `${params.actorRole === "customer" ? cust?.name ?? "Customer" : "Admin"} cancelled ${order.order_number}${
        refundNeeded ? ` · Refund pending admin approval (₹${refundAmount.toLocaleString("en-IN")})` : ""
      }.`,
    });

    return db.prepare("SELECT * FROM orders WHERE id = ?").get(order.id);
  });

  return cancelTx();
}

export function refundCancelledOrderTransaction(params: {
  businessId: number;
  orderIdOrNumber: number | string;
  adminId: number;
  method?: string;
  note?: string;
}) {
  const refundTx = db.transaction(() => {
    const raw = String(params.orderIdOrNumber ?? "").trim();
    const order =
      typeof params.orderIdOrNumber === "number" || /^\d+$/.test(raw)
        ? (db.prepare("SELECT * FROM orders WHERE id = ? AND business_id = ?").get(Number(raw), params.businessId) as any)
        : (db
            .prepare("SELECT * FROM orders WHERE LOWER(order_number) = LOWER(?) AND business_id = ?")
            .get(raw, params.businessId) as any);

    if (!order) {
      throw new Error("Order not found.");
    }
    if (order.status !== "cancelled") {
      throw new Error(`Only cancelled orders can be refunded (current status: "${order.status}").`);
    }
    if (order.refund_status === "refunded") {
      throw new Error(`Order ${order.order_number} has already been refunded.`);
    }

    const inv = db
      .prepare("SELECT id, invoice_number, status, total_amount FROM invoices WHERE order_id = ? AND business_id = ?")
      .get(order.id, params.businessId) as
      | { id: number; invoice_number: string; status: string; total_amount: number }
      | undefined;

    let refundAmount = Number(order.refund_amount || 0);
    if (refundAmount <= 0 && inv && inv.status === "paid") {
      refundAmount = inv.total_amount;
    }

    if (refundAmount <= 0) {
      throw new Error(`No paid amount exists on order ${order.order_number} to refund.`);
    }

    const cleanMethod = String(params.method ?? "Original Payment Method").trim() || "Original Payment Method";
    const cleanNote = String(params.note ?? "").trim() || `Refunded by administrator via ${cleanMethod}`;

    db.prepare(
      `UPDATE orders
       SET refund_status = 'refunded',
           refund_amount = ?,
           refund_note = ?,
           refunded_at = datetime('now')
       WHERE id = ?`
    ).run(refundAmount, cleanNote, order.id);

    if (inv) {
      db.prepare(
        `INSERT INTO payments (business_id, invoice_id, customer_id, amount, method, reference_id, status, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, 'completed', datetime('now'))`
      ).run(
        params.businessId,
        inv.id,
        order.customer_id,
        -refundAmount,
        `Refund · ${cleanMethod}`,
        `REF-${order.order_number}`
      );
    }

    const cust = db
      .prepare("SELECT user_id, name FROM customers WHERE id = ?")
      .get(order.customer_id) as { user_id: number | null; name: string };

    if (cust?.user_id) {
      createNotification({
        businessId: params.businessId,
        targetRole: "customer",
        userId: cust.user_id,
        title: `Refund Issued for ${order.order_number}`,
        message: `Your refund of ₹${refundAmount.toLocaleString("en-IN")} has been processed by our administrator via ${cleanMethod}.`,
        type: "success",
      });
    }

    logActivity({
      businessId: params.businessId,
      actorId: params.adminId,
      actorRole: "Admin + Smart Billing Agent",
      action: "ORDER_REFUNDED",
      entityType: "order",
      entityId: order.id,
      details: `Administrator refunded ₹${refundAmount.toLocaleString("en-IN")} for cancelled order ${order.order_number} via ${cleanMethod}.`,
    });

    return {
      order: db.prepare("SELECT * FROM orders WHERE id = ?").get(order.id),
      refundAmount,
      method: cleanMethod,
    };
  });

  return refundTx();
}
