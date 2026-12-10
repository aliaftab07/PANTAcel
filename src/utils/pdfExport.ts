import { jsPDF } from "jspdf";
import type { BusinessProfile, InvoiceRecord } from "../types";

export function downloadInvoicePdf(invoice: InvoiceRecord, business?: BusinessProfile | null): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const bizName = business?.name ?? "Kora Studio Goods";
  const bizGstin = business?.gstin ?? "29AABCK4821M1Z5";
  const bizAddress = business?.address ?? "42 Indiranagar 100ft Road, Bengaluru 560038";

  // Header band
  doc.setFillColor(6, 11, 22);
  doc.rect(0, 0, 595, 108, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("PANTAcel TAX INVOICE", 40, 48);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(216, 184, 120);
  doc.text(`${bizName}  ·  GSTIN: ${bizGstin}`, 40, 70);
  doc.text(bizAddress, 40, 86);

  // Invoice meta on right
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(invoice.invoice_number, 555, 48, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Order: ${invoice.order_number}`, 555, 68, { align: "right" });
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 555, 84, { align: "right" });

  // Customer Details
  doc.setTextColor(11, 18, 32);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("BILLED TO", 40, 145);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text(invoice.customer_name || "Customer", 40, 163);
  doc.text(invoice.customer_email || "", 40, 179);
  if (invoice.customer_address) {
    doc.text(invoice.customer_address, 40, 195);
  }

  doc.setFont("helvetica", "bold");
  doc.text("ISSUED ON", 340, 145);
  doc.setFont("helvetica", "normal");
  doc.text(invoice.issued_at.slice(0, 10), 340, 163);
  if (invoice.paid_at) {
    doc.text(`Paid on: ${invoice.paid_at.slice(0, 10)}`, 340, 179);
  }

  // Embed QR code if present
  if (invoice.qr_data_url) {
    doc.addImage(invoice.qr_data_url, "PNG", 475, 130, 80, 80);
  }

  // Line items header
  let y = 240;
  doc.setFillColor(247, 247, 249);
  doc.rect(40, y, 515, 26, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text("ITEM", 50, y + 17);
  doc.text("QTY", 320, y + 17, { align: "right" });
  doc.text("UNIT PRICE", 425, y + 17, { align: "right" });
  doc.text("AMOUNT", 545, y + 17, { align: "right" });

  y += 42;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(11, 18, 32);

  for (const item of invoice.items ?? []) {
    doc.text(item.product_name, 50, y);
    doc.text(String(item.quantity), 320, y, { align: "right" });
    doc.text(`INR ${item.unit_price.toFixed(2)}`, 425, y, { align: "right" });
    doc.text(`INR ${item.total_price.toFixed(2)}`, 545, y, { align: "right" });
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 8, 555, y + 8);
    y += 28;
  }

  // Totals block
  y += 18;
  const labelX = 370;
  const valX = 545;
  doc.setFontSize(10);
  doc.text("Subtotal", labelX, y);
  doc.text(`INR ${invoice.subtotal.toFixed(2)}`, valX, y, { align: "right" });

  if (invoice.discount_amount > 0) {
    y += 20;
    doc.text("Discount", labelX, y);
    doc.text(`- INR ${invoice.discount_amount.toFixed(2)}`, valX, y, { align: "right" });
  }

  y += 20;
  doc.text(`GST (${invoice.gst_rate}%)`, labelX, y);
  doc.text(`INR ${invoice.gst_amount.toFixed(2)}`, valX, y, { align: "right" });

  y += 14;
  doc.setDrawColor(198, 161, 91);
  doc.line(labelX, y, 555, y);

  y += 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Total Payable", labelX, y);
  doc.text(`INR ${invoice.total_amount.toFixed(2)}`, valX, y, { align: "right" });

  // Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text("Generated automatically by PANTAcel Smart Billing Agent. Scan QR code to verify invoice authenticity.", 40, 790);

  doc.save(`${invoice.invoice_number}.pdf`);
}

export function downloadBusinessReportPdf(
  analytics: {
    totalRevenue: number;
    todaySales: number;
    monthlyRevenue: number;
    grossProfit: number;
    profitMarginPct: number;
    totalOrders: number;
    bestSellingProducts: Array<{ name: string; sku: string; units_sold: number; revenue: number }>;
    insights: string[];
  },
  businessName: string
): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFillColor(6, 11, 22);
  doc.rect(0, 0, 595, 92, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("PANTAcel Business Performance Report", 40, 44);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(216, 184, 120);
  doc.text(`${businessName}  ·  Generated ${new Date().toLocaleDateString("en-IN")}`, 40, 66);

  let y = 130;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Key Financial Summary", 40, y);

  y += 24;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  const kpis = [
    `Total Revenue: INR ${analytics.totalRevenue.toLocaleString("en-IN")}`,
    `Monthly Revenue: INR ${analytics.monthlyRevenue.toLocaleString("en-IN")}`,
    `Today's Sales: INR ${analytics.todaySales.toLocaleString("en-IN")}`,
    `Estimated Gross Profit: INR ${analytics.grossProfit.toLocaleString("en-IN")} (${analytics.profitMarginPct}% margin)`,
    `Total Orders Processed: ${analytics.totalOrders}`,
  ];
  for (const line of kpis) {
    doc.text(`• ${line}`, 48, y);
    y += 20;
  }

  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Best-Selling Products", 40, y);
  y += 24;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  analytics.bestSellingProducts.forEach((p, idx) => {
    doc.text(`${idx + 1}. ${p.name} (${p.sku}) — ${p.units_sold} units · INR ${p.revenue.toLocaleString("en-IN")}`, 48, y);
    y += 19;
  });

  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("AI Sales Analytics Insights", 40, y);
  y += 24;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  for (const insight of analytics.insights) {
    const wrapped = doc.splitTextToSize(`• ${insight}`, 500);
    doc.text(wrapped, 48, y);
    y += wrapped.length * 16 + 6;
  }

  doc.save(`pantacel-performance-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
