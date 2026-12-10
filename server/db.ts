import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const INSTANCE_DIR = path.resolve(process.cwd(), "instance");
if (!fs.existsSync(INSTANCE_DIR)) {
  fs.mkdirSync(INSTANCE_DIR, { recursive: true });
}

const DB_PATH = path.join(INSTANCE_DIR, "panta_cel.db");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS businesses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      gstin TEXT NOT NULL DEFAULT '29AABCK4821M1Z5',
      gst_rate REAL NOT NULL DEFAULT 18.0,
      address TEXT NOT NULL DEFAULT '42 Indiranagar 100ft Road, Bengaluru 560038',
      phone TEXT NOT NULL DEFAULT '+91 80 4128 9020',
      email TEXT NOT NULL DEFAULT 'hello@korastudio.in',
      currency TEXT NOT NULL DEFAULT 'INR',
      low_stock_threshold INTEGER NOT NULL DEFAULT 8,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'customer')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      user_id INTEGER,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      total_spent REAL NOT NULL DEFAULT 0,
      orders_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(business_id, email),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS product_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      UNIQUE(business_id, name),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      category_id INTEGER,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      cost_price REAL NOT NULL DEFAULT 0,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER NOT NULL DEFAULT 8,
      image_url TEXT NOT NULL DEFAULT '',
      sales_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(business_id, sku),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES product_categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      order_number TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')) DEFAULT 'pending',
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      gst_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      refund_status TEXT NOT NULL DEFAULT 'none' CHECK(refund_status IN ('none', 'requested', 'refunded')),
      refund_amount REAL NOT NULL DEFAULT 0,
      refund_note TEXT NOT NULL DEFAULT '',
      cancellation_reason TEXT NOT NULL DEFAULT '',
      cancelled_at TEXT,
      refunded_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      confirmed_at TEXT,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      total_price REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      invoice_number TEXT NOT NULL UNIQUE,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 18.0,
      gst_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('unpaid', 'paid', 'overdue')) DEFAULT 'unpaid',
      qr_payload TEXT NOT NULL DEFAULT '',
      issued_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      invoice_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      method TEXT NOT NULL DEFAULT 'UPI',
      reference_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'completed', 'failed')) DEFAULT 'completed',
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      change_qty INTEGER NOT NULL,
      previous_qty INTEGER NOT NULL,
      new_qty INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reference_type TEXT NOT NULL DEFAULT 'manual',
      reference_id INTEGER,
      created_by TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      target_role TEXT NOT NULL CHECK(target_role IN ('admin', 'customer')),
      user_id INTEGER,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      actor_id INTEGER,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      agent_used TEXT NOT NULL DEFAULT 'PANTAcel Orchestrator',
      message TEXT NOT NULL,
      tool_calls_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL,
      agent_name TEXT NOT NULL,
      action_type TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );
  `);

  ensureOrderRefundColumns();
  seedSampleDataIfEmpty();
  ensureAdminAccounts();
}

function ensureAdminAccounts(): void {
  const biz = db.prepare("SELECT id FROM businesses ORDER BY id ASC LIMIT 1").get() as { id: number } | undefined;
  if (!biz) return;

  const admins = [
    {
      name: "Ali Aftab",
      email: "aliaftab2676@gmail.com",
      passwordHash:
        "91463f7fb9f847b8257eb6a209fbcebe:61937b2d3aa1fe851818dd979613a9ccfc7bfe0d8fc0a5c2e76e95ab24f1c1594b54ba9bcd4427569ff1e65eab109a4460cefd013bb030e79c4ea19cca9998b6",
    },
    {
      name: "Tanish Joy",
      email: "tanishjoy8055@gmail.com",
      passwordHash:
        "9cb329dd0d39a514fc366de95188da4d:af25235080fe697bf65589c2d6dfa3045c8fe0e7baf88335aeb06c126f29e52e77a0db5d95a56a8062c5cec6cebb82f57cd91fe9f42e9471a2320474a7ad4d23",
    },
    {
      name: "Nikhil Hiremani",
      email: "nikhil.hiremani111@gmail.com",
      passwordHash:
        "386ec3d7a16ec55664a1e03565315628:eb5bf10993d421d67ac9e71d09400b6fcc0ae56c180a3b0e0eba93252ee877fb622b2c9ab1a87aae63deab4f0a33d001b9c6d4658ec41df5bdbeb7b44ce8aead",
    },
    {
      name: "Preeti Mudaji",
      email: "preetimudaji@gmail.com",
      passwordHash:
        "57f474230ead321005a54e4cef92e004:f7dcff12c997a1bce94c9ad1d8a2822ab2a426187b53bec454ff3342fda0a9e044a01acdd598101028906d30fee9000752b7c6834c0f755ca08ba6b555afc8df",
    },
  ];

  const findStmt = db.prepare("SELECT id, name FROM users WHERE LOWER(email) = ?");
  const insertStmt = db.prepare(
    "INSERT INTO users (business_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')"
  );
  const syncNameStmt = db.prepare("UPDATE users SET name = ? WHERE id = ?");

  for (const admin of admins) {
    const existing = findStmt.get(admin.email) as { id: number; name: string } | undefined;
    if (!existing) {
      insertStmt.run(biz.id, admin.name, admin.email, admin.passwordHash);
    } else if (existing.name !== admin.name) {
      syncNameStmt.run(admin.name, existing.id);
    }
  }
}

function ensureOrderRefundColumns(): void {
  const cols = db.prepare("PRAGMA table_info(orders)").all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has("refund_status")) {
    db.exec("ALTER TABLE orders ADD COLUMN refund_status TEXT NOT NULL DEFAULT 'none'");
  }
  if (!names.has("refund_amount")) {
    db.exec("ALTER TABLE orders ADD COLUMN refund_amount REAL NOT NULL DEFAULT 0");
  }
  if (!names.has("refund_note")) {
    db.exec("ALTER TABLE orders ADD COLUMN refund_note TEXT NOT NULL DEFAULT ''");
  }
  if (!names.has("cancellation_reason")) {
    db.exec("ALTER TABLE orders ADD COLUMN cancellation_reason TEXT NOT NULL DEFAULT ''");
  }
  if (!names.has("cancelled_at")) {
    db.exec("ALTER TABLE orders ADD COLUMN cancelled_at TEXT");
  }
  if (!names.has("refunded_at")) {
    db.exec("ALTER TABLE orders ADD COLUMN refunded_at TEXT");
  }
}

function daysAgoIso(days: number, hourOffset = 10): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hourOffset, 15, 0, 0);
  return d.toISOString().replace("T", " ").slice(0, 19);
}

function monthsAgoIso(months: number, day = 14): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months, day);
  d.setHours(14, 30, 0, 0);
  return d.toISOString().replace("T", " ").slice(0, 19);
}

function seedSampleDataIfEmpty(): void {
  const businessCount = db.prepare("SELECT COUNT(*) as c FROM businesses").get() as { c: number };
  if (businessCount.c > 0) return;

  const insertSeed = db.transaction(() => {
    const bizRes = db
      .prepare(
        `INSERT INTO businesses (name, gstin, gst_rate, address, phone, email, currency, low_stock_threshold)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        "Kora Studio Goods",
        "29AABCK4821M1Z5",
        18.0,
        "42 Indiranagar 100ft Road, Bengaluru 560038",
        "+91 80 4128 9020",
        "hello@korastudio.in",
        "INR",
        8
      );
    const bizId = Number(bizRes.lastInsertRowid);

    const catInsert = db.prepare(
      `INSERT INTO product_categories (business_id, name, description) VALUES (?, ?, ?)`
    );
    const catLighting = Number(catInsert.run(bizId, "Lighting", "Precision task and architectural desk lighting").lastInsertRowid);
    const catConnectivity = Number(catInsert.run(bizId, "Connectivity", "USB-C docks, hubs, and cable management").lastInsertRowid);
    const catWorkspace = Number(catInsert.run(bizId, "Workspace Living", "Handcrafted studio ceramics and desk accents").lastInsertRowid);
    const catPeripherals = Number(catInsert.run(bizId, "Peripherals", "Mechanical keyboards and acoustic desk mats").lastInsertRowid);
    const catOps = Number(catInsert.run(bizId, "Operations Hardware", "Thermal label printers and fulfillment tools").lastInsertRowid);

    const prodInsert = db.prepare(
      `INSERT INTO products (business_id, category_id, sku, name, description, price, cost_price, stock_qty, low_stock_threshold, image_url, sales_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const pLamp = Number(
      prodInsert.run(
        bizId,
        catLighting,
        "SKU-LAMP-01",
        "Anodized LED Architect Lamp",
        "CNC-machined navy-slate aluminum task lamp with CRI 97+ glare-free optical diffuser and stepless rotary dimmer.",
        1500,
        920,
        18,
        8,
        "/src/assets/images/product_desk_lamp_1796844048921.jpg",
        14
      ).lastInsertRowid
    );

    const pDock = Number(
      prodInsert.run(
        bizId,
        catConnectivity,
        "SKU-DOCK-02",
        "8-in-1 Aluminum USB-C Hub",
        "Precision-milled aluminum USB-C dock featuring 4K60 HDMI, 100W PD pass-through, Gigabit Ethernet, and dual SD slots.",
        1000,
        580,
        6,
        8,
        "/src/assets/images/product_usbc_dock_1796844047806.jpg",
        19
      ).lastInsertRowid
    );

    const pCeramic = Number(
      prodInsert.run(
        bizId,
        catWorkspace,
        "SKU-CERA-03",
        "Handcrafted Ceramic Pour-Over Set",
        "Wheel-thrown stoneware coffee dripper and carafe finished in matte charcoal and warm sandstone glaze.",
        1250,
        680,
        24,
        8,
        "/src/assets/images/product_ceramic_set_1796844050388.jpg",
        11
      ).lastInsertRowid
    );

    const pKeyboard = Number(
      prodInsert.run(
        bizId,
        catPeripherals,
        "SKU-KEYB-04",
        "Compact 75% Mechanical Keyboard",
        "Hot-swappable wireless mechanical keyboard with PBT navy-slate keycaps, tactile switches, and CNC rotary knob.",
        3490,
        2100,
        4,
        6,
        "/src/assets/images/product_mech_keyboard_1796844050090.jpg",
        16
      ).lastInsertRowid
    );

    const pPrinter = Number(
      prodInsert.run(
        bizId,
        catOps,
        "SKU-PRNT-05",
        "Bluetooth Thermal Label Printer",
        "High-speed 4x6 shipping and barcode thermal printer with instant wireless pairing for retail dispatch desks.",
        4200,
        2650,
        11,
        5,
        "/src/assets/images/product_thermal_printer_1796844048156.jpg",
        7
      ).lastInsertRowid
    );

    const pMat = Number(
      prodInsert.run(
        bizId,
        catPeripherals,
        "SKU-MAT-06",
        "Acoustic Merino Felt Desk Mat",
        "4mm dense German merino wool felt desk pad that dampens keyboard resonance and frames workspace hardware.",
        850,
        410,
        32,
        10,
        "/src/assets/images/product_felt_mat_1796855235695.jpg",
        9
      ).lastInsertRowid
    );

    const pRiser = Number(
      prodInsert.run(
        bizId,
        catWorkspace,
        "SKU-RISE-07",
        "Modular Aluminum Laptop Riser",
        "Ergonomic ventilated laptop stand elevating displays by 15 degrees with integrated cable routing channel.",
        1650,
        890,
        3,
        6,
        "/src/assets/images/product_laptop_riser_1796855235691.jpg",
        12
      ).lastInsertRowid
    );

    const pCable = Number(
      prodInsert.run(
        bizId,
        catConnectivity,
        "SKU-CABL-08",
        "Braided Magnetic Cable Organizer Kit",
        "Weighted anodized bar with 4 magnetic cable anchors for tidy multi-device charging setups.",
        500,
        190,
        45,
        12,
        "/src/assets/images/product_cable_kit_1796855236335.jpg",
        3
      ).lastInsertRowid
    );

    const custInsert = db.prepare(
      `INSERT INTO customers (business_id, name, email, phone, address, total_spent, orders_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const c1 = Number(custInsert.run(bizId, "Aarav Mehta", "aarav.mehta@studio9.in", "+91 98450 22114", "18 Church Street, Bengaluru", 12390, 3).lastInsertRowid);
    const c2 = Number(custInsert.run(bizId, "Priya Nair", "priya.nair@kinetix.co", "+91 98201 77431", "204 Bandra West, Mumbai", 8791, 2).lastInsertRowid);
    const c3 = Number(custInsert.run(bizId, "Rohan Kulkarni", "rohan@kulkarnidesign.in", "+91 99002 55318", "77 Koregaon Park, Pune", 5900, 2).lastInsertRowid);
    const c4 = Number(custInsert.run(bizId, "Meera Krishnan", "meera.k@verveworks.in", "+91 97412 88901", "11 Boat Club Road, Chennai", 10443, 3).lastInsertRowid);

    interface SeedOrderDef {
      customerId: number;
      orderNumber: string;
      status: "pending" | "confirmed" | "shipped" | "delivered";
      createdAt: string;
      invoiceStatus: "paid" | "unpaid" | "overdue";
      items: Array<{ id: number; name: string; qty: number; price: number }>;
    }

    const seedOrders: SeedOrderDef[] = [
      {
        customerId: c1,
        orderNumber: "ORD-2026-1001",
        status: "delivered",
        createdAt: monthsAgoIso(4, 12),
        invoiceStatus: "paid",
        items: [{ id: pKeyboard, name: "Compact 75% Mechanical Keyboard", qty: 1, price: 3490 }, { id: pMat, name: "Acoustic Merino Felt Desk Mat", qty: 1, price: 850 }],
      },
      {
        customerId: c2,
        orderNumber: "ORD-2026-1002",
        status: "delivered",
        createdAt: monthsAgoIso(3, 18),
        invoiceStatus: "paid",
        items: [{ id: pPrinter, name: "Bluetooth Thermal Label Printer", qty: 1, price: 4200 }, { id: pDock, name: "8-in-1 Aluminum USB-C Hub", qty: 1, price: 1000 }],
      },
      {
        customerId: c3,
        orderNumber: "ORD-2026-1003",
        status: "delivered",
        createdAt: monthsAgoIso(2, 9),
        invoiceStatus: "paid",
        items: [{ id: pLamp, name: "Anodized LED Architect Lamp", qty: 2, price: 1500 }, { id: pCeramic, name: "Handcrafted Ceramic Pour-Over Set", qty: 1, price: 1250 }],
      },
      {
        customerId: c4,
        orderNumber: "ORD-2026-1004",
        status: "delivered",
        createdAt: monthsAgoIso(1, 21),
        invoiceStatus: "paid",
        items: [{ id: pKeyboard, name: "Compact 75% Mechanical Keyboard", qty: 2, price: 3490 }, { id: pRiser, name: "Modular Aluminum Laptop Riser", qty: 1, price: 1650 }],
      },
      {
        customerId: c1,
        orderNumber: "ORD-2026-1005",
        status: "shipped",
        createdAt: daysAgoIso(5, 11),
        invoiceStatus: "paid",
        items: [{ id: pLamp, name: "Anodized LED Architect Lamp", qty: 1, price: 1500 }, { id: pDock, name: "8-in-1 Aluminum USB-C Hub", qty: 1, price: 1000 }],
      },
      {
        customerId: c2,
        orderNumber: "ORD-2026-1006",
        status: "confirmed",
        createdAt: daysAgoIso(3, 15),
        invoiceStatus: "unpaid",
        items: [{ id: pCeramic, name: "Handcrafted Ceramic Pour-Over Set", qty: 2, price: 1250 }, { id: pCable, name: "Braided Magnetic Cable Organizer Kit", qty: 1, price: 500 }],
      },
      {
        customerId: c4,
        orderNumber: "ORD-2026-1007",
        status: "confirmed",
        createdAt: daysAgoIso(1, 16),
        invoiceStatus: "unpaid",
        items: [{ id: pRiser, name: "Modular Aluminum Laptop Riser", qty: 1, price: 1650 }, { id: pMat, name: "Acoustic Merino Felt Desk Mat", qty: 1, price: 850 }],
      },
      {
        customerId: c3,
        orderNumber: "ORD-2026-1008",
        status: "delivered",
        createdAt: daysAgoIso(0, 9),
        invoiceStatus: "paid",
        items: [{ id: pLamp, name: "Anodized LED Architect Lamp", qty: 1, price: 1500 }, { id: pDock, name: "8-in-1 Aluminum USB-C Hub", qty: 1, price: 1000 }],
      },
      {
        customerId: c1,
        orderNumber: "ORD-2026-1009",
        status: "pending",
        createdAt: daysAgoIso(0, 11),
        invoiceStatus: "unpaid",
        items: [{ id: pPrinter, name: "Bluetooth Thermal Label Printer", qty: 1, price: 4200 }],
      },
    ];

    const insertOrder = db.prepare(
      `INSERT INTO orders (business_id, customer_id, order_number, status, subtotal, discount_amount, gst_amount, total_amount, notes, created_at, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertItem = db.prepare(
      `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insertInvoice = db.prepare(
      `INSERT INTO invoices (business_id, order_id, customer_id, invoice_number, subtotal, discount_amount, gst_rate, gst_amount, total_amount, status, qr_payload, issued_at, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertPayment = db.prepare(
      `INSERT INTO payments (business_id, invoice_id, customer_id, amount, method, reference_id, status, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    seedOrders.forEach((o, idx) => {
      const subtotal = o.items.reduce((acc, it) => acc + it.price * it.qty, 0);
      const gst = Math.round(subtotal * 0.18 * 100) / 100;
      const total = Math.round((subtotal + gst) * 100) / 100;
      const confirmedAt = o.status === "pending" ? null : o.createdAt;

      const orderRes = insertOrder.run(
        bizId,
        o.customerId,
        o.orderNumber,
        o.status,
        subtotal,
        0,
        gst,
        total,
        "Standard studio dispatch",
        o.createdAt,
        confirmedAt
      );
      const orderId = Number(orderRes.lastInsertRowid);

      for (const item of o.items) {
        insertItem.run(orderId, item.id, item.name, item.qty, item.price, item.price * item.qty);
      }

      if (o.status !== "pending") {
        const invNum = `INV-2026-${String(1001 + idx)}`;
        const qrPayload = JSON.stringify({
          invoice: invNum,
          order: o.orderNumber,
          business: "Kora Studio Goods",
          gstin: "29AABCK4821M1Z5",
          amount: total,
          currency: "INR",
        });
        const paidAt = o.invoiceStatus === "paid" ? o.createdAt : null;
        const invRes = insertInvoice.run(
          bizId,
          orderId,
          o.customerId,
          invNum,
          subtotal,
          0,
          18.0,
          gst,
          total,
          o.invoiceStatus,
          qrPayload,
          o.createdAt,
          paidAt
        );
        const invId = Number(invRes.lastInsertRowid);
        if (o.invoiceStatus === "paid") {
          insertPayment.run(
            bizId,
            invId,
            o.customerId,
            total,
            idx % 2 === 0 ? "UPI" : "Corporate Card",
            `PAY-${invNum}`,
            "completed",
            o.createdAt
          );
        }
      }
    });

    // Initial inventory logs
    const txInsert = db.prepare(
      `INSERT INTO inventory_transactions (business_id, product_id, change_qty, previous_qty, new_qty, reason, reference_type, reference_id, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    txInsert.run(bizId, pDock, -1, 7, 6, "Order ORD-2026-1008 confirmed", "order", 8, "Smart Inventory Agent", daysAgoIso(0, 9));
    txInsert.run(bizId, pRiser, -1, 4, 3, "Order ORD-2026-1007 confirmed", "order", 7, "Smart Inventory Agent", daysAgoIso(1, 16));
    txInsert.run(bizId, pKeyboard, -2, 6, 4, "Order ORD-2026-1004 confirmed", "order", 4, "Smart Inventory Agent", monthsAgoIso(1, 21));

    // Seed initial notifications & agent approval suggestions
    db.prepare(
      `INSERT INTO notifications (business_id, target_role, title, message, type, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      bizId,
      "admin",
      "Low Stock Alert: 3 SKUs Below Threshold",
      "Modular Aluminum Laptop Riser (3 left), Compact 75% Mechanical Keyboard (4 left), and 8-in-1 Aluminum USB-C Hub (6 left) require restocking.",
      "warning",
      daysAgoIso(0, 9)
    );
    db.prepare(
      `INSERT INTO notifications (business_id, target_role, title, message, type, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      bizId,
      "admin",
      "New Pending Order ORD-2026-1009",
      "Aarav Mehta placed an order for Bluetooth Thermal Label Printer (₹4,956 incl. GST). Ready for confirmation.",
      "info",
      daysAgoIso(0, 11)
    );

    db.prepare(
      `INSERT INTO agent_approvals (business_id, agent_name, action_type, title, summary, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      bizId,
      "Customer Communication Agent",
      "send_payment_reminder",
      "Send gentle payment reminder to Priya Nair (INV-2026-1006)",
      "Drafted polite follow-up for ₹3,540 unpaid invoice INV-2026-1006 issued 3 days ago.",
      JSON.stringify({
        customer_name: "Priya Nair",
        email: "priya.nair@kinetix.co",
        invoice_number: "INV-2026-1006",
        amount: 3540,
        draft_message:
          "Hi Priya, thank you for ordering from Kora Studio Goods! Your order ORD-2026-1006 is confirmed and ready. Whenever convenient, you can settle invoice INV-2026-1006 (₹3,540 incl. GST) directly from your customer portal.",
      }),
      daysAgoIso(0, 10)
    );

    db.prepare(
      `INSERT INTO agent_approvals (business_id, agent_name, action_type, title, summary, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      bizId,
      "Business Operations Agent",
      "restock_purchase_order",
      "Replenish 3 Fast-Moving Low-Stock SKUs (+25 units total)",
      "Based on 30-day velocity, restocking Laptop Riser (+10), Mechanical Keyboard (+8), and USB-C Hub (+12) prevents stockout.",
      JSON.stringify({
        restock_items: [
          { product_id: pRiser, sku: "SKU-RISE-07", name: "Modular Aluminum Laptop Riser", add_qty: 10 },
          { product_id: pKeyboard, sku: "SKU-KEYB-04", name: "Compact 75% Mechanical Keyboard", add_qty: 8 },
          { product_id: pDock, sku: "SKU-DOCK-02", name: "8-in-1 Aluminum USB-C Hub", add_qty: 12 },
        ],
      }),
      daysAgoIso(0, 10)
    );

    db.prepare(
      `INSERT INTO activity_logs (business_id, actor_role, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(bizId, "system", "DATABASE_SEEDED", "business", bizId, "Initialized Kora Studio Goods sample catalog, orders, and invoices.", daysAgoIso(0, 8));
  });

  insertSeed();
}
