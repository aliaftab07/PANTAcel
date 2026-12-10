import dotenv from "dotenv";
dotenv.config();

import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import {
  AuthenticatedRequest,
  hashPassword,
  isAdminClaimed,
  requireAdmin,
  requireAuth,
  requireCustomer,
  signToken,
  verifyEnvAdminPasscode,
  verifyPassword,
} from "./server/auth.ts";
import { db, initializeDatabase } from "./server/db.ts";
import { billingGenerateInvoiceForOrder } from "./server/agents/billingAgent.ts";
import { businessGetDailySummary, executeApprovedBusinessAction } from "./server/agents/businessAgent.ts";
import { customerDraftFollowUp, executeApprovedCustomerMessage } from "./server/agents/customerAgent.ts";
import { inventoryAdjustStock, inventoryGetStatus } from "./server/agents/inventoryAgent.ts";
import { salesGetAnalytics } from "./server/agents/salesAgent.ts";
import { attachQrToInvoice, recordInvoicePayment } from "./server/services/invoiceService.ts";
import { createNotification, logActivity } from "./server/services/notificationService.ts";
import { cancelOrderTransaction, confirmOrderTransaction, refundCancelledOrderTransaction } from "./server/services/orderService.ts";
import { generateSalesReportCsv, getDashboardMetrics } from "./server/services/reportService.ts";

initializeDatabase();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // =========================================================================
  // AUTHENTICATION & SETUP ROUTES
  // =========================================================================

  app.get("/api/auth/status", (_req, res) => {
    const biz = db.prepare("SELECT id, name, currency, gst_rate FROM businesses ORDER BY id ASC LIMIT 1").get() as {
      id: number;
      name: string;
      currency: string;
      gst_rate: number;
    };
    res.json({
      adminClaimed: isAdminClaimed(),
      envPasscodeActive: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      businessName: biz?.name ?? "Kora Studio Goods",
      currency: biz?.currency ?? "INR",
      gstRate: biz?.gst_rate ?? 18,
      aiMode: process.env.GEMINI_API_KEY?.trim() ? "gemini" : "demo",
    });
  });

  app.post("/api/auth/admin/setup", (req, res) => {
    try {
      if (isAdminClaimed()) {
        res.status(409).json({ error: "Administrator account is already claimed. Please sign in." });
        return;
      }
      const { name, email, password, businessName } = req.body ?? {};
      const cleanName = String(name ?? "").trim();
      const cleanEmail = String(email ?? "").trim().toLowerCase();
      const cleanPassword = String(password ?? "");

      if (!cleanName || !cleanEmail.includes("@") || cleanPassword.length < 6) {
        res.status(400).json({ error: "Provide full name, valid email, and password (min 6 characters)." });
        return;
      }

      const setupTx = db.transaction(() => {
        if (isAdminClaimed()) {
          throw new Error("ALREADY_CLAIMED");
        }
        const biz = db.prepare("SELECT id FROM businesses ORDER BY id ASC LIMIT 1").get() as { id: number };
        if (businessName && String(businessName).trim()) {
          db.prepare("UPDATE businesses SET name = ? WHERE id = ?").run(String(businessName).trim(), biz.id);
        }
        const passwordHash = hashPassword(cleanPassword);
        const ins = db
          .prepare(
            `INSERT INTO users (business_id, name, email, password_hash, role)
             VALUES (?, ?, ?, ?, 'admin')`
          )
          .run(biz.id, cleanName, cleanEmail, passwordHash);

        const userId = Number(ins.lastInsertRowid);
        logActivity({
          businessId: biz.id,
          actorId: userId,
          actorRole: "admin",
          action: "ADMIN_ACCOUNT_CLAIMED",
          entityType: "user",
          entityId: userId,
          details: `Primary administrator ${cleanEmail} completed first-run setup.`,
        });
        return { id: userId, business_id: biz.id, name: cleanName, email: cleanEmail, role: "admin" as const };
      });

      const user = setupTx();
      const token = signToken(user);
      res.status(201).json({ token, user });
    } catch (err: any) {
      if (err?.message === "ALREADY_CLAIMED") {
        res.status(409).json({ error: "Administrator account is already claimed." });
        return;
      }
      res.status(400).json({ error: err?.message ?? "Failed to set up administrator." });
    }
  });

  app.post("/api/auth/admin/login", (req, res) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = String(email ?? "").trim().toLowerCase();
    const cleanPassword = String(password ?? "");

    if (!cleanPassword) {
      res.status(400).json({ error: "Password is required." });
      return;
    }

    // Optional server-side ADMIN_PASSCODE override
    if (verifyEnvAdminPasscode(cleanPassword)) {
      let adminUser = db
        .prepare("SELECT id, business_id, name, email, role FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1")
        .get() as { id: number; business_id: number; name: string; email: string; role: "admin" } | undefined;

      if (!adminUser) {
        const biz = db.prepare("SELECT id FROM businesses ORDER BY id ASC LIMIT 1").get() as { id: number };
        const ins = db
          .prepare(`INSERT INTO users (business_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')`)
          .run(biz.id, "Store Administrator", cleanEmail || "aliaftab2676@gmail.com", hashPassword(cleanPassword));
        adminUser = {
          id: Number(ins.lastInsertRowid),
          business_id: biz.id,
          name: "Store Administrator",
          email: cleanEmail || "aliaftab2676@gmail.com",
          role: "admin",
        };
      }
      const token = signToken(adminUser);
      res.json({ token, user: adminUser });
      return;
    }

    const userRow = db
      .prepare("SELECT id, business_id, name, email, password_hash, role FROM users WHERE email = ? AND role = 'admin'")
      .get(cleanEmail) as
      | { id: number; business_id: number; name: string; email: string; password_hash: string; role: "admin" }
      | undefined;

    if (!userRow || !verifyPassword(cleanPassword, userRow.password_hash)) {
      res.status(401).json({ error: "Invalid administrator email or password." });
      return;
    }

    const user = {
      id: userRow.id,
      business_id: userRow.business_id,
      name: userRow.name,
      email: userRow.email,
      role: "admin" as const,
    };
    logActivity({
      businessId: user.business_id,
      actorId: user.id,
      actorRole: "admin",
      action: "ADMIN_LOGIN",
      entityType: "user",
      entityId: user.id,
      details: `Administrator ${user.email} signed in.`,
    });
    res.json({ token: signToken(user), user });
  });

  app.post("/api/auth/customer/register", (req, res) => {
    try {
      const { name, email, password, phone, address } = req.body ?? {};
      const cleanName = String(name ?? "").trim();
      const cleanEmail = String(email ?? "").trim().toLowerCase();
      const cleanPassword = String(password ?? "");

      if (!cleanName || !cleanEmail.includes("@") || cleanPassword.length < 6) {
        res.status(400).json({ error: "Provide full name, valid email, and password (min 6 characters)." });
        return;
      }

      const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(cleanEmail);
      if (existing) {
        res.status(409).json({ error: "An account with this email already exists. Please sign in." });
        return;
      }

      const regTx = db.transaction(() => {
        const biz = db.prepare("SELECT id FROM businesses ORDER BY id ASC LIMIT 1").get() as { id: number };
        const hash = hashPassword(cleanPassword);
        const userIns = db
          .prepare(`INSERT INTO users (business_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'customer')`)
          .run(biz.id, cleanName, cleanEmail, hash);
        const userId = Number(userIns.lastInsertRowid);

        // Link existing customer record if seeded by email, else insert new
        const existingCust = db
          .prepare("SELECT id FROM customers WHERE business_id = ? AND email = ?")
          .get(biz.id, cleanEmail) as { id: number } | undefined;

        let customerId: number;
        if (existingCust) {
          db.prepare("UPDATE customers SET user_id = ?, name = ?, phone = COALESCE(NULLIF(?, ''), phone), address = COALESCE(NULLIF(?, ''), address) WHERE id = ?").run(
            userId,
            cleanName,
            String(phone ?? "").trim(),
            String(address ?? "").trim(),
            existingCust.id
          );
          customerId = existingCust.id;
        } else {
          const custIns = db
            .prepare(`INSERT INTO customers (business_id, user_id, name, email, phone, address) VALUES (?, ?, ?, ?, ?, ?)`)
            .run(biz.id, userId, cleanName, cleanEmail, String(phone ?? "").trim(), String(address ?? "").trim());
          customerId = Number(custIns.lastInsertRowid);
        }

        createNotification({
          businessId: biz.id,
          targetRole: "admin",
          title: "New Customer Registered",
          message: `${cleanName} (${cleanEmail}) joined the customer portal.`,
          type: "info",
        });

        logActivity({
          businessId: biz.id,
          actorId: userId,
          actorRole: "customer",
          action: "CUSTOMER_REGISTERED",
          entityType: "customer",
          entityId: customerId,
          details: `${cleanName} registered on customer portal.`,
        });

        return {
          id: userId,
          business_id: biz.id,
          name: cleanName,
          email: cleanEmail,
          role: "customer" as const,
          customer_id: customerId,
        };
      });

      const user = regTx();
      res.status(201).json({ token: signToken(user), user });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Registration failed." });
    }
  });

  app.post("/api/auth/customer/login", (req, res) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = String(email ?? "").trim().toLowerCase();
    const cleanPassword = String(password ?? "");

    const userRow = db
      .prepare("SELECT id, business_id, name, email, password_hash, role FROM users WHERE email = ? AND role = 'customer'")
      .get(cleanEmail) as
      | { id: number; business_id: number; name: string; email: string; password_hash: string; role: "customer" }
      | undefined;

    if (!userRow || !verifyPassword(cleanPassword, userRow.password_hash)) {
      res.status(401).json({ error: "Invalid customer email or password." });
      return;
    }

    const cust = db
      .prepare("SELECT id FROM customers WHERE user_id = ? AND business_id = ?")
      .get(userRow.id, userRow.business_id) as { id: number } | undefined;

    const user = {
      id: userRow.id,
      business_id: userRow.business_id,
      name: userRow.name,
      email: userRow.email,
      role: "customer" as const,
      customer_id: cust?.id,
    };

    res.json({ token: signToken(user), user });
  });

  app.get("/api/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const business = db.prepare("SELECT id, name, gstin, gst_rate, address, phone, email, currency FROM businesses WHERE id = ?").get(user.business_id);
    let customer = null;
    if (user.role === "customer" && user.customer_id) {
      customer = db.prepare("SELECT id, name, email, phone, address, total_spent, orders_count FROM customers WHERE id = ?").get(user.customer_id);
    }
    res.json({ user, business, customer });
  });

  // =========================================================================
  // PUBLIC STORE CATALOG
  // =========================================================================

  app.get("/api/store/products", (_req, res) => {
    const biz = db.prepare("SELECT id, name, gst_rate, currency FROM businesses ORDER BY id ASC LIMIT 1").get() as {
      id: number;
      name: string;
      gst_rate: number;
      currency: string;
    };
    const categories = db
      .prepare("SELECT id, name, description FROM product_categories WHERE business_id = ? ORDER BY name ASC")
      .all(biz.id);
    const products = db
      .prepare(
        `SELECT p.id, p.category_id, c.name as category_name, p.sku, p.name, p.description,
                p.price, p.stock_qty, p.low_stock_threshold, p.image_url, p.sales_count
         FROM products p
         LEFT JOIN product_categories c ON c.id = p.category_id
         WHERE p.business_id = ? AND p.is_active = 1
         ORDER BY p.id ASC`
      )
      .all(biz.id);
    res.json({ business: biz, categories, products });
  });

  // =========================================================================
  // CUSTOMER PORTAL ROUTES (ISOLATED TO AUTHENTICATED CUSTOMER)
  // =========================================================================

  app.post("/api/customer/orders", requireCustomer, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const { items, notes, discountCode } = req.body ?? {};
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: "Cart cannot be empty." });
        return;
      }

      const orderTx = db.transaction(() => {
        const biz = db
          .prepare("SELECT id, gst_rate FROM businesses WHERE id = ?")
          .get(user.business_id) as { id: number; gst_rate: number };

        let subtotal = 0;
        const resolvedItems: Array<{ product_id: number; name: string; qty: number; unit_price: number; line_total: number }> = [];

        for (const rawItem of items) {
          const pid = Number(rawItem.product_id);
          const qty = Math.floor(Number(rawItem.quantity));
          if (!Number.isFinite(pid) || qty <= 0) {
            throw new Error("Invalid cart item quantity.");
          }
          const prod = db
            .prepare("SELECT id, name, price, stock_qty FROM products WHERE id = ? AND business_id = ? AND is_active = 1")
            .get(pid, user.business_id) as { id: number; name: string; price: number; stock_qty: number } | undefined;

          if (!prod) {
            throw new Error(`Product #${pid} is no longer available.`);
          }
          if (prod.stock_qty < qty) {
            throw new Error(`Only ${prod.stock_qty} unit(s) of "${prod.name}" available in stock.`);
          }
          const lineTotal = Math.round(prod.price * qty * 100) / 100;
          subtotal += lineTotal;
          resolvedItems.push({
            product_id: prod.id,
            name: prod.name,
            qty,
            unit_price: prod.price,
            line_total: lineTotal,
          });
        }

        const cleanCode = String(discountCode ?? "").trim().toUpperCase();
        const discountRate = cleanCode === "KORA10" ? 0.1 : 0;
        const discountAmount = Math.round(subtotal * discountRate * 100) / 100;
        const taxableAmount = Math.max(0, subtotal - discountAmount);
        const gstAmount = Math.round(taxableAmount * (biz.gst_rate / 100) * 100) / 100;
        const totalAmount = Math.round((taxableAmount + gstAmount) * 100) / 100;

        const seqRow = db.prepare("SELECT COALESCE(MAX(id), 0) + 1001 as next_num FROM orders").get() as { next_num: number };
        const orderNumber = `ORD-2026-${seqRow.next_num}`;

        const orderIns = db
          .prepare(
            `INSERT INTO orders (business_id, customer_id, order_number, status, subtotal, discount_amount, gst_amount, total_amount, notes)
             VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?)`
          )
          .run(
            user.business_id,
            user.customer_id!,
            orderNumber,
            subtotal,
            discountAmount,
            gstAmount,
            totalAmount,
            String(notes ?? "").trim()
          );

        const orderId = Number(orderIns.lastInsertRowid);
        const itemIns = db.prepare(
          `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
           VALUES (?, ?, ?, ?, ?, ?)`
        );
        for (const item of resolvedItems) {
          itemIns.run(orderId, item.product_id, item.name, item.qty, item.unit_price, item.line_total);
        }

        createNotification({
          businessId: user.business_id,
          targetRole: "admin",
          title: `New Customer Order: ${orderNumber}`,
          message: `${user.name} placed an order worth ₹${subtotal.toLocaleString("en-IN")} (₹${totalAmount.toLocaleString("en-IN")} incl. GST). Confirm to update inventory & bill.`,
          type: "info",
        });

        logActivity({
          businessId: user.business_id,
          actorId: user.id,
          actorRole: "customer",
          action: "ORDER_PLACED",
          entityType: "order",
          entityId: orderId,
          details: `${user.name} placed order ${orderNumber} (₹${totalAmount.toFixed(2)}).`,
        });

        return db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
      });

      const createdOrder = orderTx();
      res.status(201).json({ order: createdOrder });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Failed to place order." });
    }
  });

  app.get("/api/customer/orders", requireCustomer, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const orders = db
      .prepare(
        `SELECT o.*, i.id as invoice_id, i.invoice_number, i.status as invoice_status
         FROM orders o
         LEFT JOIN invoices i ON i.order_id = o.id
         WHERE o.business_id = ? AND o.customer_id = ?
         ORDER BY o.created_at DESC, o.id DESC`
      )
      .all(user.business_id, user.customer_id!) as Array<Record<string, unknown>>;

    const itemStmt = db.prepare("SELECT * FROM order_items WHERE order_id = ?");
    const enriched = orders.map((o) => ({
      ...o,
      items: itemStmt.all(o.id),
    }));
    res.json({ orders: enriched });
  });

  app.post("/api/customer/orders/:id/cancel", requireCustomer, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const order = cancelOrderTransaction({
        businessId: user.business_id,
        orderId: Number(req.params.id),
        customerId: user.customer_id!,
        actorId: user.id,
        actorRole: "customer",
        reason: req.body?.reason,
      });
      res.json({ success: true, order });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Failed to cancel order." });
    }
  });

  app.get("/api/customer/invoices", requireCustomer, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const rows = db
      .prepare(
        `SELECT i.*, o.order_number, c.name as customer_name, c.email as customer_email, c.address as customer_address
         FROM invoices i
         JOIN orders o ON o.id = i.order_id
         JOIN customers c ON c.id = i.customer_id
         WHERE i.business_id = ? AND i.customer_id = ?
         ORDER BY i.issued_at DESC, i.id DESC`
      )
      .all(user.business_id, user.customer_id!) as any[];

    const itemStmt = db.prepare("SELECT * FROM order_items WHERE order_id = ?");
    const enriched = await Promise.all(
      rows.map(async (inv) => {
        const withQr = await attachQrToInvoice(inv);
        return { ...withQr, items: itemStmt.all(inv.order_id) };
      })
    );
    res.json({ invoices: enriched });
  });

  app.post("/api/customer/invoices/:id/pay", requireCustomer, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const invoiceId = Number(req.params.id);
      const inv = db
        .prepare("SELECT id FROM invoices WHERE id = ? AND business_id = ? AND customer_id = ?")
        .get(invoiceId, user.business_id, user.customer_id!);

      if (!inv) {
        res.status(404).json({ error: "Invoice not found for your account." });
        return;
      }
      const method = String(req.body?.method ?? "UPI").trim() || "UPI";
      const updated = recordInvoicePayment({
        businessId: user.business_id,
        invoiceId,
        method,
        actorId: user.id,
        actorRole: "customer",
      });
      res.json({ invoice: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Payment failed." });
    }
  });

  app.put("/api/customer/profile", requireCustomer, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { name, phone, address } = req.body ?? {};
    const cleanName = String(name ?? "").trim();
    if (!cleanName) {
      res.status(400).json({ error: "Name cannot be empty." });
      return;
    }
    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(cleanName, user.id);
    db.prepare("UPDATE customers SET name = ?, phone = ?, address = ? WHERE id = ? AND business_id = ?").run(
      cleanName,
      String(phone ?? "").trim(),
      String(address ?? "").trim(),
      user.customer_id!,
      user.business_id
    );
    res.json({ success: true });
  });

  app.get("/api/customer/notifications", requireCustomer, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const notifications = db
      .prepare(
        `SELECT * FROM notifications
         WHERE business_id = ? AND target_role = 'customer' AND user_id = ?
         ORDER BY created_at DESC LIMIT 25`
      )
      .all(user.business_id, user.id);
    res.json({ notifications });
  });

  app.post("/api/customer/notifications/read", requireCustomer, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    db.prepare("UPDATE notifications SET is_read = 1 WHERE business_id = ? AND target_role = 'customer' AND user_id = ?").run(
      user.business_id,
      user.id
    );
    res.json({ success: true });
  });

  // =========================================================================
  // ADMIN PORTAL ROUTES
  // =========================================================================

  app.get("/api/admin/dashboard", requireAdmin, (req: AuthenticatedRequest, res) => {
    const bizId = req.user!.business_id;
    const metrics = getDashboardMetrics(bizId);
    const opsSummary = businessGetDailySummary(bizId);
    res.json({ metrics, opsSummary });
  });

  app.get("/api/admin/products", requireAdmin, (req: AuthenticatedRequest, res) => {
    const bizId = req.user!.business_id;
    const categories = db
      .prepare("SELECT * FROM product_categories WHERE business_id = ? ORDER BY name ASC")
      .all(bizId);
    const inventory = inventoryGetStatus(bizId);
    const transactions = db
      .prepare(
        `SELECT t.*, p.name as product_name, p.sku
         FROM inventory_transactions t
         JOIN products p ON p.id = t.product_id
         WHERE t.business_id = ?
         ORDER BY t.created_at DESC, t.id DESC
         LIMIT 30`
      )
      .all(bizId);
    res.json({ categories, inventory, transactions });
  });

  app.post("/api/admin/categories", requireAdmin, (req: AuthenticatedRequest, res) => {
    const bizId = req.user!.business_id;
    const name = String(req.body?.name ?? "").trim();
    const description = String(req.body?.description ?? "").trim();
    if (!name) {
      res.status(400).json({ error: "Category name is required." });
      return;
    }
    try {
      const ins = db
        .prepare("INSERT INTO product_categories (business_id, name, description) VALUES (?, ?, ?)")
        .run(bizId, name, description);
      res.status(201).json({ category: { id: Number(ins.lastInsertRowid), name, description } });
    } catch {
      res.status(409).json({ error: "Category already exists." });
    }
  });

  app.post("/api/admin/products", requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const { category_id, sku, name, description, price, cost_price, stock_qty, low_stock_threshold, image_url } = req.body ?? {};
      const cleanSku = String(sku ?? "").trim().toUpperCase();
      const cleanName = String(name ?? "").trim();
      const numPrice = Number(price);
      const numCost = Number(cost_price ?? 0);
      const numStock = Math.floor(Number(stock_qty ?? 0));
      const numThresh = Math.floor(Number(low_stock_threshold ?? 8));

      if (!cleanSku || !cleanName || !Number.isFinite(numPrice) || numPrice <= 0) {
        res.status(400).json({ error: "SKU, product name, and positive price are required." });
        return;
      }

      const ins = db
        .prepare(
          `INSERT INTO products (business_id, category_id, sku, name, description, price, cost_price, stock_qty, low_stock_threshold, image_url)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          user.business_id,
          category_id ? Number(category_id) : null,
          cleanSku,
          cleanName,
          String(description ?? "").trim(),
          numPrice,
          Math.max(0, numCost),
          Math.max(0, numStock),
          Math.max(1, numThresh),
          String(image_url ?? "").trim()
        );

      const productId = Number(ins.lastInsertRowid);
      if (numStock > 0) {
        db.prepare(
          `INSERT INTO inventory_transactions (business_id, product_id, change_qty, previous_qty, new_qty, reason, reference_type, created_by)
           VALUES (?, ?, ?, 0, ?, 'Initial product stock', 'manual', ?)`
        ).run(user.business_id, productId, numStock, numStock, user.name);
      }

      logActivity({
        businessId: user.business_id,
        actorId: user.id,
        actorRole: "admin",
        action: "PRODUCT_CREATED",
        entityType: "product",
        entityId: productId,
        details: `Created ${cleanSku} — ${cleanName} (₹${numPrice}, stock ${numStock}).`,
      });

      res.status(201).json({ id: productId });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Could not create product." });
    }
  });

  app.put("/api/admin/products/:id", requireAdmin, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const productId = Number(req.params.id);
    const { category_id, name, description, price, cost_price, low_stock_threshold } = req.body ?? {};
    const existing = db.prepare("SELECT id FROM products WHERE id = ? AND business_id = ?").get(productId, user.business_id);
    if (!existing) {
      res.status(404).json({ error: "Product not found." });
      return;
    }

    db.prepare(
      `UPDATE products
       SET category_id = ?, name = ?, description = ?, price = ?, cost_price = ?, low_stock_threshold = ?
       WHERE id = ? AND business_id = ?`
    ).run(
      category_id ? Number(category_id) : null,
      String(name ?? "").trim(),
      String(description ?? "").trim(),
      Number(price),
      Number(cost_price ?? 0),
      Math.max(1, Math.floor(Number(low_stock_threshold ?? 8))),
      productId,
      user.business_id
    );

    logActivity({
      businessId: user.business_id,
      actorId: user.id,
      actorRole: "admin",
      action: "PRODUCT_UPDATED",
      entityType: "product",
      entityId: productId,
      details: `Updated product "${String(name ?? "").trim()}".`,
    });

    res.json({ success: true });
  });

  app.delete("/api/admin/products/:id", requireAdmin, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const productId = Number(req.params.id);
    const existing = db.prepare("SELECT id, name FROM products WHERE id = ? AND business_id = ?").get(productId, user.business_id) as
      | { id: number; name: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    db.prepare("UPDATE products SET is_active = 0 WHERE id = ? AND business_id = ?").run(productId, user.business_id);
    logActivity({
      businessId: user.business_id,
      actorId: user.id,
      actorRole: "admin",
      action: "PRODUCT_ARCHIVED",
      entityType: "product",
      entityId: productId,
      details: `Archived product "${existing.name}".`,
    });
    res.json({ success: true });
  });

  app.post("/api/admin/inventory/adjust", requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const { productId, deltaQty, reason } = req.body ?? {};
      const result = inventoryAdjustStock({
        businessId: user.business_id,
        productId: Number(productId),
        deltaQty: Math.trunc(Number(deltaQty)),
        reason: String(reason ?? "Manual stock adjustment").trim(),
        actorId: user.id,
        actorRole: "Admin + Smart Inventory Agent",
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Stock adjustment failed." });
    }
  });

  app.get("/api/admin/orders", requireAdmin, (req: AuthenticatedRequest, res) => {
    const bizId = req.user!.business_id;
    const orders = db
      .prepare(
        `SELECT o.*, c.name as customer_name, c.email as customer_email,
                i.id as invoice_id, i.invoice_number, i.status as invoice_status
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
         LEFT JOIN invoices i ON i.order_id = o.id
         WHERE o.business_id = ?
         ORDER BY o.created_at DESC, o.id DESC`
      )
      .all(bizId) as Array<Record<string, unknown>>;

    const itemStmt = db.prepare("SELECT * FROM order_items WHERE order_id = ?");
    res.json({
      orders: orders.map((o) => ({ ...o, items: itemStmt.all(o.id) })),
    });
  });

  app.post("/api/admin/orders/:id/confirm", requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const orderId = Number(req.params.id);
      const result = confirmOrderTransaction({
        businessId: user.business_id,
        orderIdOrNumber: orderId,
        actorId: user.id,
        actorRole: "Admin + Inventory Agent",
      });
      res.json({ success: true, orderNumber: result.orderNumber, invoice: result.invoice });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Order confirmation failed." });
    }
  });

  app.put("/api/admin/orders/:id/status", requireAdmin, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const orderId = Number(req.params.id);
    const status = String(req.body?.status ?? "").trim();
    if (!["shipped", "delivered", "cancelled"].includes(status)) {
      res.status(400).json({ error: "Invalid status transition." });
      return;
    }

    if (status === "cancelled") {
      try {
        const order = cancelOrderTransaction({
          businessId: user.business_id,
          orderId,
          actorId: user.id,
          actorRole: "admin",
          reason: req.body?.reason,
        });
        res.json({ success: true, order });
      } catch (err: any) {
        res.status(400).json({ error: err?.message ?? "Failed to cancel order." });
      }
      return;
    }

    const order = db.prepare("SELECT id, order_number, status, customer_id FROM orders WHERE id = ? AND business_id = ?").get(
      orderId,
      user.business_id
    ) as { id: number; order_number: string; status: string; customer_id: number } | undefined;

    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }

    db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, order.id);

    const cust = db.prepare("SELECT user_id FROM customers WHERE id = ?").get(order.customer_id) as { user_id: number | null } | undefined;
    if (cust?.user_id) {
      createNotification({
        businessId: user.business_id,
        targetRole: "customer",
        userId: cust.user_id,
        title: `Order ${order.order_number} ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        message: `Your order status has been updated to ${status}.`,
        type: "info",
      });
    }

    logActivity({
      businessId: user.business_id,
      actorId: user.id,
      actorRole: "admin",
      action: "ORDER_STATUS_UPDATED",
      entityType: "order",
      entityId: order.id,
      details: `Order ${order.order_number} moved to "${status}".`,
    });
    res.json({ success: true });
  });

  app.post("/api/admin/orders/:id/refund", requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const result = refundCancelledOrderTransaction({
        businessId: user.business_id,
        orderIdOrNumber: Number(req.params.id),
        adminId: user.id,
        method: req.body?.method,
        note: req.body?.note,
      });
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Failed to process refund." });
    }
  });

  app.get("/api/admin/invoices", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const bizId = req.user!.business_id;
    const rows = db
      .prepare(
        `SELECT i.*, o.order_number, c.name as customer_name, c.email as customer_email, c.address as customer_address
         FROM invoices i
         JOIN orders o ON o.id = i.order_id
         JOIN customers c ON c.id = i.customer_id
         WHERE i.business_id = ?
         ORDER BY i.issued_at DESC, i.id DESC`
      )
      .all(bizId) as any[];

    const itemStmt = db.prepare("SELECT * FROM order_items WHERE order_id = ?");
    const invoices = await Promise.all(
      rows.map(async (inv) => {
        const withQr = await attachQrToInvoice(inv);
        return { ...withQr, items: itemStmt.all(inv.order_id) };
      })
    );
    res.json({ invoices });
  });

  app.post("/api/admin/invoices/generate/:orderId", requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const result = billingGenerateInvoiceForOrder(user.business_id, Number(req.params.orderId), user.id);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Failed to generate invoice." });
    }
  });

  app.post("/api/admin/invoices/:id/pay", requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const updated = recordInvoicePayment({
        businessId: user.business_id,
        invoiceId: Number(req.params.id),
        method: String(req.body?.method ?? "Bank Transfer"),
        actorId: user.id,
        actorRole: "Admin + Smart Billing Agent",
      });
      res.json({ invoice: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Payment update failed." });
    }
  });

  app.get("/api/admin/customers", requireAdmin, (req: AuthenticatedRequest, res) => {
    const bizId = req.user!.business_id;
    const customers = db
      .prepare("SELECT * FROM customers WHERE business_id = ? ORDER BY total_spent DESC, id DESC")
      .all(bizId);
    res.json({ customers });
  });

  app.post("/api/admin/customers/:id/draft-followup", requireAdmin, (req: AuthenticatedRequest, res) => {
    const bizId = req.user!.business_id;
    const customerId = Number(req.params.id);
    const { purpose, draftMessage } = req.body ?? {};
    const result = customerDraftFollowUp({
      businessId: bizId,
      customerId,
      purpose: String(purpose ?? "Follow-up Check-in").trim(),
      draftMessage:
        String(draftMessage ?? "").trim() ||
        "Hello! Thank you for shopping with Kora Studio Goods. Let us know if you need any assistance with your recent order or GST invoice.",
    });
    res.json(result);
  });

  app.get("/api/admin/analytics", requireAdmin, (req: AuthenticatedRequest, res) => {
    const sales = salesGetAnalytics(req.user!.business_id);
    res.json({ analytics: sales });
  });

  app.get("/api/admin/reports/csv", requireAdmin, (req: AuthenticatedRequest, res) => {
    const csv = generateSalesReportCsv(req.user!.business_id);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="pantacel-sales-report-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  });

  app.get("/api/admin/approvals", requireAdmin, (req: AuthenticatedRequest, res) => {
    const approvals = db
      .prepare("SELECT * FROM agent_approvals WHERE business_id = ? ORDER BY status = 'pending' DESC, created_at DESC")
      .all(req.user!.business_id);
    res.json({ approvals });
  });

  app.post("/api/admin/approvals/:id/resolve", requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const approvalId = Number(req.params.id);
      const decision = req.body?.decision === "approve" ? "approved" : "rejected";

      const row = db
        .prepare("SELECT * FROM agent_approvals WHERE id = ? AND business_id = ?")
        .get(approvalId, user.business_id) as { id: number; action_type: string; status: string } | undefined;

      if (!row) {
        res.status(404).json({ error: "Approval item not found." });
        return;
      }
      if (row.status !== "pending") {
        res.status(400).json({ error: "Action already resolved." });
        return;
      }

      if (decision === "approved") {
        if (row.action_type === "send_payment_reminder" || row.action_type === "send_customer_message") {
          executeApprovedCustomerMessage(user.business_id, approvalId, user.id);
        } else if (row.action_type === "restock_purchase_order") {
          executeApprovedBusinessAction(user.business_id, approvalId, user.id);
        }
      }

      db.prepare("UPDATE agent_approvals SET status = ?, resolved_at = datetime('now') WHERE id = ?").run(decision, approvalId);
      res.json({ success: true, status: decision });
    } catch (err: any) {
      res.status(400).json({ error: err?.message ?? "Failed to resolve approval." });
    }
  });

  app.get("/api/admin/notifications", requireAdmin, (req: AuthenticatedRequest, res) => {
    const notifications = db
      .prepare("SELECT * FROM notifications WHERE business_id = ? AND target_role = 'admin' ORDER BY created_at DESC LIMIT 30")
      .all(req.user!.business_id);
    const activityLogs = db
      .prepare("SELECT * FROM activity_logs WHERE business_id = ? ORDER BY created_at DESC, id DESC LIMIT 40")
      .all(req.user!.business_id);
    res.json({ notifications, activityLogs });
  });

  app.post("/api/admin/notifications/read", requireAdmin, (req: AuthenticatedRequest, res) => {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE business_id = ? AND target_role = 'admin'").run(req.user!.business_id);
    res.json({ success: true });
  });

  app.get("/api/admin/settings", requireAdmin, (req: AuthenticatedRequest, res) => {
    const business = db.prepare("SELECT * FROM businesses WHERE id = ?").get(req.user!.business_id);
    res.json({ business });
  });

  app.put("/api/admin/settings", requireAdmin, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const { name, gstin, gst_rate, address, phone, email, low_stock_threshold } = req.body ?? {};
    db.prepare(
      `UPDATE businesses
       SET name = ?, gstin = ?, gst_rate = ?, address = ?, phone = ?, email = ?, low_stock_threshold = ?
       WHERE id = ?`
    ).run(
      String(name ?? "").trim(),
      String(gstin ?? "").trim(),
      Math.max(0, Math.min(28, Number(gst_rate ?? 18))),
      String(address ?? "").trim(),
      String(phone ?? "").trim(),
      String(email ?? "").trim(),
      Math.max(1, Math.floor(Number(low_stock_threshold ?? 8))),
      user.business_id
    );

    logActivity({
      businessId: user.business_id,
      actorId: user.id,
      actorRole: "admin",
      action: "SETTINGS_UPDATED",
      entityType: "business",
      entityId: user.business_id,
      details: `Updated business profile & GST settings (${gst_rate}% GST).`,
    });
    res.json({ success: true });
  });

  // =========================================================================
  // CENTRAL AI ASSISTANT (PANTAcel ORCHESTRATOR)
  // =========================================================================

  app.get("/api/assistant/history", requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const history = db
      .prepare("SELECT * FROM chat_history WHERE business_id = ? AND user_id = ? ORDER BY id ASC LIMIT 50")
      .all(user.business_id, user.id);
    res.json({ history });
  });

  app.post("/api/assistant/chat", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const message = String(req.body?.message ?? "").trim();
      if (!message) {
        res.status(400).json({ error: "Message is required." });
        return;
      }

      const { runOrchestrator } = await import("./server/agents/orchestrator.ts");
      const result = await runOrchestrator({
        message,
        role: user.role,
        businessId: user.business_id,
        userId: user.id,
        customerId: user.customer_id,
      });

      res.json(result);
    } catch (err: any) {
      res.status(502).json({
        error: err?.message ?? "AI Orchestrator encountered an upstream error. Please check your Gemini API key in Settings > Secrets.",
      });
    }
  });

  app.delete("/api/assistant/history", requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    db.prepare("DELETE FROM chat_history WHERE business_id = ? AND user_id = ?").run(user.business_id, user.id);
    res.json({ success: true });
  });

  // =========================================================================
  // VITE / STATIC SERVING
  // =========================================================================

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vitePromise = createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build missing. Run npm run build first.");
      }
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PANTAcel running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start PANTAcel server:", err);
  process.exit(1);
});
