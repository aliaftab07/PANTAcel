import { db } from "../db.ts";
import { logActivity } from "../services/notificationService.ts";
import { billingGetSummary } from "./billingAgent.ts";
import { inventoryAdjustStock, inventoryGetStatus } from "./inventoryAgent.ts";
import { salesGetAnalytics } from "./salesAgent.ts";

export function businessGetDailySummary(businessId: number) {
  const sales = salesGetAnalytics(businessId);
  const inventory = inventoryGetStatus(businessId);
  const billing = billingGetSummary(businessId);

  const pendingOrdersCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM orders WHERE business_id = ? AND status = 'pending'")
      .get(businessId) as { c: number }
  ).c;

  const pendingApprovalsCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM agent_approvals WHERE business_id = ? AND status = 'pending'")
      .get(businessId) as { c: number }
  ).c;

  const issues: string[] = [];
  const recommendations: string[] = [];

  if (pendingOrdersCount > 0) {
    issues.push(`${pendingOrdersCount} customer order(s) are pending confirmation and invoicing.`);
    recommendations.push("Review and confirm pending orders to trigger automatic stock deduction and GST invoice generation.");
  }

  if (inventory.lowStockCount > 0) {
    const names = inventory.lowStock.map((p) => `${p.name} (${p.stock_qty} left)`).join(", ");
    issues.push(`${inventory.lowStockCount} product(s) are below restock threshold: ${names}.`);
    recommendations.push("Approve the Smart Inventory Agent restock batch for fast-moving low-stock SKUs.");
  }

  if ((billing.unpaid_count ?? 0) > 0) {
    issues.push(
      `${billing.unpaid_count} invoice(s) totaling ₹${Number(billing.pending_amount ?? 0).toLocaleString("en-IN")} remain unpaid.`
    );
    recommendations.push("Dispatch polite payment reminder notifications via the Customer Communication Agent.");
  }

  if (issues.length === 0) {
    recommendations.push("Operations are healthy: no pending orders, stockouts, or overdue receivables detected.");
  }

  return {
    todaySales: sales.todaySales,
    monthlyRevenue: sales.monthlyRevenue,
    totalRevenue: sales.totalRevenue,
    grossProfit: sales.grossProfit,
    pendingOrdersCount,
    lowStockCount: inventory.lowStockCount,
    unpaidInvoicesCount: billing.unpaid_count ?? 0,
    unpaidAmount: billing.pending_amount ?? 0,
    pendingApprovalsCount,
    issues,
    recommendations,
  };
}

export function executeApprovedBusinessAction(businessId: number, approvalId: number, adminId: number) {
  const row = db
    .prepare("SELECT * FROM agent_approvals WHERE id = ? AND business_id = ?")
    .get(approvalId, businessId) as { id: number; action_type: string; payload_json: string; status: string } | undefined;

  if (!row || row.status !== "pending") return;

  if (row.action_type === "restock_purchase_order") {
    const payload = JSON.parse(row.payload_json) as {
      restock_items?: Array<{ product_id: number; add_qty: number; name: string }>;
    };
    for (const item of payload.restock_items ?? []) {
      inventoryAdjustStock({
        businessId,
        productId: item.product_id,
        deltaQty: item.add_qty,
        reason: `Approved Business Operations Agent restock PO (#${row.id})`,
        actorId: adminId,
        actorRole: "Admin + Business Operations Agent",
      });
    }
    logActivity({
      businessId,
      actorId: adminId,
      actorRole: "Admin + Business Operations Agent",
      action: "RESTOCK_PO_EXECUTED",
      entityType: "agent_approval",
      entityId: row.id,
      details: `Executed restock batch for ${(payload.restock_items ?? []).length} low-stock SKUs.`,
    });
  }
}
