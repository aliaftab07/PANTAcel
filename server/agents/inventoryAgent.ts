import { db } from "../db.ts";
import { createNotification, logActivity } from "../services/notificationService.ts";

export function inventoryGetStatus(businessId: number) {
  const products = db
    .prepare(
      `SELECT p.id, p.sku, p.name, c.name as category_name, p.price, p.cost_price,
              p.stock_qty, p.low_stock_threshold,
              COALESCE(SUM(oi.quantity), 0) as units_sold
       FROM products p
       LEFT JOIN product_categories c ON c.id = p.category_id
       LEFT JOIN order_items oi ON oi.product_id = p.id
       WHERE p.business_id = ? AND p.is_active = 1
       GROUP BY p.id
       ORDER BY p.stock_qty ASC`
    )
    .all(businessId) as Array<{
      id: number;
      sku: string;
      name: string;
      category_name: string | null;
      price: number;
      cost_price: number;
      stock_qty: number;
      low_stock_threshold: number;
      units_sold: number;
    }>;

  const totalUnits = products.reduce((s, p) => s + p.stock_qty, 0);
  const stockValue = products.reduce((s, p) => s + p.stock_qty * p.cost_price, 0);
  const lowStock = products.filter((p) => p.stock_qty <= p.low_stock_threshold);

  const sortedByDemand = [...products].sort((a, b) => b.units_sold - a.units_sold);
  const fastMoving = sortedByDemand.slice(0, 3);
  const slowMoving = [...sortedByDemand].reverse().slice(0, 3);

  const recommendations = lowStock.map((p) => {
    const suggestedRestock = Math.max(10, p.low_stock_threshold * 2 - p.stock_qty + Math.ceil(p.units_sold * 0.4));
    return {
      product_id: p.id,
      sku: p.sku,
      name: p.name,
      current_stock: p.stock_qty,
      threshold: p.low_stock_threshold,
      units_sold: p.units_sold,
      recommended_add_qty: suggestedRestock,
      estimated_restock_cost: Math.round(suggestedRestock * p.cost_price),
    };
  });

  return {
    totalSkus: products.length,
    totalUnits,
    stockCostValue: Math.round(stockValue),
    lowStockCount: lowStock.length,
    lowStock,
    fastMoving,
    slowMoving,
    recommendations,
    products,
  };
}

export function inventoryAdjustStock(params: {
  businessId: number;
  productId: number;
  deltaQty: number;
  reason: string;
  actorId?: number | null;
  actorRole?: string;
}) {
  const runTx = db.transaction(() => {
    const prod = db
      .prepare("SELECT id, name, sku, stock_qty, low_stock_threshold FROM products WHERE id = ? AND business_id = ?")
      .get(params.productId, params.businessId) as
      | { id: number; name: string; sku: string; stock_qty: number; low_stock_threshold: number }
      | undefined;

    if (!prod) {
      throw new Error("Product not found.");
    }

    const newQty = prod.stock_qty + params.deltaQty;
    if (newQty < 0) {
      throw new Error(`Insufficient stock for ${prod.name}. Available: ${prod.stock_qty}`);
    }

    db.prepare("UPDATE products SET stock_qty = ? WHERE id = ?").run(newQty, prod.id);

    db.prepare(
      `INSERT INTO inventory_transactions (business_id, product_id, change_qty, previous_qty, new_qty, reason, reference_type, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)`
    ).run(
      params.businessId,
      prod.id,
      params.deltaQty,
      prod.stock_qty,
      newQty,
      params.reason,
      params.actorRole ?? "Smart Inventory Agent"
    );

    if (newQty <= prod.low_stock_threshold) {
      createNotification({
        businessId: params.businessId,
        targetRole: "admin",
        title: `Low Stock Alert: ${prod.name}`,
        message: `${prod.sku} now has ${newQty} units remaining (threshold ${prod.low_stock_threshold}).`,
        type: "warning",
      });
    }

    logActivity({
      businessId: params.businessId,
      actorId: params.actorId ?? null,
      actorRole: params.actorRole ?? "Smart Inventory Agent",
      action: "INVENTORY_ADJUSTED",
      entityType: "product",
      entityId: prod.id,
      details: `${prod.sku} adjusted by ${params.deltaQty >= 0 ? "+" : ""}${params.deltaQty} (${prod.stock_qty} -> ${newQty}). Reason: ${params.reason}`,
    });

    return { product: { ...prod, stock_qty: newQty }, previous_qty: prod.stock_qty, new_qty: newQty };
  });

  return runTx();
}
