import { FunctionDeclaration, GoogleGenAI, Type } from "@google/genai";
import { db } from "../db.ts";
import { logActivity } from "../services/notificationService.ts";
import { confirmOrderTransaction, refundCancelledOrderTransaction } from "../services/orderService.ts";
import { billingGenerateInvoiceForOrder, billingGetSummary, billingMarkPaid } from "./billingAgent.ts";
import { businessGetDailySummary } from "./businessAgent.ts";
import { customerDraftFollowUp, customerGetOrderLookup } from "./customerAgent.ts";
import { inventoryAdjustStock, inventoryGetStatus } from "./inventoryAgent.ts";
import { salesGetAnalytics } from "./salesAgent.ts";

export interface OrchestratorResult {
  reply: string;
  agentUsed: string;
  mode: "gemini" | "demo";
  toolCalls: Array<{ tool: string; agent: string; summary: string }>;
}

const ADMIN_TOOLS: FunctionDeclaration[] = [
  {
    name: "getSalesAnalytics",
    description:
      "Retrieve real-time today's sales, monthly revenue, total revenue, gross profit, and best-selling/slowest products from the Sales Analytics Agent.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "getInventoryStatus",
    description:
      "Retrieve current inventory counts, low-stock alerts, fast-moving/slow-moving products, and restock recommendations from the Smart Inventory Agent.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "adjustProductStock",
    description:
      "Restock or adjust inventory quantity for a specific product by SKU or partial product name via the Smart Inventory Agent.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        productIdentifier: {
          type: Type.STRING,
          description: "Product SKU (e.g. KSG-101) or partial product name (e.g. Desk Lamp).",
        },
        deltaQty: {
          type: Type.INTEGER,
          description: "Positive integer to add stock (restock) or negative integer to deduct stock.",
        },
        reason: {
          type: Type.STRING,
          description: "Short operational reason for the adjustment.",
        },
      },
      required: ["productIdentifier", "deltaQty"],
    },
  },
  {
    name: "getBillingSummary",
    description:
      "Retrieve invoice statistics, paid vs unpaid invoices, and pending payments from the Smart Billing Agent.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "generateInvoiceForOrder",
    description:
      "Generate a GST invoice for a specific order number or the latest un-invoiced active order via the Smart Billing Agent.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderIdentifier: {
          type: Type.STRING,
          description: "Order number like ORD-2026-1009 or leave empty for latest un-invoiced order.",
        },
      },
    },
  },
  {
    name: "markInvoicePaid",
    description:
      "Record payment and mark an unpaid or overdue GST invoice as paid via the Smart Billing Agent.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        invoiceNumber: {
          type: Type.STRING,
          description: "Invoice number such as INV-2026-0008. Leave empty to settle the oldest unpaid invoice if unambiguous.",
        },
        method: {
          type: Type.STRING,
          description: "Payment method such as UPI, Bank Transfer, Card, or Cash.",
        },
      },
    },
  },
  {
    name: "getPendingOrdersAndCustomers",
    description:
      "List pending customer orders awaiting confirmation or look up a specific order number via the Customer Communication Agent.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderNumber: {
          type: Type.STRING,
          description: "Optional order number to inspect.",
        },
      },
    },
  },
  {
    name: "confirmCustomerOrder",
    description:
      "Confirm a pending customer order atomically: deducts product stock, logs inventory movement, notifies customer, and auto-generates the GST invoice.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderIdentifier: {
          type: Type.STRING,
          description: "Order number like ORD-2026-1010, or empty to confirm the latest pending order.",
        },
      },
    },
  },
  {
    name: "refundCancelledOrder",
    description:
      "Admin-only refund execution: refunds a cancelled paid customer order, logs payment reversal, and notifies the customer.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderNumber: {
          type: Type.STRING,
          description: "Cancelled order number like ORD-2026-1009 (or empty for the latest cancelled order awaiting refund).",
        },
        method: {
          type: Type.STRING,
          description: "Refund method such as Original Payment Method, UPI, or Bank Transfer.",
        },
      },
    },
  },
  {
    name: "draftCustomerOutreach",
    description:
      "Draft a personalized follow-up or payment reminder message for a customer and queue it in Admin Approvals before sending.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerIdentifier: {
          type: Type.STRING,
          description: "Customer name or email (e.g. Aarav or aarav@example.com).",
        },
        purpose: {
          type: Type.STRING,
          description: "Subject or purpose of the outreach, e.g. Payment Reminder or Order Thank-You.",
        },
        draftMessage: {
          type: Type.STRING,
          description: "Polite, clear message text to send once approved.",
        },
      },
      required: ["customerIdentifier", "purpose", "draftMessage"],
    },
  },
  {
    name: "getDailyBusinessSummary",
    description:
      "Generate a comprehensive daily business summary, operational issues, and improvement recommendations from the Business Operations Agent.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
];

const CUSTOMER_TOOLS: FunctionDeclaration[] = [
  {
    name: "getMyOrdersAndInvoices",
    description: "Retrieve the logged-in customer's own order history, statuses, and invoice payment status.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "searchCatalogProducts",
    description: "Search available products, prices, descriptions, and stock availability in the store.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Optional search keyword" },
      },
    },
  },
];

function findProductByIdentifier(businessId: number, identifier: string) {
  const clean = identifier.trim().toLowerCase();
  if (!clean) return undefined;
  return (
    (db
      .prepare(
        `SELECT id, sku, name, stock_qty FROM products
         WHERE business_id = ? AND is_active = 1
           AND (LOWER(sku) = ? OR LOWER(name) LIKE ?)
         ORDER BY CASE WHEN LOWER(sku) = ? THEN 0 ELSE 1 END, id ASC
         LIMIT 1`
      )
      .get(businessId, clean, `%${clean}%`, clean) as
      | { id: number; sku: string; name: string; stock_qty: number }
      | undefined) ?? undefined
  );
}

function findCustomerByIdentifier(businessId: number, identifier: string) {
  const clean = identifier.trim().toLowerCase();
  if (!clean) return undefined;
  return db
    .prepare(
      `SELECT id, name, email FROM customers
       WHERE business_id = ? AND (LOWER(email) = ? OR LOWER(name) LIKE ?)
       ORDER BY id ASC LIMIT 1`
    )
    .get(businessId, clean, `%${clean}%`) as { id: number; name: string; email: string } | undefined;
}

function executeAdminTool(
  name: string,
  args: Record<string, unknown>,
  businessId: number,
  userId: number
): { agent: string; summary: string; data: unknown } {
  switch (name) {
    case "getSalesAnalytics": {
      const data = salesGetAnalytics(businessId);
      return {
        agent: "Sales Analytics Agent",
        summary: `Queried sales metrics (Today ₹${data.todaySales.toLocaleString("en-IN")}, Month ₹${data.monthlyRevenue.toLocaleString("en-IN")})`,
        data,
      };
    }
    case "getInventoryStatus": {
      const data = inventoryGetStatus(businessId);
      return {
        agent: "Smart Inventory Agent",
        summary: `Checked ${data.totalSkus} SKUs (${data.lowStockCount} low-stock alerts)`,
        data,
      };
    }
    case "adjustProductStock": {
      const prodIdent = String(args.productIdentifier ?? "");
      const deltaQty = Math.trunc(Number(args.deltaQty ?? 0));
      const reason = String(args.reason ?? "AI Smart Inventory Agent adjustment").trim();
      const prod = findProductByIdentifier(businessId, prodIdent);
      if (!prod) {
        return {
          agent: "Smart Inventory Agent",
          summary: `No matching SKU or product found for "${prodIdent}"`,
          data: { success: false, message: `Could not find an active product matching "${prodIdent}".` },
        };
      }
      if (!Number.isFinite(deltaQty) || deltaQty === 0) {
        return {
          agent: "Smart Inventory Agent",
          summary: "Invalid zero quantity adjustment skipped",
          data: { success: false, message: "Specify a non-zero integer quantity to add or deduct." },
        };
      }
      try {
        const res = inventoryAdjustStock({
          businessId,
          productId: prod.id,
          deltaQty,
          reason,
          actorId: userId,
          actorRole: "Smart Inventory Agent",
        });
        return {
          agent: "Smart Inventory Agent",
          summary: `Adjusted ${prod.sku} (${deltaQty >= 0 ? "+" : ""}${deltaQty} → ${res.new_qty} units)`,
          data: { success: true, ...res },
        };
      } catch (err: any) {
        return {
          agent: "Smart Inventory Agent",
          summary: err?.message ?? "Stock adjustment failed",
          data: { success: false, message: err?.message ?? "Stock adjustment failed." },
        };
      }
    }
    case "getBillingSummary": {
      const data = billingGetSummary(businessId);
      return {
        agent: "Smart Billing Agent",
        summary: `Inspected ${data.total_invoices} invoices (${data.unpaid_count} unpaid)`,
        data,
      };
    }
    case "generateInvoiceForOrder": {
      const data = billingGenerateInvoiceForOrder(businessId, String(args.orderIdentifier ?? ""), userId);
      return {
        agent: "Smart Billing Agent",
        summary: data.message,
        data,
      };
    }
    case "markInvoicePaid": {
      let invNum = String(args.invoiceNumber ?? "").trim();
      const method = String(args.method ?? "UPI").trim() || "UPI";
      if (!invNum) {
        const latestUnpaid = db
          .prepare(
            "SELECT invoice_number FROM invoices WHERE business_id = ? AND status IN ('unpaid', 'overdue') ORDER BY issued_at ASC LIMIT 1"
          )
          .get(businessId) as { invoice_number: string } | undefined;
        if (!latestUnpaid) {
          return {
            agent: "Smart Billing Agent",
            summary: "No unpaid invoices found",
            data: { success: false, message: "All invoices are already paid." },
          };
        }
        invNum = latestUnpaid.invoice_number;
      }
      try {
        const data = billingMarkPaid(businessId, invNum, method, userId);
        return {
          agent: "Smart Billing Agent",
          summary: data.message,
          data,
        };
      } catch (err: any) {
        return {
          agent: "Smart Billing Agent",
          summary: err?.message ?? "Could not mark invoice paid",
          data: { success: false, message: err?.message ?? "Payment recording failed." },
        };
      }
    }
    case "getPendingOrdersAndCustomers": {
      const data = customerGetOrderLookup({
        businessId,
        orderNumber: args.orderNumber ? String(args.orderNumber) : undefined,
      });
      return {
        agent: "Customer Communication Agent",
        summary: "Fetched customer order records",
        data,
      };
    }
    case "confirmCustomerOrder": {
      try {
        const res = confirmOrderTransaction({
          businessId,
          orderIdOrNumber: String(args.orderIdentifier ?? ""),
          actorId: userId,
          actorRole: "Business Operations Agent + Smart Billing Agent",
        });
        return {
          agent: "Business Operations Agent",
          summary: `Confirmed ${res.orderNumber} & generated ${res.invoice.invoice_number}`,
          data: { success: true, ...res },
        };
      } catch (err: any) {
        return {
          agent: "Business Operations Agent",
          summary: err?.message ?? "Order confirmation failed",
          data: { success: false, message: err?.message ?? "Could not confirm order." },
        };
      }
    }
    case "refundCancelledOrder": {
      let target = String(args.orderNumber ?? "").trim();
      if (!target) {
        const latestReq = db
          .prepare(
            "SELECT order_number FROM orders WHERE business_id = ? AND status = 'cancelled' AND refund_status = 'requested' ORDER BY cancelled_at DESC LIMIT 1"
          )
          .get(businessId) as { order_number: string } | undefined;
        if (!latestReq) {
          return {
            agent: "Smart Billing Agent",
            summary: "No cancelled orders awaiting admin refund",
            data: { success: false, message: "There are currently no cancelled orders requesting a refund." },
          };
        }
        target = latestReq.order_number;
      }
      try {
        const res = refundCancelledOrderTransaction({
          businessId,
          orderIdOrNumber: target,
          adminId: userId,
          method: args.method ? String(args.method) : "Original Payment Method",
        });
        return {
          agent: "Smart Billing Agent",
          summary: `Refunded ₹${res.refundAmount.toLocaleString("en-IN")} for ${target}`,
          data: { success: true, orderNumber: target, ...res },
        };
      } catch (err: any) {
        return {
          agent: "Smart Billing Agent",
          summary: err?.message ?? "Refund failed",
          data: { success: false, message: err?.message ?? "Could not process refund." },
        };
      }
    }
    case "draftCustomerOutreach": {
      const custIdent = String(args.customerIdentifier ?? "");
      const cust = findCustomerByIdentifier(businessId, custIdent);
      if (!cust) {
        return {
          agent: "Customer Communication Agent",
          summary: `No customer found matching "${custIdent}"`,
          data: { success: false, message: `Could not locate customer "${custIdent}".` },
        };
      }
      const res = customerDraftFollowUp({
        businessId,
        customerId: cust.id,
        purpose: String(args.purpose ?? "Customer Follow-up").trim(),
        draftMessage: String(args.draftMessage ?? "").trim(),
      });
      return {
        agent: "Customer Communication Agent",
        summary: res.message,
        data: res,
      };
    }
    case "getDailyBusinessSummary":
    default: {
      const data = businessGetDailySummary(businessId);
      return {
        agent: "Business Operations Agent",
        summary: `Compiled daily operations summary (${data.issues.length} active alerts)`,
        data,
      };
    }
  }
}

function executeCustomerTool(
  name: string,
  args: Record<string, unknown>,
  businessId: number,
  customerId: number
): { agent: string; summary: string; data: unknown } {
  if (name === "getMyOrdersAndInvoices") {
    const data = customerGetOrderLookup({ businessId, customerId });
    return {
      agent: "Customer Communication Agent",
      summary: `Retrieved ${data.orders?.length ?? 0} personal order(s)`,
      data,
    };
  }
  const q = String(args.query ?? "").trim().toLowerCase();
  const products = db
    .prepare(
      `SELECT p.name, p.sku, p.price, p.stock_qty, p.description, c.name as category
       FROM products p
       LEFT JOIN product_categories c ON c.id = p.category_id
       WHERE p.business_id = ? AND p.is_active = 1`
    )
    .all(businessId) as Array<{ name: string; sku: string; price: number; stock_qty: number; description: string; category: string }>;

  const filtered = q
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.category ?? "").toLowerCase().includes(q)
      )
    : products;

  return {
    agent: "Customer Communication Agent",
    summary: `Searched product catalog (${filtered.length} matching items)`,
    data: { products: filtered },
  };
}

function runRuleBasedFallback(params: {
  message: string;
  role: "admin" | "customer";
  businessId: number;
  userId: number;
  customerId?: number;
}): OrchestratorResult {
  const q = params.message.toLowerCase();

  if (params.role === "customer" && params.customerId) {
    if (q.includes("order") || q.includes("invoice") || q.includes("status") || q.includes("payment")) {
      const res = executeCustomerTool("getMyOrdersAndInvoices", {}, params.businessId, params.customerId);
      const orders = (res.data as { orders: Array<Record<string, unknown>> }).orders;
      if (!orders.length) {
        return {
          reply: "You have not placed any orders yet. Browse our catalog to add products to your cart!",
          agentUsed: "Customer Communication Agent",
          mode: "demo",
          toolCalls: [{ tool: "getMyOrdersAndInvoices", agent: res.agent, summary: res.summary }],
        };
      }
      const lines = orders.map(
        (o) =>
          `• **${o.order_number}** — Status: **${String(o.status).toUpperCase()}** · Total: **₹${Number(o.total_amount).toLocaleString("en-IN")}** · Invoice: ${o.invoice_number ?? "Pending confirmation"} (${o.invoice_status ?? "not issued"})`
      );
      return {
        reply: `Here are your latest orders from our records:\n\n${lines.join("\n")}`,
        agentUsed: "Customer Communication Agent",
        mode: "demo",
        toolCalls: [{ tool: "getMyOrdersAndInvoices", agent: res.agent, summary: res.summary }],
      };
    }

    const cat = executeCustomerTool("searchCatalogProducts", { query: "" }, params.businessId, params.customerId);
    const prods = (cat.data as { products: Array<{ name: string; price: number; stock_qty: number }> }).products.slice(0, 5);
    return {
      reply: `I can help with your orders, invoices, GST billing, or product catalog! Here are some featured products currently in stock:\n\n${prods
        .map((p) => `• **${p.name}** — ₹${p.price.toLocaleString("en-IN")} (${p.stock_qty} in stock)`)
        .join("\n")}\n\nAsk me about your order status, invoice details, or any product.`,
      agentUsed: "Customer Communication Agent",
      mode: "demo",
      toolCalls: [{ tool: "searchCatalogProducts", agent: cat.agent, summary: cat.summary }],
    };
  }

  // Admin Rule-Based Action Routing
  if (q.includes("confirm") && q.includes("order")) {
    const match = params.message.match(/ORD-\d+-\d+/i);
    const res = executeAdminTool("confirmCustomerOrder", { orderIdentifier: match ? match[0] : "" }, params.businessId, params.userId);
    const d = res.data as { success: boolean; orderNumber?: string; invoice?: { invoice_number: string; total_amount: number }; message?: string };
    return {
      reply: d.success
        ? `Confirmed **${d.orderNumber}**, deducted stock automatically, and issued GST invoice **${d.invoice?.invoice_number}** (₹${d.invoice?.total_amount.toLocaleString("en-IN")}).`
        : d.message ?? "Could not confirm order.",
      agentUsed: res.agent,
      mode: "demo",
      toolCalls: [{ tool: "confirmCustomerOrder", agent: res.agent, summary: res.summary }],
    };
  }

  if (q.includes("refund")) {
    const match = params.message.match(/ORD-\d+-\d+/i);
    const res = executeAdminTool("refundCancelledOrder", { orderNumber: match ? match[0] : "" }, params.businessId, params.userId);
    const d = res.data as { success: boolean; orderNumber?: string; refundAmount?: number; method?: string; message?: string };
    return {
      reply: d.success
        ? `Administrator refund processed: **₹${Number(d.refundAmount ?? 0).toLocaleString("en-IN")}** returned for cancelled order **${d.orderNumber}** via ${d.method}.`
        : d.message ?? "Could not process refund.",
      agentUsed: res.agent,
      mode: "demo",
      toolCalls: [{ tool: "refundCancelledOrder", agent: res.agent, summary: res.summary }],
    };
  }

  if (q.includes("mark") && q.includes("paid")) {
    const match = params.message.match(/INV-\d+-\d+/i);
    const res = executeAdminTool("markInvoicePaid", { invoiceNumber: match ? match[0] : "", method: "UPI" }, params.businessId, params.userId);
    return {
      reply: (res.data as { message: string }).message,
      agentUsed: res.agent,
      mode: "demo",
      toolCalls: [{ tool: "markInvoicePaid", agent: res.agent, summary: res.summary }],
    };
  }

  if (q.includes("draft") && (q.includes("reminder") || q.includes("follow") || q.includes("message"))) {
    const billing = billingGetSummary(params.businessId);
    const firstUnpaid = billing.unpaidInvoices[0] as { customer_name?: string; invoice_number?: string; total_amount?: number } | undefined;
    if (firstUnpaid?.customer_name) {
      const res = executeAdminTool(
        "draftCustomerOutreach",
        {
          customerIdentifier: firstUnpaid.customer_name,
          purpose: `Payment Reminder (${firstUnpaid.invoice_number})`,
          draftMessage: `Hello ${firstUnpaid.customer_name}, this is a courteous reminder regarding invoice ${firstUnpaid.invoice_number} for ₹${Number(firstUnpaid.total_amount ?? 0).toLocaleString("en-IN")}. Let us know if you need any assistance.`,
        },
        params.businessId,
        params.userId
      );
      return {
        reply: (res.data as { message: string }).message,
        agentUsed: res.agent,
        mode: "demo",
        toolCalls: [{ tool: "draftCustomerOutreach", agent: res.agent, summary: res.summary }],
      };
    }
  }

  if (q.includes("invoice") && (q.includes("generate") || q.includes("create") || q.includes("bill"))) {
    const match = params.message.match(/ORD-\d+-\d+/i);
    const res = executeAdminTool("generateInvoiceForOrder", { orderIdentifier: match ? match[0] : "" }, params.businessId, params.userId);
    return {
      reply: (res.data as { message: string }).message,
      agentUsed: "Smart Billing Agent",
      mode: "demo",
      toolCalls: [{ tool: "generateInvoiceForOrder", agent: res.agent, summary: res.summary }],
    };
  }

  if (q.includes("billing") || q.includes("unpaid") || q.includes("payment")) {
    const billing = billingGetSummary(params.businessId);
    const unpaidLines = (billing.unpaidInvoices as Array<{ invoice_number: string; customer_name: string; total_amount: number }>).map(
      (i) => `• **${i.invoice_number}** — ${i.customer_name} · ₹${Number(i.total_amount).toLocaleString("en-IN")}`
    );
    return {
      reply:
        `**Smart Billing Audit:** ${billing.total_invoices} total invoices (${billing.paid_count} paid totaling ₹${billing.collected_amount.toLocaleString("en-IN")}, ${billing.unpaid_count} unpaid totaling ₹${billing.pending_amount.toLocaleString("en-IN")}).` +
        (unpaidLines.length ? `\n\n**Pending Receivables:**\n${unpaidLines.join("\n")}` : "\n\nAll issued invoices are settled."),
      agentUsed: "Smart Billing Agent",
      mode: "demo",
      toolCalls: [{ tool: "getBillingSummary", agent: "Smart Billing Agent", summary: `Audited ${billing.total_invoices} invoices` }],
    };
  }

  if (q.includes("stock") || q.includes("inventory") || q.includes("running out") || q.includes("restock")) {
    const inv = inventoryGetStatus(params.businessId);
    const lowLines = inv.lowStock.map(
      (p) => `• **${p.name}** (${p.sku}): **${p.stock_qty}** units left (threshold ${p.low_stock_threshold})`
    );
    const recLines = inv.recommendations.map(
      (r) => `• Restock **+${r.recommended_add_qty} units** of ${r.name} (est. cost ₹${r.estimated_restock_cost.toLocaleString("en-IN")})`
    );
    return {
      reply:
        `**Inventory Overview:** ${inv.totalUnits} total units across ${inv.totalSkus} active SKUs (Stock cost value: ₹${inv.stockCostValue.toLocaleString("en-IN")}).\n\n` +
        (lowLines.length
          ? `**Low Stock Alerts (${lowLines.length}):**\n${lowLines.join("\n")}\n\n**Restock Recommendations:**\n${recLines.join("\n")}`
          : "All products are currently above their low-stock thresholds."),
      agentUsed: "Smart Inventory Agent",
      mode: "demo",
      toolCalls: [{ tool: "getInventoryStatus", agent: "Smart Inventory Agent", summary: `Checked ${inv.totalSkus} SKUs` }],
    };
  }

  if (q.includes("pending") && q.includes("order")) {
    const pending = customerGetOrderLookup({ businessId: params.businessId });
    const list = pending.pendingOrders ?? [];
    return {
      reply: list.length
        ? `There are **${list.length}** pending customer order(s):\n\n${list
            .map((o: any) => `• **${o.order_number}** — ${o.customer_name} · ₹${Number(o.total_amount).toLocaleString("en-IN")}`)
            .join("\n")}\n\nSay **"Confirm the latest pending order"** or confirm them in Orders to deduct stock and generate GST invoices.`
        : "There are currently 0 pending customer orders.",
      agentUsed: "Customer Communication Agent",
      mode: "demo",
      toolCalls: [{ tool: "getPendingOrdersAndCustomers", agent: "Customer Communication Agent", summary: `Found ${list.length} pending orders` }],
    };
  }

  if (q.includes("best") || q.includes("top") || q.includes("today") || q.includes("monthly") || q.includes("revenue") || q.includes("sales") || q.includes("report")) {
    const sales = salesGetAnalytics(params.businessId);
    const topLines = sales.bestSellingProducts
      .slice(0, 4)
      .map((p, idx) => `${idx + 1}. **${p.name}** — ${p.units_sold} sold · ₹${p.revenue.toLocaleString("en-IN")}`);
    return {
      reply:
        `**Sales Performance Report:**\n` +
        `• Today's Sales: **₹${sales.todaySales.toLocaleString("en-IN")}**\n` +
        `• Monthly Revenue: **₹${sales.monthlyRevenue.toLocaleString("en-IN")}**\n` +
        `• Total Revenue: **₹${sales.totalRevenue.toLocaleString("en-IN")}** (${sales.totalOrders} orders)\n` +
        `• Estimated Gross Profit: **₹${sales.grossProfit.toLocaleString("en-IN")}** (${sales.profitMarginPct}% margin)\n\n` +
        `**Best-Selling Products:**\n${topLines.join("\n")}\n\n**Insights:**\n${sales.insights.map((i) => `• ${i}`).join("\n")}`,
      agentUsed: "Sales Analytics Agent",
      mode: "demo",
      toolCalls: [{ tool: "getSalesAnalytics", agent: "Sales Analytics Agent", summary: "Analyzed live database sales records" }],
    };
  }

  const biz = businessGetDailySummary(params.businessId);
  return {
    reply:
      `**Daily Business Summary:**\n` +
      `• Today's Sales: **₹${biz.todaySales.toLocaleString("en-IN")}** · Monthly Revenue: **₹${biz.monthlyRevenue.toLocaleString("en-IN")}**\n` +
      `• Pending Orders: **${biz.pendingOrdersCount}** · Low Stock SKUs: **${biz.lowStockCount}** · Unpaid Invoices: **${biz.unpaidInvoicesCount}** (₹${biz.unpaidAmount.toLocaleString("en-IN")})\n\n` +
      `**Detected Issues:**\n${biz.issues.length ? biz.issues.map((i) => `• ${i}`).join("\n") : "• None"}\n\n` +
      `**Recommended Actions:**\n${biz.recommendations.map((r) => `• ${r}`).join("\n")}`,
    agentUsed: "Business Operations Agent",
    mode: "demo",
    toolCalls: [{ tool: "getDailyBusinessSummary", agent: "Business Operations Agent", summary: "Compiled daily operational summary" }],
  };
}

export async function runOrchestrator(params: {
  message: string;
  role: "admin" | "customer";
  businessId: number;
  userId: number;
  customerId?: number;
}): Promise<OrchestratorResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const biz = db.prepare("SELECT name, gst_rate, currency FROM businesses WHERE id = ?").get(params.businessId) as {
    name: string;
    gst_rate: number;
    currency: string;
  };

  let result: OrchestratorResult;

  if (!apiKey) {
    result = runRuleBasedFallback(params);
  } else {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });

    const tools = [{ functionDeclarations: params.role === "admin" ? ADMIN_TOOLS : CUSTOMER_TOOLS }];
    const systemInstruction =
      params.role === "admin"
        ? `You are PANTAcel Assistant, the central AI orchestrator for "${biz.name}" (currency: INR ₹, GST rate: ${biz.gst_rate}%). You coordinate 5 specialized agents: Smart Billing Agent, Smart Inventory Agent, Customer Communication Agent, Sales Analytics Agent, and Business Operations Agent. You have both read and execution tools: you can analyze sales, audit billing, check or adjust stock, confirm pending customer orders (deducting stock & generating GST invoices), mark invoices paid, and draft customer outreach into the approval queue. ALWAYS call the provided database tools before answering with figures or claiming an action happened. Never invent or guess numbers. Keep answers structured, concise, and executive.`
        : `You are PANTAcel Customer Support (Customer Communication Agent) for "${biz.name}" (currency: INR ₹, GST rate: ${biz.gst_rate}%). You help the signed-in customer with product questions, their own orders, and invoice details. ALWAYS call the provided tools before answering. Only reference the customer's own records returned by the tool.`;

    const executedTools: Array<{ tool: string; agent: string; summary: string }> = [];
    const contents: any[] = [{ role: "user", parts: [{ text: params.message }] }];

    let response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents,
      config: {
        systemInstruction,
        tools,
      },
    });

    for (let hop = 0; hop < 4; hop++) {
      const fnCalls = response.functionCalls;
      if (!fnCalls || fnCalls.length === 0) break;

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) contents.push(modelContent);

      const fnResponseParts: any[] = [];
      for (const call of fnCalls) {
        const callName = call.name ?? "";
        const callArgs = (call.args ?? {}) as Record<string, unknown>;
        const exec =
          params.role === "admin"
            ? executeAdminTool(callName, callArgs, params.businessId, params.userId)
            : executeCustomerTool(callName, callArgs, params.businessId, params.customerId ?? 0);

        executedTools.push({
          tool: callName,
          agent: exec.agent,
          summary: exec.summary,
        });

        fnResponseParts.push({
          functionResponse: {
            id: call.id,
            name: callName,
            response: { result: exec.data },
          },
        });
      }

      contents.push({ role: "user", parts: fnResponseParts });
      response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction,
          tools,
        },
      });
    }

    const primaryAgent = executedTools[0]?.agent ?? "PANTAcel Orchestrator";
    result = {
      reply: response.text ?? "I processed your request using the business tools.",
      agentUsed: primaryAgent,
      mode: "gemini",
      toolCalls: executedTools,
    };
  }

  db.prepare(
    `INSERT INTO chat_history (business_id, user_id, role, agent_used, message, tool_calls_json)
     VALUES (?, ?, 'user', ?, ?, '[]')`
  ).run(params.businessId, params.userId, "User", params.message);

  db.prepare(
    `INSERT INTO chat_history (business_id, user_id, role, agent_used, message, tool_calls_json)
     VALUES (?, ?, 'assistant', ?, ?, ?)`
  ).run(params.businessId, params.userId, result.agentUsed, result.reply, JSON.stringify(result.toolCalls));

  if (result.toolCalls.length > 0) {
    logActivity({
      businessId: params.businessId,
      actorId: params.userId,
      actorRole: result.agentUsed,
      action: "AI_ORCHESTRATION",
      entityType: "assistant",
      details: `Executed ${result.toolCalls.map((t) => t.tool).join(", ")} (${result.mode.toUpperCase()})`,
    });
  }

  return result;
}
