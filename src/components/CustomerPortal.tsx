import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Download,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  AuthUser,
  BusinessProfile,
  CustomerProfile,
  InvoiceRecord,
  NotificationItem,
  OrderRecord,
  ProductCategory,
  ProductItem,
} from "../types";
import { apiFetch, formatINR, formatShortDate } from "../utils/api";
import { downloadInvoicePdf } from "../utils/pdfExport";
import { AssistantView } from "./AssistantView";
import { FounderAboutSection } from "./FounderAboutSection";
import { ProductVisual } from "./ProductVisual";

interface CartLine {
  product: ProductItem;
  quantity: number;
}

interface CustomerPortalProps {
  token: string;
  user: AuthUser;
  activeTab: string;
  aiMode: "gemini" | "demo";
  cart: CartLine[];
  onUpdateCart: (next: CartLine[]) => void;
  onNavigate: (tab: string) => void;
}

export function CustomerPortal({
  token,
  user,
  activeTab,
  aiMode,
  cart,
  onUpdateCart,
  onNavigate,
}: CustomerPortalProps) {
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);

  const [search, setSearch] = useState("");
  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [promoCode, setPromoCode] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [payingInvoice, setPayingInvoice] = useState<InvoiceRecord | null>(null);
  const [payMethod, setPayMethod] = useState("UPI");
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<OrderRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancellingLoading, setCancellingLoading] = useState(false);

  const [editName, setEditName] = useState(user.name);
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");

  async function loadAll() {
    try {
      const [storeRes, ordRes, invRes, notifRes, meRes] = await Promise.all([
        apiFetch<{ business: BusinessProfile; categories: ProductCategory[]; products: ProductItem[] }>("/api/store/products"),
        apiFetch<{ orders: OrderRecord[] }>("/api/customer/orders", { token }),
        apiFetch<{ invoices: InvoiceRecord[] }>("/api/customer/invoices", { token }),
        apiFetch<{ notifications: NotificationItem[] }>("/api/customer/notifications", { token }),
        apiFetch<{ business: BusinessProfile; customer: CustomerProfile }>("/api/auth/me", { token }),
      ]);
      setBusiness(meRes.business);
      setCategories(storeRes.categories);
      setProducts(storeRes.products);
      setOrders(ordRes.orders);
      setInvoices(invRes.invoices);
      setNotifications(notifRes.notifications);
      if (meRes.customer) {
        setProfile(meRes.customer);
        setEditName(meRes.customer.name);
        setEditPhone(meRes.customer.phone);
        setEditAddress(meRes.customer.address);
      }
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  function addToCart(product: ProductItem, qty = 1) {
    setFeedback(null);
    const existing = cart.find((c) => c.product.id === product.id);
    if (existing) {
      onUpdateCart(
        cart.map((c) =>
          c.product.id === product.id ? { ...c, quantity: Math.min(product.stock_qty, c.quantity + qty) } : c
        )
      );
    } else {
      onUpdateCart([...cart, { product, quantity: Math.min(product.stock_qty, qty) }]);
    }
    setFeedback(`Added "${product.name}" to your cart.`);
  }

  function addDemo2500Bundle() {
    const lamp = products.find((p) => p.sku === "SKU-LAMP-01");
    const dock = products.find((p) => p.sku === "SKU-DOCK-02");
    if (!lamp || !dock) return;
    onUpdateCart([
      { product: lamp, quantity: 1 },
      { product: dock, quantity: 1 },
    ]);
    onNavigate("cart");
  }

  function changeQty(productId: number, delta: number) {
    onUpdateCart(
      cart
        .map((c) => (c.product.id === productId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setError(null);
    setPlacingOrder(true);
    try {
      const res = await apiFetch<{ order: OrderRecord }>("/api/customer/orders", {
        method: "POST",
        token,
        body: {
          items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
          discountCode: promoCode,
          notes: orderNotes,
        },
      });
      onUpdateCart([]);
      setPromoCode("");
      setOrderNotes("");
      setFeedback(
        `Order ${res.order.order_number} placed (${formatINR(res.order.total_amount)} incl. GST). An administrator will confirm it shortly.`
      );
      await loadAll();
      onNavigate("orders");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPlacingOrder(false);
    }
  }

  async function handlePayInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInvoice) return;
    setError(null);
    try {
      await apiFetch(`/api/customer/invoices/${payingInvoice.id}/pay`, {
        method: "POST",
        token,
        body: { method: payMethod },
      });
      setFeedback(`Payment confirmed for ${payingInvoice.invoice_number} via ${payMethod}.`);
      setPayingInvoice(null);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleCancelOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!cancellingOrder) return;
    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) {
      setError("Please provide a reason for cancelling your order.");
      return;
    }
    setError(null);
    setFeedback(null);
    setCancellingLoading(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        order: OrderRecord;
      }>(`/api/customer/orders/${cancellingOrder.id}/cancel`, {
        method: "POST",
        token,
        body: { reason: trimmedReason },
      });
      setFeedback(
        res.order.refund_status === "requested"
          ? `Order ${res.order.order_number} cancelled. A refund request of ${formatINR(
              res.order.refund_amount ?? res.order.total_amount
            )} has been submitted — only an administrator can process and approve refunds.`
          : `Order ${res.order.order_number} has been cancelled.`
      );
      setCancellingOrder(null);
      setCancelReason("");
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCancellingLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    await apiFetch("/api/customer/profile", {
      method: "PUT",
      token,
      body: { name: editName, phone: editPhone, address: editAddress },
    });
    setFeedback("Customer profile updated.");
    await loadAll();
  }

  const cartSubtotal = cart.reduce((s, c) => s + c.product.price * c.quantity, 0);
  const discountAmt = promoCode.trim().toUpperCase() === "KORA10" ? Math.round(cartSubtotal * 0.1 * 100) / 100 : 0;
  const gstRate = business?.gst_rate ?? 18;
  const gstAmt = Math.round((cartSubtotal - discountAmt) * (gstRate / 100) * 100) / 100;
  const cartTotal = Math.round((cartSubtotal - discountAmt + gstAmt) * 100) / 100;

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase());
    const matchesCat = selectedCat === "all" || String(p.category_id) === selectedCat;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Editorial Hero Split */}
          <div className="rounded-xl overflow-hidden bg-[#080F1D] text-white border border-[#C6A15B]/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 p-7 lg:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <p className="text-xs text-[#D8B878] font-medium">
                  {business?.name ?? "Kora Studio Goods"} · Client Boutique
                </p>
                <h1 className="font-luxury text-3xl lg:text-[34px] font-semibold leading-[1.12] [text-wrap:balance]">
                  Welcome back, {profile?.name ?? user.name}
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                  Explore our architectural studio hardware, track live order fulfillment, and download QR-verified GST invoices.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={addDemo2500Bundle}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C6A15B] hover:bg-[#D8B878] text-[#050912] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-4 w-4" /> Load ₹2,500 Demo Cart
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("store")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/[0.15] hover:bg-white/[0.06] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="h-4 w-4" /> Filter & Search Store
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[220px] lg:min-h-[280px] bg-[#050912]">
              <img
                src="/src/assets/images/hero_client_boutique_1796855236032.jpg"
                alt="Kora Studio Goods architectural hardware desk collection"
                referrerPolicy="no-referrer"
                className="h-full w-full lg:h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="hidden lg:block absolute inset-0 bg-gradient-to-r from-[#080F1D]/80 via-[#080F1D]/20 to-transparent"
              />
            </div>
          </div>

          {/* Customer Account Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl luxury-surface p-5">
              <p className="text-xs text-slate-500">My Orders</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-[#0B1220] dark:text-white">{orders.length}</p>
            </div>
            <div className="rounded-xl luxury-surface p-5">
              <p className="text-xs text-slate-500">GST Invoices Issued</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-[#0B1220] dark:text-white">{invoices.length}</p>
            </div>
            <div className="rounded-xl luxury-surface p-5">
              <p className="text-xs text-slate-500">Total Account Spend</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-[#0B1220] dark:text-[#D8B878]">
                {formatINR(profile?.total_spent ?? 0)}
              </p>
            </div>
          </div>

          {/* Complete Studio Product Visual Showcase */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-luxury text-2xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
                  Studio Hardware Showcase
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  All {products.length} curated items available for immediate dispatch
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("store")}
                className="text-xs font-semibold text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer whitespace-nowrap"
              >
                Open Catalog Filters →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="group rounded-xl luxury-surface overflow-hidden flex flex-col justify-between hover:border-[#B58E43] dark:hover:border-[#C6A15B]/50 transition-colors"
                >
                  <div>
                    <ProductVisual imageUrl={p.image_url} name={p.name} category={p.category_name} className="h-44 w-full" />
                    <div className="p-4 space-y-1.5">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {p.category_name || "Hardware"} · <span className="font-mono">{p.sku}</span>
                      </p>
                      <h3 className="text-sm font-semibold text-[#0B1220] dark:text-white leading-snug line-clamp-1">
                        {p.name}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {p.description}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 pt-0 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-base font-bold font-mono tabular-nums text-[#0B1220] dark:text-[#D8B878]">
                        {formatINR(p.price)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {p.stock_qty > 0 ? `${p.stock_qty} in stock` : "Out of stock"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={p.stock_qty <= 0}
                      onClick={() => addToCart(p, 1)}
                      className="px-3 py-1.5 rounded-lg luxury-btn-primary disabled:opacity-40 text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Add to Cart
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {notifications.length > 0 && (
            <div className="rounded-xl luxury-surface p-6">
              <h2 className="text-base font-semibold text-[#0B1220] dark:text-white mb-3">Account Updates</h2>
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-2.5 text-xs">
                    <p className="font-semibold text-[#0B1220] dark:text-white">{n.title}</p>
                    <p className="text-slate-500 mt-0.5">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <FounderAboutSection />
        </div>
      )}

      {activeTab === "store" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
                Curated Hardware Collection
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time inventory availability · Automatic {gstRate}% GST invoicing on order confirmation
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={addDemo2500Bundle}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" /> Add ₹2,500 Demo Bundle
              </button>
              <button
                type="button"
                onClick={() => onNavigate("cart")}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B1220] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="h-3.5 w-3.5" /> Cart ({cart.reduce((s, c) => s + c.quantity, 0)})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:w-80">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B1220] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] overflow-x-auto">
              <button
                type="button"
                onClick={() => setSelectedCat("all")}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                  selectedCat === "all"
                    ? "bg-white dark:bg-[#0B1220] text-[#0B1220] dark:text-[#D8B878] shadow-sm"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                All Products
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(String(cat.id))}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                    selectedCat === String(cat.id)
                      ? "bg-white dark:bg-[#0B1220] text-[#0B1220] dark:text-[#D8B878] shadow-sm"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredProducts.map((p) => (
              <div
                key={p.id}
                className="group rounded-xl luxury-surface overflow-hidden flex flex-col justify-between hover:border-[#B58E43] dark:hover:border-[#C6A15B]/50 transition-colors"
              >
                <div>
                  <ProductVisual imageUrl={p.image_url} name={p.name} category={p.category_name} className="h-44 w-full" />
                  <div className="p-5 space-y-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.category_name || "Hardware"} · <span className="font-mono">{p.sku}</span>
                    </p>
                    <h3 className="text-base font-semibold text-[#0B1220] dark:text-white leading-snug">{p.name}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">{p.description}</p>
                  </div>
                </div>

                <div className="p-5 pt-0 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold font-mono tabular-nums text-[#0B1220] dark:text-[#D8B878]">
                      {formatINR(p.price)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.stock_qty > 0 ? `${p.stock_qty} available` : "Out of stock"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={p.stock_qty <= 0}
                    onClick={() => addToCart(p, 1)}
                    className="px-3.5 py-2 rounded-lg luxury-btn-primary disabled:opacity-40 text-xs cursor-pointer whitespace-nowrap"
                  >
                    Add to Cart
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "cart" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-xl luxury-surface p-6 space-y-4">
            <h1 className="font-luxury text-2xl font-semibold text-[#0B1220] dark:text-white">Shopping Cart</h1>
            {cart.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <ShoppingCart className="h-8 w-8 text-slate-400 mx-auto" />
                <p className="text-sm text-slate-500">Your cart is empty.</p>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={addDemo2500Bundle}
                    className="px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer"
                  >
                    Load ₹2,500 Demo Bundle
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("store")}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                  >
                    Browse Products
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {cart.map((line) => (
                  <div key={line.product.id} className="py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="h-14 w-14 rounded-lg overflow-hidden shrink-0">
                        <ProductVisual
                          imageUrl={line.product.image_url}
                          name={line.product.name}
                          category={line.product.category_name}
                          className="h-14 w-14"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#0B1220] dark:text-white truncate">{line.product.name}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {formatINR(line.product.price)} each · {line.product.stock_qty} in stock
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="inline-flex items-center border border-slate-200 dark:border-white/[0.1] rounded-lg">
                        <button
                          type="button"
                          onClick={() => changeQty(line.product.id, -1)}
                          className="p-2 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-3 text-xs font-mono font-semibold">{line.quantity}</span>
                        <button
                          type="button"
                          disabled={line.quantity >= line.product.stock_qty}
                          onClick={() => changeQty(line.product.id, 1)}
                          className="p-2 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="w-24 text-right font-mono tabular-nums font-semibold text-sm text-[#0B1220] dark:text-[#D8B878]">
                        {formatINR(line.product.price * line.quantity)}
                      </span>

                      <button
                        type="button"
                        onClick={() => onUpdateCart(cart.filter((c) => c.product.id !== line.product.id))}
                        className="text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleCheckout} className="lg:col-span-4 rounded-xl luxury-surface p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0B1220] dark:text-white">Order Summary</h2>
            <div>
              <label className="block text-xs font-medium mb-1">Promo Code (optional: try KORA10)</label>
              <input
                type="text"
                placeholder="KORA10"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#050912] px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Delivery Notes</label>
              <input
                type="text"
                placeholder="Office reception, call on arrival..."
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#050912] px-3 py-2 text-sm"
              />
            </div>

            <div className="border-t border-slate-200 dark:border-white/[0.08] pt-3 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(cartSubtotal)}</span>
              </div>
              {discountAmt > 0 && (
                <div className="flex justify-between text-emerald-500">
                  <span>Promo Discount (10%)</span>
                  <span className="font-mono tabular-nums">-{formatINR(discountAmt)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>GST ({gstRate}%)</span>
                <span className="font-mono tabular-nums">{formatINR(gstAmt)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#0B1220] dark:text-white pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums text-[#9E7A34] dark:text-[#D8B878]">{formatINR(cartTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={cart.length === 0 || placingOrder}
              className="w-full py-2.5 px-4 rounded-lg luxury-btn-primary disabled:opacity-50 text-sm cursor-pointer"
            >
              {placingOrder ? "Submitting Order..." : "Place Order"}
            </button>
          </form>
        </div>
      )}

      {activeTab === "orders" && (
        <div className="space-y-4">
          <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
            My Orders & Tracking
          </h1>
          {orders.length === 0 ? (
            <div className="rounded-xl luxury-surface p-8 text-center text-sm text-slate-500">
              No orders placed yet. Visit the Product Storefront to place your first order.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((o) => {
                const steps = ["pending", "confirmed", "shipped", "delivered"];
                const activeIdx = steps.indexOf(o.status);
                const canCancel = o.status === "pending" || o.status === "confirmed";
                return (
                  <div key={o.id} className="rounded-xl luxury-surface p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-white/[0.06] pb-3">
                      <div>
                        <p className="font-mono text-sm font-bold text-[#0B1220] dark:text-white">{o.order_number}</p>
                        <p className="text-xs text-slate-500">Placed {formatShortDate(o.created_at)}</p>
                      </div>
                      <div className="flex items-center gap-4 ml-auto">
                        <div className="text-right">
                          <p className="font-mono tabular-nums text-base font-bold text-[#0B1220] dark:text-[#D8B878]">
                            {formatINR(o.total_amount)}
                          </p>
                          <p className="text-xs font-medium text-[#9E7A34] dark:text-[#D8B878]">
                            {o.status === "cancelled"
                              ? "Cancelled"
                              : o.invoice_number
                              ? `Invoice ${o.invoice_number} (${o.invoice_status})`
                              : "Awaiting Admin Confirmation"}
                          </p>
                        </div>
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelReason("");
                              setCancellingOrder(o);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium cursor-pointer whitespace-nowrap"
                          >
                            Cancel Order
                          </button>
                        )}
                      </div>
                    </div>

                    {o.status === "cancelled" ? (
                      <div className="rounded-lg border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="space-y-1">
                          <p className="font-semibold text-rose-700 dark:text-rose-300">
                            Order Cancelled{o.cancelled_at ? ` · ${formatShortDate(o.cancelled_at)}` : ""}
                          </p>
                          {(o.cancellation_reason || (o.refund_status !== "refunded" && o.refund_note)) && (
                            <p className="text-slate-700 dark:text-slate-200">
                              <span className="font-medium text-slate-500 dark:text-slate-400">Cancellation Reason:</span>{" "}
                              {o.cancellation_reason || o.refund_note}
                            </p>
                          )}
                          {o.refund_status === "requested" && (
                            <p className="text-amber-700 dark:text-amber-300">
                              Refund Pending Admin Approval ({formatINR(o.refund_amount ?? o.total_amount)}) — Only an administrator can issue refunds.
                            </p>
                          )}
                          {o.refund_status === "refunded" && (
                            <p className="text-emerald-700 dark:text-emerald-300">
                              Refunded {formatINR(o.refund_amount ?? o.total_amount)} by Administrator
                              {o.refunded_at ? ` on ${formatShortDate(o.refunded_at)}` : ""}
                              {o.refund_note ? ` · ${o.refund_note}` : ""}
                            </p>
                          )}
                          {(!o.refund_status || o.refund_status === "none") && (
                            <p className="text-slate-600 dark:text-slate-400">
                              Cancelled prior to payment · No charge issued
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        {steps.map((st, idx) => (
                          <div key={st} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full ${
                                idx <= activeIdx ? "bg-[#C6A15B]" : "bg-slate-200 dark:bg-white/[0.08]"
                              }`}
                            />
                            <p className={`capitalize font-medium ${idx <= activeIdx ? "text-[#0B1220] dark:text-white" : "text-slate-400"}`}>
                              {st}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {o.items.map((it) => {
                        const matchedProduct = products.find(
                          (prod) => prod.id === it.product_id || prod.name === it.product_name
                        );
                        return (
                          <div key={it.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-11 w-11 rounded-lg overflow-hidden shrink-0 border border-slate-200/80 dark:border-white/[0.08]">
                                <ProductVisual
                                  imageUrl={matchedProduct?.image_url}
                                  name={it.product_name}
                                  category={matchedProduct?.category_name}
                                  className="h-11 w-11"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-[#0B1220] dark:text-white truncate">{it.product_name}</p>
                                <p className="text-slate-500 font-mono">
                                  Qty {it.quantity} · {formatINR(it.unit_price)} each
                                </p>
                              </div>
                            </div>
                            <span className="font-mono tabular-nums font-semibold text-[#0B1220] dark:text-[#D8B878] shrink-0">
                              {formatINR(it.total_price)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {cancellingOrder && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <form onSubmit={handleCancelOrder} className="w-full max-w-md rounded-xl luxury-surface p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-[#0B1220] dark:text-white">
                    Cancel Order {cancellingOrder.order_number}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCancellingOrder(null)}
                    className="text-slate-400 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {cancellingOrder.invoice_status === "paid"
                    ? `Your invoice (${cancellingOrder.invoice_number}) is marked paid (${formatINR(
                        cancellingOrder.total_amount
                      )}). Cancelling will queue a refund request — only an administrator can authorize and process refunds.`
                    : `Cancelling ${cancellingOrder.order_number} (${formatINR(
                        cancellingOrder.total_amount
                      )}) releases reserved items back to inventory.`}
                </p>
                <div className="space-y-2">
                  <label className="block text-xs font-medium">Reason for Cancelling</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Ordered wrong specification",
                      "Changed purchase plans",
                      "Delivery timeline too long",
                      "Duplicate order",
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCancelReason(preset)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                          cancelReason === preset
                            ? "border-[#C6A15B] bg-[#C6A15B]/15 text-[#9E7A34] dark:text-[#D8B878]"
                            : "border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Select a quick reason above or describe why you are cancelling..."
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCancellingOrder(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                  >
                    Keep Order
                  </button>
                  <button
                    type="submit"
                    disabled={cancellingLoading || !cancelReason.trim()}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {cancellingLoading ? "Cancelling..." : "Confirm Cancellation"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {activeTab === "invoices" && (
        <div className="space-y-4">
          <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
            My GST Invoices & Payments
          </h1>
          {invoices.length === 0 ? (
            <div className="rounded-xl luxury-surface p-8 text-center text-sm text-slate-500">
              Invoices appear automatically once an administrator confirms your order.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {invoices.map((inv) => (
                <div key={inv.id} className="rounded-xl luxury-surface p-6 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#0B1220] dark:text-white">{inv.invoice_number}</p>
                      <p className="text-xs text-slate-500">
                        Order {inv.order_number} · Issued {formatShortDate(inv.issued_at)}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        inv.status === "paid" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {inv.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Total incl. {inv.gst_rate}% GST</span>
                    <span className="font-mono tabular-nums text-lg font-bold text-[#0B1220] dark:text-[#D8B878]">
                      {formatINR(inv.total_amount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setPreviewInvoice(inv)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5" /> View & QR
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadInvoicePdf(inv, business)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> PDF
                    </button>
                    {inv.status !== "paid" &&
                      !orders.some((o) => o.id === inv.order_id && o.status === "cancelled") && (
                        <button
                          type="button"
                          onClick={() => setPayingInvoice(inv)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg luxury-btn-primary text-xs cursor-pointer ml-auto"
                        >
                          <CreditCard className="h-3.5 w-3.5" /> Pay Now
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {payingInvoice && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <form onSubmit={handlePayInvoice} className="w-full max-w-md rounded-xl luxury-surface p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-[#0B1220] dark:text-white">Complete Payment</h3>
                  <button type="button" onClick={() => setPayingInvoice(null)} className="text-slate-400 cursor-pointer">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Simulated hackathon checkout for {payingInvoice.invoice_number} ({formatINR(payingInvoice.total_amount)})
                </p>
                <div>
                  <label className="block text-xs font-medium mb-1">Payment Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
                  >
                    <option value="UPI">UPI Instant Pay</option>
                    <option value="Corporate Card">Credit / Debit Card</option>
                    <option value="NetBanking">NetBanking</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Confirm Payment {formatINR(payingInvoice.total_amount)}
                </button>
              </form>
            </div>
          )}

          {previewInvoice && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-lg rounded-xl luxury-surface p-6 space-y-4">
                <div className="flex items-start justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                  <div>
                    <p className="font-mono text-xs text-[#9E7A34] dark:text-[#D8B878]">{previewInvoice.invoice_number}</p>
                    <h3 className="text-lg font-bold text-[#0B1220] dark:text-white">{business?.name}</h3>
                  </div>
                  <button type="button" onClick={() => setPreviewInvoice(null)} className="text-slate-400 cursor-pointer">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-sm">{previewInvoice.customer_name}</p>
                    <p className="text-slate-500">Order: {previewInvoice.order_number}</p>
                    <p className="text-slate-500">Status: {previewInvoice.status.toUpperCase()}</p>
                  </div>
                  {previewInvoice.qr_data_url && (
                    <img
                      src={previewInvoice.qr_data_url}
                      alt="Invoice QR"
                      className="h-24 w-24 rounded-lg border border-slate-200 bg-white p-1"
                    />
                  )}
                </div>
                <div className="border-t border-slate-200 dark:border-white/[0.08] pt-3 flex justify-between font-bold text-sm">
                  <span>Total Payable (incl. {previewInvoice.gst_rate}% GST)</span>
                  <span className="font-mono tabular-nums">{formatINR(previewInvoice.total_amount)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(previewInvoice, business)}
                  className="w-full py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer"
                >
                  Download PDF Invoice
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "support" && <AssistantView token={token} role="customer" aiMode={aiMode} />}

      {activeTab === "profile" && (
        <div className="max-w-lg space-y-6">
          <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
            Personal Profile
          </h1>
          <form onSubmit={handleSaveProfile} className="rounded-xl luxury-surface p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email (Account ID)</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.06] bg-slate-100 dark:bg-white/[0.03] px-3 py-2 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Delivery Address</label>
              <input
                type="text"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-lg luxury-btn-primary text-xs cursor-pointer">
              Save Profile
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
