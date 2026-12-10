import React, { useEffect, useState } from "react";
import { Bar } from "react-chartjs-2";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Mail,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type {
  ActivityLogItem,
  BusinessProfile,
  CustomerProfile,
  InvoiceRecord,
  NotificationItem,
  OrderRecord,
  ProductCategory,
  ProductItem,
} from "../types";
import { apiFetch, formatINR, formatShortDate } from "../utils/api";
import { downloadBusinessReportPdf, downloadInvoicePdf } from "../utils/pdfExport";
import { ProductVisual } from "./ProductVisual";

/* ============================================================================
   1. PRODUCTS & SMART INVENTORY WORKSPACE
============================================================================ */

export function InventoryWorkspace({ token }: { token: string }) {
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [fastMoving, setFastMoving] = useState<ProductItem[]>([]);
  const [slowMoving, setSlowMoving] = useState<ProductItem[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<ProductItem | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [formSku, setFormSku] = useState("");
  const [formName, setFormName] = useState("");
  const [formCatId, setFormCatId] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formPrice, setFormPrice] = useState("");
  const [formCost, setFormCost] = useState("");
  const [formStock, setFormStock] = useState("15");
  const [formThresh, setFormThresh] = useState("8");

  const [deltaQty, setDeltaQty] = useState("10");
  const [adjustReason, setAdjustReason] = useState("Supplier replenishment");

  async function loadInventory() {
    try {
      const res = await apiFetch<{
        categories: ProductCategory[];
        inventory: {
          products: ProductItem[];
          fastMoving: ProductItem[];
          slowMoving: ProductItem[];
          recommendations: any[];
        };
        transactions: any[];
      }>("/api/admin/products", { token });
      setCategories(res.categories);
      setProducts(res.inventory.products);
      setFastMoving(res.inventory.fastMoving);
      setSlowMoving(res.inventory.slowMoving);
      setRecommendations(res.inventory.recommendations);
      setTransactions(res.transactions);
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadInventory();
  }, [token]);

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      if (editingProduct) {
        await apiFetch(`/api/admin/products/${editingProduct.id}`, {
          method: "PUT",
          token,
          body: {
            category_id: formCatId ? Number(formCatId) : null,
            name: formName,
            description: formDesc,
            price: Number(formPrice),
            cost_price: Number(formCost),
            low_stock_threshold: Number(formThresh),
          },
        });
        setFeedback(`Updated "${formName}".`);
      } else {
        await apiFetch("/api/admin/products", {
          method: "POST",
          token,
          body: {
            category_id: formCatId ? Number(formCatId) : null,
            sku: formSku,
            name: formName,
            description: formDesc,
            price: Number(formPrice),
            cost_price: Number(formCost),
            stock_qty: Number(formStock),
            low_stock_threshold: Number(formThresh),
          },
        });
        setFeedback(`Added "${formName}" to catalog.`);
      }
      setShowAddProduct(false);
      setEditingProduct(null);
      await loadInventory();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleArchiveProduct(p: ProductItem) {
    setError(null);
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: "DELETE", token });
      setFeedback(`Archived "${p.name}".`);
      await loadInventory();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleAdjustStock(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustingProduct) return;
    setError(null);
    try {
      await apiFetch("/api/admin/inventory/adjust", {
        method: "POST",
        token,
        body: {
          productId: adjustingProduct.id,
          deltaQty: Number(deltaQty),
          reason: adjustReason,
        },
      });
      setFeedback(`Updated stock for ${adjustingProduct.name}.`);
      setAdjustingProduct(null);
      await loadInventory();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await apiFetch("/api/admin/categories", {
        method: "POST",
        token,
        body: { name: newCategoryName.trim() },
      });
      setNewCategoryName("");
      await loadInventory();
    } catch (err: any) {
      setError(err.message);
    }
  }

  function openCreateModal() {
    setEditingProduct(null);
    setFormSku(`SKU-NEW-${Math.floor(10 + Math.random() * 89)}`);
    setFormName("");
    setFormCatId(categories[0] ? String(categories[0].id) : "");
    setFormDesc("");
    setFormPrice("");
    setFormCost("");
    setFormStock("15");
    setFormThresh("8");
    setShowAddProduct(true);
  }

  function openEditModal(p: ProductItem) {
    setEditingProduct(p);
    setFormSku(p.sku);
    setFormName(p.name);
    setFormCatId(p.category_id ? String(p.category_id) : "");
    setFormDesc(p.description);
    setFormPrice(String(p.price));
    setFormCost(String(p.cost_price ?? 0));
    setFormThresh(String(p.low_stock_threshold));
    setShowAddProduct(true);
  }

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase()) ||
      (p.category_name ?? "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
            Products & Smart Inventory
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Smart Inventory Agent tracks velocity, low-stock thresholds, and restock forecasts
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-xl luxury-surface p-5">
          <h3 className="text-sm font-semibold text-[#0B1220] dark:text-white mb-3">Fast-Moving SKUs</h3>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {fastMoving.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200 truncate pr-2">{p.name}</span>
                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">{p.units_sold} sold</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl luxury-surface p-5">
          <h3 className="text-sm font-semibold text-[#0B1220] dark:text-white mb-3">Slow-Moving SKUs</h3>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {slowMoving.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200 truncate pr-2">{p.name}</span>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">{p.units_sold} sold</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl luxury-surface p-5">
          <h3 className="text-sm font-semibold text-[#0B1220] dark:text-white mb-3">AI Restock Recommendations</h3>
          {recommendations.length === 0 ? (
            <p className="text-xs text-slate-500">No immediate restocks recommended.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {recommendations.map((r) => (
                <div key={r.product_id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-slate-700 dark:text-slate-200">{r.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const target = products.find((p) => p.id === r.product_id);
                      if (target) {
                        setAdjustingProduct(target);
                        setDeltaQty(String(r.recommended_add_qty));
                        setAdjustReason("Smart Inventory Agent recommended restock");
                      }
                    }}
                    className="font-mono font-semibold text-[#9E7A34] dark:text-[#D8B878] hover:underline shrink-0 cursor-pointer"
                  >
                    +{r.recommended_add_qty} units
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl luxury-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search SKU, name, or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#050912] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
            />
          </div>
          <form onSubmit={handleAddCategory} className="flex items-center gap-2">
            <input
              type="text"
              placeholder="New category..."
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#050912] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
            >
              Add Category
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 font-medium">Product</th>
                <th className="py-2.5 font-medium">Category</th>
                <th className="py-2.5 font-medium text-right">Cost</th>
                <th className="py-2.5 font-medium text-right">Sell Price</th>
                <th className="py-2.5 font-medium text-right">Stock</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {filtered.map((p) => {
                const isLow = p.stock_qty <= p.low_stock_threshold;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg overflow-hidden shrink-0">
                          <ProductVisual imageUrl={p.image_url} name={p.name} category={p.category_name} className="h-10 w-10" />
                        </div>
                        <div>
                          <p className="font-medium text-[#0B1220] dark:text-white">{p.name}</p>
                          <p className="text-xs font-mono text-slate-500">{p.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 text-xs text-slate-600 dark:text-slate-300">{p.category_name || "Uncategorized"}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-xs text-slate-500">{formatINR(p.cost_price ?? 0)}</td>
                    <td className="py-3 text-right font-mono tabular-nums font-semibold text-[#0B1220] dark:text-[#D8B878]">
                      {formatINR(p.price)}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums">
                      <span className={isLow ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-slate-900 dark:text-slate-200"}>
                        {p.stock_qty}
                      </span>
                      {isLow && (
                        <span className="block text-[11px] font-sans text-amber-600 dark:text-amber-400">
                          Low (min {p.low_stock_threshold})
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustingProduct(p);
                            setDeltaQty("10");
                            setAdjustReason("Manual restock");
                          }}
                          className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/[0.1] text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          Adjust Stock
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          aria-label={`Edit ${p.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-[#9E7A34] dark:hover:text-[#D8B878] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveProduct(p)}
                          aria-label={`Archive ${p.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl luxury-surface p-6">
        <h3 className="text-base font-semibold text-[#0B1220] dark:text-white mb-3">Inventory Audit History</h3>
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {transactions.slice(0, 8).map((t) => (
            <div key={t.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-medium text-slate-800 dark:text-slate-200">
                  {t.product_name} ({t.sku}) · {t.reason}
                </p>
                <p className="text-slate-500">
                  {t.created_by} · {formatShortDate(t.created_at)}
                </p>
              </div>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  t.change_qty >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {t.change_qty >= 0 ? `+${t.change_qty}` : t.change_qty} ({t.previous_qty} → {t.new_qty})
              </span>
            </div>
          ))}
        </div>
      </div>

      {showAddProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl luxury-surface p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0B1220] dark:text-white">
                {editingProduct ? "Edit Product" : "Add New Product"}
              </h3>
              <button type="button" onClick={() => setShowAddProduct(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingProduct)}
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Category</label>
                  <select
                    value={formCatId}
                    onChange={(e) => setFormCatId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Cost Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={formCost}
                    onChange={(e) => setFormCost(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {!editingProduct && (
                  <div>
                    <label className="block text-xs font-medium mb-1">Initial Stock</label>
                    <input
                      type="number"
                      min="0"
                      value={formStock}
                      onChange={(e) => setFormStock(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium mb-1">Low Stock Threshold</label>
                  <input
                    type="number"
                    min="1"
                    value={formThresh}
                    onChange={(e) => setFormThresh(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddProduct(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer">
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {adjustingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl luxury-surface p-6">
            <h3 className="text-lg font-bold text-[#0B1220] dark:text-white mb-1">Adjust Stock</h3>
            <p className="text-xs text-slate-500 mb-4">
              {adjustingProduct.name} (Current: {adjustingProduct.stock_qty} units)
            </p>
            <form onSubmit={handleAdjustStock} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Quantity Change (+ to add, - to deduct)</label>
                <input
                  type="number"
                  required
                  value={deltaQty}
                  onChange={(e) => setDeltaQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Audit Reason</label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustingProduct(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer">
                  Apply Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   2. ORDERS & SMART BILLING (INVOICES) WORKSPACE
============================================================================ */

export function OrdersBillingWorkspace({
  token,
  defaultView = "orders",
}: {
  token: string;
  defaultView?: "orders" | "invoices";
}) {
  const [subTab, setSubTab] = useState<"orders" | "invoices">(defaultView);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [refundingOrder, setRefundingOrder] = useState<OrderRecord | null>(null);
  const [refundMethod, setRefundMethod] = useState("Original Payment Method");
  const [refundNote, setRefundNote] = useState("");
  const [processingRefund, setProcessingRefund] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(defaultView);
  }, [defaultView]);

  async function loadAll() {
    try {
      const [ordRes, invRes, setRes] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>("/api/admin/orders", { token }),
        apiFetch<{ invoices: InvoiceRecord[] }>("/api/admin/invoices", { token }),
        apiFetch<{ business: BusinessProfile }>("/api/admin/settings", { token }),
      ]);
      setOrders(ordRes.orders);
      setInvoices(invRes.invoices);
      setBusiness(setRes.business);
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function confirmOrder(orderId: number) {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ orderNumber: string; invoice: { invoice_number: string } }>(
        `/api/admin/orders/${orderId}/confirm`,
        { method: "POST", token }
      );
      setFeedback(`Confirmed ${res.orderNumber} · Stock updated · Generated GST Invoice ${res.invoice.invoice_number}.`);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function updateOrderStatus(orderId: number, status: string) {
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/status`, { method: "PUT", token, body: { status } });
      setFeedback(`Order status updated to ${status.toUpperCase()}.`);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleProcessRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundingOrder) return;
    setError(null);
    setFeedback(null);
    setProcessingRefund(true);
    try {
      const res = await apiFetch<{ success: boolean; order: OrderRecord; refundAmount: number }>(
        `/api/admin/orders/${refundingOrder.id}/refund`,
        {
          method: "POST",
          token,
          body: { method: refundMethod, note: refundNote.trim() },
        }
      );
      setFeedback(
        `Refund of ${formatINR(res.refundAmount)} processed for cancelled order ${res.order.order_number} via ${refundMethod}.`
      );
      setRefundingOrder(null);
      setRefundNote("");
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setProcessingRefund(false);
    }
  }

  async function markInvoicePaid(invoiceId: number) {
    setError(null);
    try {
      await apiFetch(`/api/admin/invoices/${invoiceId}/pay`, { method: "POST", token, body: { method: "UPI / Bank Transfer" } });
      setFeedback("Payment recorded and invoice marked as Paid.");
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const pendingRefundCount = orders.filter((o) => o.status === "cancelled" && o.refund_status === "requested").length;
  const filteredOrders = statusFilter === "all" ? orders : orders.filter((o) => o.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
            Orders & Smart Billing
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Confirm customer orders to deduct inventory and generate duplicate-safe QR GST invoices
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
          <button
            type="button"
            onClick={() => setSubTab("orders")}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              subTab === "orders"
                ? "bg-white dark:bg-[#0B1220] text-[#0B1220] dark:text-[#D8B878] shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Customer Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("invoices")}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              subTab === "invoices"
                ? "bg-white dark:bg-[#0B1220] text-[#0B1220] dark:text-[#D8B878] shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            GST Invoices ({invoices.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {subTab === "orders" && (
        <div className="rounded-xl luxury-surface p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {["all", "pending", "confirmed", "shipped", "delivered", "cancelled"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? "luxury-btn-primary"
                      : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {st}
                  {st === "cancelled" && pendingRefundCount > 0 ? ` (${pendingRefundCount} refund due)` : ""}
                </button>
              ))}
            </div>
            {pendingRefundCount > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter("cancelled")}
                className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                {pendingRefundCount} cancelled {pendingRefundCount === 1 ? "order awaits" : "orders await"} admin refund review
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 font-medium">Order</th>
                  <th className="py-2.5 font-medium">Customer</th>
                  <th className="py-2.5 font-medium">Line Items</th>
                  <th className="py-2.5 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Total (incl. GST)</th>
                  <th className="py-2.5 font-medium text-right">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-3.5 font-mono text-xs font-semibold text-[#0B1220] dark:text-white">
                      {o.order_number}
                      <span className="block font-sans font-normal text-[11px] text-slate-400">{formatShortDate(o.created_at)}</span>
                    </td>
                    <td className="py-3.5">
                      <p className="text-sm font-medium text-[#0B1220] dark:text-slate-100">{o.customer_name}</p>
                      <p className="text-xs text-slate-500">{o.customer_email}</p>
                    </td>
                    <td className="py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {o.items.map((it) => `${it.quantity}× ${it.product_name}`).join(", ")}
                    </td>
                    <td className="py-3.5 text-xs font-semibold">
                      <span
                        className={
                          o.status === "pending"
                            ? "text-amber-600 dark:text-amber-400"
                            : o.status === "delivered"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : o.status === "cancelled"
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-[#9E7A34] dark:text-[#D8B878]"
                        }
                      >
                        {o.status.toUpperCase()}
                      </span>
                      {o.invoice_number && (
                        <span className="block font-mono font-normal text-[11px] text-slate-400 mt-0.5">
                          {o.invoice_number} · {o.invoice_status}
                        </span>
                      )}
                      {o.status === "cancelled" && o.refund_status === "requested" && (
                        <span className="block font-normal text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                          Refund Requested · {formatINR(o.refund_amount ?? o.total_amount)}
                        </span>
                      )}
                      {o.status === "cancelled" && o.refund_status === "refunded" && (
                        <span className="block font-normal text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                          Refunded · {formatINR(o.refund_amount ?? o.total_amount)}
                        </span>
                      )}
                      {o.status === "cancelled" && (!o.refund_status || o.refund_status === "none") && (
                        <span className="block font-normal text-[11px] text-slate-400 mt-0.5">
                          Cancelled · No refund due
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 text-right font-mono tabular-nums font-semibold text-[#0B1220] dark:text-white">
                      {formatINR(o.total_amount)}
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {o.status === "pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => confirmOrder(o.id)}
                              className="px-3 py-1.5 rounded-lg luxury-btn-primary text-xs cursor-pointer whitespace-nowrap"
                            >
                              Confirm & Generate Invoice
                            </button>
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(o.id, "cancelled")}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {o.status === "confirmed" && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(o.id, "shipped")}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                            >
                              Mark Shipped
                            </button>
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(o.id, "cancelled")}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {o.status === "shipped" && (
                          <button
                            type="button"
                            onClick={() => updateOrderStatus(o.id, "delivered")}
                            className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-xs font-medium cursor-pointer whitespace-nowrap"
                          >
                            Mark Delivered
                          </button>
                        )}
                        {o.status === "cancelled" && o.refund_status === "requested" && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundMethod("Original Payment Method");
                              setRefundNote("");
                              setRefundingOrder(o);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg luxury-btn-primary text-xs cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Process Refund
                          </button>
                        )}
                        {o.status === "cancelled" && o.refund_status === "refunded" && (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            Refunded
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "invoices" && (
        <div className="rounded-xl luxury-surface p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 font-medium">Invoice</th>
                  <th className="py-2.5 font-medium">Customer</th>
                  <th className="py-2.5 font-medium text-right">Subtotal</th>
                  <th className="py-2.5 font-medium text-right">GST</th>
                  <th className="py-2.5 font-medium text-right">Payable</th>
                  <th className="py-2.5 font-medium">Payment</th>
                  <th className="py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-3.5 font-mono text-xs font-semibold text-[#0B1220] dark:text-white">
                      {inv.invoice_number}
                      <span className="block font-sans font-normal text-[11px] text-slate-400">
                        Order {inv.order_number} · {formatShortDate(inv.issued_at)}
                      </span>
                    </td>
                    <td className="py-3.5 text-sm text-slate-700 dark:text-slate-200">{inv.customer_name}</td>
                    <td className="py-3.5 text-right font-mono tabular-nums text-xs">{formatINR(inv.subtotal)}</td>
                    <td className="py-3.5 text-right font-mono tabular-nums text-xs text-slate-500">
                      {formatINR(inv.gst_amount)} ({inv.gst_rate}%)
                    </td>
                    <td className="py-3.5 text-right font-mono tabular-nums font-semibold text-[#0B1220] dark:text-[#D8B878]">
                      {formatINR(inv.total_amount)}
                    </td>
                    <td className="py-3.5 text-xs font-semibold">
                      <span className={inv.status === "paid" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
                        {inv.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoicePdf(inv, business)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </button>
                        {inv.status !== "paid" &&
                          !orders.some((o) => o.id === inv.order_id && o.status === "cancelled") && (
                            <button
                              type="button"
                              onClick={() => markInvoicePaid(inv.id)}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-xl rounded-xl luxury-surface p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-white/[0.08] pb-4">
              <div>
                <p className="text-xs font-mono text-[#9E7A34] dark:text-[#D8B878]">{selectedInvoice.invoice_number}</p>
                <h3 className="text-xl font-bold text-[#0B1220] dark:text-white mt-0.5">{business?.name ?? "Kora Studio Goods"}</h3>
                <p className="text-xs text-slate-500">GSTIN: {business?.gstin} · Order {selectedInvoice.order_number}</p>
              </div>
              <button type="button" onClick={() => setSelectedInvoice(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="text-sm">
                <p className="text-xs font-semibold text-slate-500">BILLED TO</p>
                <p className="font-semibold text-[#0B1220] dark:text-white mt-0.5">{selectedInvoice.customer_name}</p>
                <p className="text-xs text-slate-500">{selectedInvoice.customer_email}</p>
                <p className="text-xs text-slate-500 mt-1">
                  Status:{" "}
                  <span className={selectedInvoice.status === "paid" ? "text-emerald-500 font-semibold" : "text-amber-500 font-semibold"}>
                    {selectedInvoice.status.toUpperCase()}
                  </span>
                </p>
              </div>
              {selectedInvoice.qr_data_url && (
                <div className="text-center">
                  <img
                    src={selectedInvoice.qr_data_url}
                    alt={`QR code for ${selectedInvoice.invoice_number}`}
                    className="h-24 w-24 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <p className="text-[10px] font-mono text-slate-400 mt-1">Scan Reference</p>
                </div>
              )}
            </div>

            <div className="border-t border-b border-slate-200 dark:border-white/[0.08] py-3 space-y-2 text-xs">
              {(selectedInvoice.items ?? []).map((it) => (
                <div key={it.id} className="flex items-center justify-between">
                  <span>
                    {it.quantity}× {it.product_name}
                  </span>
                  <span className="font-mono tabular-nums">{formatINR(it.total_price)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(selectedInvoice.subtotal)}</span>
              </div>
              {selectedInvoice.discount_amount > 0 && (
                <div className="flex justify-between text-xs text-emerald-500">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">-{formatINR(selectedInvoice.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-slate-500">
                <span>GST ({selectedInvoice.gst_rate}%)</span>
                <span className="font-mono tabular-nums">{formatINR(selectedInvoice.gst_amount)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#0B1220] dark:text-white pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums">{formatINR(selectedInvoice.total_amount)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => downloadInvoicePdf(selectedInvoice, business)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer"
              >
                <Download className="h-4 w-4" /> Download PDF Invoice
              </button>
            </div>
          </div>
        </div>
      )}

      {refundingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleProcessRefund} className="w-full max-w-md rounded-xl luxury-surface p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
              <div>
                <p className="text-xs font-mono text-[#9E7A34] dark:text-[#D8B878]">{refundingOrder.order_number}</p>
                <h3 className="text-lg font-bold text-[#0B1220] dark:text-white">Admin Refund Authorization</h3>
              </div>
              <button
                type="button"
                onClick={() => setRefundingOrder(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Customer</span>
                <span className="font-medium text-[#0B1220] dark:text-white">{refundingOrder.customer_name}</span>
              </div>
              {refundingOrder.invoice_number && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Paid Invoice</span>
                  <span className="font-mono text-[#0B1220] dark:text-white">{refundingOrder.invoice_number}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                <span className="text-slate-500 font-medium">Refund Amount</span>
                <span className="font-mono font-bold text-sm text-[#9E7A34] dark:text-[#D8B878]">
                  {formatINR(refundingOrder.refund_amount || refundingOrder.total_amount)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Refund Settlement Method</label>
              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
              >
                <option value="Original Payment Method">Original Payment Method</option>
                <option value="UPI Instant Refund">UPI Instant Refund</option>
                <option value="Bank Transfer (NEFT/IMPS)">Bank Transfer (NEFT/IMPS)</option>
                <option value="Card Reversal">Card Reversal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Admin Refund Note (Optional)</label>
              <input
                type="text"
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                placeholder="e.g. Approved full reversal for cancelled order"
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRefundingOrder(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processingRefund}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg luxury-btn-primary disabled:opacity-50 text-xs cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {processingRefund ? "Processing..." : "Issue Admin Refund"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   3. CUSTOMERS & SALES ANALYTICS WORKSPACE
============================================================================ */

export function CustomersWorkspace({ token }: { token: string }) {
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [draftTarget, setDraftTarget] = useState<CustomerProfile | null>(null);
  const [purpose, setPurpose] = useState("Order Follow-up & Appreciation");
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadCustomers() {
    const res = await apiFetch<{ customers: CustomerProfile[] }>("/api/admin/customers", { token });
    setCustomers(res.customers);
  }

  useEffect(() => {
    loadCustomers();
  }, [token]);

  async function handleQueueMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!draftTarget) return;
    await apiFetch(`/api/admin/customers/${draftTarget.id}/draft-followup`, {
      method: "POST",
      token,
      body: { purpose, draftMessage: message },
    });
    setFeedback(`Draft queued in Approvals for ${draftTarget.name}. Approve it in the AI Assistant Hub before sending.`);
    setDraftTarget(null);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
          Customer Accounts
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Customer Communication Agent manages follow-ups with administrator approval before dispatch
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-[#C6A15B]/40 bg-[#C6A15B]/10 px-4 py-3 text-sm text-[#9E7A34] dark:text-[#E8CC8F]">
          {feedback}
        </div>
      )}

      <div className="rounded-xl luxury-surface p-6 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
              <th className="py-2.5 font-medium">Customer</th>
              <th className="py-2.5 font-medium">Contact</th>
              <th className="py-2.5 font-medium text-right">Orders</th>
              <th className="py-2.5 font-medium text-right">Total Spent</th>
              <th className="py-2.5 font-medium text-right">Outreach</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                <td className="py-3.5">
                  <p className="font-medium text-[#0B1220] dark:text-white">{c.name}</p>
                  <p className="text-xs text-slate-500">{c.address || "Address on file"}</p>
                </td>
                <td className="py-3.5 text-xs text-slate-600 dark:text-slate-300">
                  <p>{c.email}</p>
                  <p className="text-slate-400">{c.phone}</p>
                </td>
                <td className="py-3.5 text-right font-mono tabular-nums">{c.orders_count}</td>
                <td className="py-3.5 text-right font-mono tabular-nums font-semibold text-[#0B1220] dark:text-[#D8B878]">
                  {formatINR(c.total_spent)}
                </td>
                <td className="py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTarget(c);
                      setMessage(
                        `Hi ${c.name}, thank you for choosing Kora Studio Goods! Let us know if you need any assistance with your orders or GST invoices.`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5" /> Draft AI Message
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {draftTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl luxury-surface p-6">
            <h3 className="text-lg font-bold text-[#0B1220] dark:text-white mb-1">Draft Customer Communication</h3>
            <p className="text-xs text-slate-500 mb-4">Recipient: {draftTarget.name} ({draftTarget.email})</p>
            <form onSubmit={handleQueueMessage} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Purpose</label>
                <input
                  type="text"
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Message Content</label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDraftTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer">
                  <Send className="h-3.5 w-3.5" /> Queue for Approval
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AnalyticsWorkspace({ token, darkMode }: { token: string; darkMode: boolean }) {
  const [analytics, setAnalytics] = useState<any>(null);
  const [businessName, setBusinessName] = useState("Kora Studio Goods");

  useEffect(() => {
    Promise.all([
      apiFetch<{ analytics: any }>("/api/admin/analytics", { token }),
      apiFetch<{ business: BusinessProfile }>("/api/admin/settings", { token }),
    ]).then(([aRes, sRes]) => {
      setAnalytics(aRes.analytics);
      setBusinessName(sRes.business.name);
    });
  }, [token]);

  async function handleDownloadCsv() {
    const res = await fetch("/api/admin/reports/csv", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pantacel-sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!analytics) {
    return <div className="text-sm text-slate-500">Loading Sales Analytics Agent report...</div>;
  }

  const productChart = {
    labels: analytics.bestSellingProducts.map((p: any) => p.name.slice(0, 22)),
    datasets: [
      {
        label: "Product Revenue (₹)",
        data: analytics.bestSellingProducts.map((p: any) => p.revenue),
        backgroundColor: darkMode ? "#C6A15B" : "#0B1220",
        hoverBackgroundColor: darkMode ? "#D8B878" : "#B58E43",
        borderRadius: 6,
      },
    ],
  };

  const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: darkMode ? "#94A3B8" : "#64748B", font: { size: 11 } } },
      y: {
        grid: { color: darkMode ? "rgba(255,255,255,0.06)" : "rgba(11,18,32,0.06)" },
        ticks: { color: darkMode ? "#94A3B8" : "#64748B", font: { size: 11 } },
      },
    },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
            Sales Analytics & Reports
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Powered by Sales Analytics Agent · Profit calculation, SKU performance, and CSV/PDF exports
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B1220] text-xs font-medium cursor-pointer"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadBusinessReportPdf(analytics, businessName)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer"
          >
            <FileText className="h-4 w-4" /> Export PDF Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Revenue", value: formatINR(analytics.totalRevenue) },
          { label: "Monthly Revenue", value: formatINR(analytics.monthlyRevenue) },
          { label: "Estimated Gross Profit", value: formatINR(analytics.grossProfit) },
          { label: "Gross Margin", value: `${analytics.profitMarginPct}%` },
        ].map((k) => (
          <div key={k.label} className="rounded-xl luxury-surface p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1220] dark:text-[#D8B878] mt-2">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl luxury-surface p-6">
          <h3 className="text-base font-semibold text-[#0B1220] dark:text-white mb-4">Revenue by Product</h3>
          <div className="h-64">
            <Bar data={productChart} options={chartOptions} />
          </div>
        </div>
        <div className="lg:col-span-5 rounded-xl luxury-surface p-6">
          <h3 className="text-base font-semibold text-[#0B1220] dark:text-white mb-4">AI Analytical Findings</h3>
          <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
            {analytics.insights.map((ins: string, idx: number) => (
              <li key={idx} className="pb-3 border-b border-slate-100 dark:border-white/[0.06] last:border-0">
                {ins}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   4. NOTIFICATIONS, ACTIVITY LOGS & BUSINESS SETTINGS
============================================================================ */

export function NotificationsLogsWorkspace({ token }: { token: string }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);

  async function load() {
    const res = await apiFetch<{ notifications: NotificationItem[]; activityLogs: ActivityLogItem[] }>(
      "/api/admin/notifications",
      { token }
    );
    setNotifications(res.notifications);
    setLogs(res.activityLogs);
  }

  useEffect(() => {
    load();
  }, [token]);

  async function markAllRead() {
    await apiFetch("/api/admin/notifications/read", { method: "POST", token });
    await load();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="rounded-xl luxury-surface p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#0B1220] dark:text-white">Notification Center</h2>
          <button type="button" onClick={markAllRead} className="text-xs font-medium text-[#9E7A34] dark:text-[#D8B878] cursor-pointer">
            Mark All Read
          </button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {notifications.map((n) => (
            <div key={n.id} className="py-3 flex items-start gap-3">
              {n.type === "warning" ? (
                <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#C6A15B] mt-0.5 shrink-0" />
              )}
              <div>
                <p className={`text-sm font-medium ${n.is_read ? "text-slate-500" : "text-[#0B1220] dark:text-white"}`}>
                  {n.title}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
                <p className="text-[11px] text-slate-400 mt-1">{formatShortDate(n.created_at)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl luxury-surface p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#0B1220] dark:text-white">System Activity & Audit Logs</h2>
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {logs.map((log) => (
            <div key={log.id} className="py-2.5 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="font-mono text-[#9E7A34] dark:text-[#D8B878]">{log.action}</span>
                <span>{formatShortDate(log.created_at)}</span>
              </div>
              <p className="text-slate-700 dark:text-slate-200 mt-1">{log.details}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Actor: {log.actor_role}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsWorkspace({ token, onUpdated }: { token: string; onUpdated: () => void }) {
  const [form, setForm] = useState<BusinessProfile | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<{ business: BusinessProfile }>("/api/admin/settings", { token }).then((res) => setForm(res.business));
  }, [token]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    await apiFetch("/api/admin/settings", { method: "PUT", token, body: form });
    setSaved(true);
    onUpdated();
    setTimeout(() => setSaved(false), 3000);
  }

  if (!form) return <div className="text-sm text-slate-500">Loading settings...</div>;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
          Business Profile & Tax Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Configure GST rate, invoice identity, and inventory thresholds
        </p>
      </div>

      {saved && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          Business settings saved.
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-xl luxury-surface p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Business Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">GSTIN</label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Default GST Rate (%)</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="28"
              value={form.gst_rate}
              onChange={(e) => setForm({ ...form, gst_rate: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Default Low Stock Threshold</label>
            <input
              type="number"
              min="1"
              value={form.low_stock_threshold}
              onChange={(e) => setForm({ ...form, low_stock_threshold: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Contact Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Contact Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Registered Business Address</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
          />
        </div>
        <div className="pt-2">
          <button type="submit" className="px-5 py-2.5 rounded-lg luxury-btn-primary text-xs cursor-pointer">
            Save Business Settings
          </button>
        </div>
      </form>
    </div>
  );
}
