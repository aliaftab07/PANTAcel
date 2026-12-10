import { useEffect, useState } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Users,
} from "lucide-react";
import type { DashboardData } from "../types";
import { apiFetch, formatINR, formatShortDate } from "../utils/api";
import { FounderAboutSection } from "./FounderAboutSection";

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Filler, Tooltip, Legend);

interface AdminDashboardProps {
  token: string;
  darkMode: boolean;
  onNavigate: (tab: string) => void;
}

export function AdminDashboard({ token, darkMode, onNavigate }: AdminDashboardProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadDashboard() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<DashboardData>("/api/admin/dashboard", { token });
      setData(res);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [token]);

  async function handleConfirmOrder(orderId: number) {
    setConfirmingId(orderId);
    setBannerMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ orderNumber: string; invoice: { invoice_number: string } }>(
        `/api/admin/orders/${orderId}/confirm`,
        { method: "POST", token }
      );
      setBannerMsg(
        `Order ${res.orderNumber} confirmed — stock deducted automatically & GST invoice ${res.invoice.invoice_number} generated.`
      );
      await loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setConfirmingId(null);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl luxury-surface animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#0B1220] p-6 text-sm text-red-600 dark:text-red-400">
        {errorMsg || "Unable to load dashboard metrics."}
      </div>
    );
  }

  const { metrics, opsSummary } = data;
  const gridColor = darkMode ? "rgba(255, 255, 255, 0.06)" : "rgba(11, 18, 32, 0.06)";
  const tickColor = darkMode ? "#94A3B8" : "#64748B";

  const monthlyChartData = {
    labels: metrics.monthlySeries.map((m) => m.label),
    datasets: [
      {
        label: "Monthly Revenue (₹)",
        data: metrics.monthlySeries.map((m) => m.revenue),
        backgroundColor: darkMode ? "#C6A15B" : "#0B1220",
        hoverBackgroundColor: darkMode ? "#D8B878" : "#B58E43",
        borderRadius: 6,
        barThickness: 28,
      },
    ],
  };

  const weeklyChartData = {
    labels: metrics.weeklySeries.map((w) => w.label),
    datasets: [
      {
        label: "Daily Revenue (₹)",
        data: metrics.weeklySeries.map((w) => w.revenue),
        borderColor: darkMode ? "#D8B878" : "#9E7A34",
        backgroundColor: darkMode ? "rgba(198, 161, 91, 0.14)" : "rgba(181, 142, 67, 0.12)",
        fill: true,
        tension: 0.34,
        pointRadius: 4,
        pointBackgroundColor: darkMode ? "#D8B878" : "#0B1220",
      },
    ],
  };

  const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#060B16",
        titleColor: "#D8B878",
        bodyColor: "#F3F4F6",
        borderColor: "rgba(198, 161, 91, 0.35)",
        borderWidth: 1,
        padding: 10,
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: tickColor, font: { size: 11 } } },
      y: {
        grid: { color: gridColor },
        ticks: {
          color: tickColor,
          font: { size: 11 },
          callback: (val: any) => `₹${Number(val).toLocaleString("en-IN")}`,
        },
      },
    },
  };

  const kpiCards = [
    {
      label: "Total Revenue",
      value: formatINR(metrics.totalRevenue),
      sub: `Gross profit ${formatINR(metrics.grossProfit)}`,
      icon: IndianRupee,
      tone: "text-[#9E7A34] dark:text-[#D8B878]",
    },
    {
      label: "Today's Sales",
      value: formatINR(metrics.todaySales),
      sub: "Live daily ledger",
      icon: TrendingUp,
      tone: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Monthly Revenue",
      value: formatINR(metrics.monthlyRevenue),
      sub: "Current billing month",
      icon: ArrowUpRight,
      tone: "text-[#9E7A34] dark:text-[#D8B878]",
    },
    {
      label: "Total Orders",
      value: String(metrics.totalOrders),
      sub: `${opsSummary.pendingOrdersCount} pending confirmation`,
      icon: ShoppingCart,
      tone: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Total Customers",
      value: String(metrics.totalCustomers),
      sub: "Active business accounts",
      icon: Users,
      tone: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Total Products",
      value: String(metrics.totalProducts),
      sub: "Active catalog SKUs",
      icon: Package,
      tone: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Low Stock Products",
      value: String(metrics.lowStockProductsCount),
      sub: metrics.lowStockProductsCount > 0 ? "Requires restocking" : "All SKUs nominal",
      icon: AlertTriangle,
      tone: metrics.lowStockProductsCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Pending Payments",
      value: formatINR(metrics.pendingPaymentsAmount),
      sub: `${metrics.pendingPaymentsCount} unpaid invoice(s)`,
      icon: CreditCard,
      tone: metrics.pendingPaymentsCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-luxury text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white">
            Executive Operations Ledger
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time metrics calculated directly from SQLite ledger records
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B1220] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate("assistant")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg luxury-btn-primary text-xs cursor-pointer whitespace-nowrap"
          >
            <Bot className="h-3.5 w-3.5" />
            Ask PANTAcel Assistant
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {bannerMsg}
          </span>
          <button type="button" onClick={() => onNavigate("invoices")} className="text-xs font-semibold underline cursor-pointer shrink-0">
            View Invoices
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl luxury-surface p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
                <Icon className={`h-4 w-4 ${card.tone}`} />
              </div>
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1220] dark:text-white">{card.value}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl luxury-surface p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0B1220] dark:text-white">Monthly Sales Performance</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">6-month billed order revenue</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="text-xs font-medium text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer"
            >
              Full Analytics
            </button>
          </div>
          <div className="h-64">
            <Bar data={monthlyChartData} options={chartOptions} />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl luxury-surface p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0B1220] dark:text-white">Weekly Revenue Trend</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Rolling 7-day daily sales</p>
            </div>
          </div>
          <div className="h-64">
            <Line data={weeklyChartData} options={chartOptions} />
          </div>
        </div>
      </div>

      {/* Recent Orders + AI Business Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl luxury-surface p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0B1220] dark:text-white">Recent Orders</h2>
            <button
              type="button"
              onClick={() => onNavigate("orders")}
              className="text-xs font-medium text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer"
            >
              Manage All Orders
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 font-medium">Order</th>
                  <th className="py-2.5 font-medium">Customer</th>
                  <th className="py-2.5 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Amount</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {metrics.recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-3 font-mono text-xs font-medium text-[#0B1220] dark:text-slate-100">
                      {o.order_number}
                      <span className="block text-[11px] font-sans text-slate-400">{formatShortDate(o.created_at)}</span>
                    </td>
                    <td className="py-3 text-slate-700 dark:text-slate-300">{o.customer_name}</td>
                    <td className="py-3 text-xs font-medium">
                      <span
                        className={
                          o.status === "cancelled"
                            ? "text-rose-600 dark:text-rose-400"
                            : o.status === "pending"
                            ? "text-amber-600 dark:text-amber-400"
                            : o.status === "delivered"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-[#9E7A34] dark:text-[#D8B878]"
                        }
                      >
                        {o.status.charAt(0).toUpperCase() + o.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums font-medium text-[#0B1220] dark:text-slate-100">
                      {formatINR(o.total_amount)}
                    </td>
                    <td className="py-3 text-right">
                      {o.status === "pending" ? (
                        <button
                          type="button"
                          disabled={confirmingId === o.id}
                          onClick={() => handleConfirmOrder(o.id)}
                          className="px-2.5 py-1 rounded-md luxury-btn-primary text-xs cursor-pointer whitespace-nowrap"
                        >
                          {confirmingId === o.id ? "Processing..." : "Confirm & Bill"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate("invoices")}
                          className="text-xs text-slate-500 hover:text-[#9E7A34] dark:hover:text-[#D8B878] cursor-pointer"
                        >
                          Invoiced
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* AI Business Insights (Agent 5) */}
        <div className="lg:col-span-5 rounded-xl bg-[#080F1D] text-white border border-[#C6A15B]/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <Bot className="h-4 w-4 text-[#D8B878]" />
                <h2 className="text-base font-semibold">AI Business Insights</h2>
              </div>
              <span className="text-xs text-[#C6A15B]">Operations Agent</span>
            </div>

            <div className="mt-4 space-y-4">
              {opsSummary.issues.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-amber-400 mb-2">Attention Required</p>
                  <ul className="space-y-2 text-xs text-slate-300">
                    {opsSummary.issues.map((issue, i) => (
                      <li key={i} className="leading-relaxed">
                        • {issue}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-[#D8B878] mb-2">Recommended Actions</p>
                <ul className="space-y-2 text-xs text-slate-300">
                  {opsSummary.recommendations.map((rec, i) => (
                    <li key={i} className="leading-relaxed">
                      • {rec}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-5 border-t border-white/[0.08] flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {opsSummary.pendingApprovalsCount} pending approval(s)
            </span>
            <button
              type="button"
              onClick={() => onNavigate("assistant")}
              className="px-3.5 py-1.5 rounded-lg bg-[#C6A15B] hover:bg-[#D8B878] text-xs font-semibold text-[#050912] cursor-pointer transition-colors"
            >
              Review Approvals
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Best-Selling Products, Low Stock Alerts, Recent Transactions & Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl luxury-surface p-6">
          <h2 className="text-base font-semibold text-[#0B1220] dark:text-white mb-4">Best-Selling Products</h2>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {metrics.bestSellingProducts.slice(0, 5).map((p, idx) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0B1220] dark:text-slate-100 truncate">
                    {idx + 1}. {p.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {p.sku} · {p.units_sold} sold
                  </p>
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-[#0B1220] dark:text-[#D8B878] shrink-0">
                  {formatINR(p.revenue)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl luxury-surface p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0B1220] dark:text-white">Low Stock Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="text-xs font-medium text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer"
            >
              Restock
            </button>
          </div>
          {metrics.lowStockProducts.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">All active SKUs are above threshold.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {metrics.lowStockProducts.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0B1220] dark:text-slate-100 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {p.sku} · Min {p.low_stock_threshold}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                    {p.stock_qty} left
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl luxury-surface p-6">
          <h2 className="text-base font-semibold text-[#0B1220] dark:text-white mb-4">Recent Transactions & Logs</h2>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {metrics.recentTransactions.slice(0, 3).map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#0B1220] dark:text-slate-100 truncate">
                    {t.invoice_number} · {t.customer_name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Paid via {t.method} · {formatShortDate(t.paid_at)}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  +{formatINR(t.amount)}
                </span>
              </div>
            ))}
            {metrics.recentActivities.slice(0, 3).map((act) => (
              <div key={`act-${act.id}`} className="py-2.5">
                <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-1">{act.details}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {act.actor_role} · {formatShortDate(act.created_at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <FounderAboutSection />
    </div>
  );
}
