import { getDashboardMetrics } from "../services/reportService.ts";

export function salesGetAnalytics(businessId: number) {
  const metrics = getDashboardMetrics(businessId);
  const profitMarginPct =
    metrics.totalRevenue > 0
      ? Math.round((metrics.grossProfit / metrics.totalRevenue) * 1000) / 10
      : 0;

  const topProduct = metrics.bestSellingProducts[0];
  const lowPerformer = [...metrics.bestSellingProducts].reverse()[0];

  const insights: string[] = [];
  if (topProduct) {
    insights.push(
      `Top seller is "${topProduct.name}" (${topProduct.units_sold} units sold, ₹${topProduct.revenue.toLocaleString("en-IN")} revenue).`
    );
  }
  if (lowPerformer && lowPerformer.id !== topProduct?.id) {
    insights.push(
      `Slowest moving active item is "${lowPerformer.name}" (${lowPerformer.units_sold} units sold); consider bundling it with top performers.`
    );
  }
  if (metrics.pendingPaymentsCount > 0) {
    insights.push(
      `${metrics.pendingPaymentsCount} unpaid invoice(s) totaling ₹${metrics.pendingPaymentsAmount.toLocaleString("en-IN")} are awaiting collection.`
    );
  }
  insights.push(
    `Estimated gross profit across fulfilled orders is ₹${metrics.grossProfit.toLocaleString("en-IN")} (${profitMarginPct}% margin on billed revenue).`
  );

  return {
    totalRevenue: metrics.totalRevenue,
    todaySales: metrics.todaySales,
    monthlyRevenue: metrics.monthlyRevenue,
    grossProfit: metrics.grossProfit,
    profitMarginPct,
    totalOrders: metrics.totalOrders,
    bestSellingProducts: metrics.bestSellingProducts,
    monthlySeries: metrics.monthlySeries,
    weeklySeries: metrics.weeklySeries,
    insights,
  };
}
