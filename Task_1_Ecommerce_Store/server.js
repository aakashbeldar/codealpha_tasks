const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const initSqlJs = require("sql.js");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "store.sqlite");
fs.mkdirSync(DATA_DIR, { recursive: true });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || "change-this-demo-secret-before-deployment",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: false, maxAge: 1000 * 60 * 60 * 4 }
}));
app.use(express.static(path.join(__dirname, "public")));

let db;
function persist() {
  const bytes = db.export();
  fs.writeFileSync(DB_FILE, Buffer.from(bytes));
}
function run(sql, params = []) { db.run(sql, params); persist(); }
function rows(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}
function one(sql, params = []) { return rows(sql, params)[0] || null; }
function cleanUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email } : null;
}
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please login to continue." });
  next();
}

(async () => {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_FILE)) {
    db = new SQL.Database(new Uint8Array(fs.readFileSync(DB_FILE)));
  } else {
    db = new SQL.Database();
  }
  db.run(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      image TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL DEFAULT 1,
      UNIQUE(user_id, product_id)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      total REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Order placed',
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      price REAL NOT NULL,
      quantity INTEGER NOT NULL
    );
  `);
  const count = one("SELECT COUNT(*) AS count FROM products").count;
  if (!count) {
    const seed = [
      ["Wireless Headphones","Comfortable over-ear headphones with clear sound and long battery life.","Electronics",1499,25,"https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=80"],
      ["Smart Watch","Everyday smart watch with activity tracking and notifications.","Electronics",2299,18,"https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=700&q=80"],
      ["Running Shoes","Lightweight everyday running shoes for comfortable walks.","Fashion",1799,30,"https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=700&q=80"],
      ["Backpack","Durable backpack with multiple compartments for work and college.","Accessories",999,22,"https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=700&q=80"],
      ["Desk Lamp","Minimal LED desk lamp for study and workspace lighting.","Home",799,16,"https://images.unsplash.com/photo-1509255929945-586a420363cf?auto=format&fit=crop&w=700&q=80"],
      ["Coffee Mug Set","Simple ceramic mug set for home and office.","Home",499,40,"https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=700&q=80"],
      ["Bluetooth Speaker","Portable wireless speaker for music at home or outdoors.","Electronics",1299,20,"https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=700&q=80"],
      ["Classic T-Shirt","Soft cotton casual T-shirt for daily wear.","Fashion",599,35,"https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=80"]
    ];
    const stmt = db.prepare("INSERT INTO products(name,description,category,price,stock,image) VALUES(?,?,?,?,?,?)");
    seed.forEach(p => stmt.run(p));
    stmt.free();
  }
  persist();

  app.get("/api/products", (req, res) => {
    const q = (req.query.q || "").trim();
    const category = (req.query.category || "").trim();
    let sql = "SELECT * FROM products WHERE 1=1";
    const params = [];
    if (q) { sql += " AND (name LIKE ? OR description LIKE ?)"; params.push(`%${q}%`, `%${q}%`); }
    if (category && category !== "All") { sql += " AND category = ?"; params.push(category); }
    sql += " ORDER BY id DESC";
    res.json(rows(sql, params));
  });
  app.get("/api/products/:id", (req, res) => {
    const product = one("SELECT * FROM products WHERE id = ?", [Number(req.params.id)]);
    if (!product) return res.status(404).json({ error: "Product not found." });
    res.json(product);
  });

  app.post("/api/auth/register", async (req, res) => {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6)
      return res.status(400).json({ error: "Enter a valid name, email and password (minimum 6 characters)." });
    if (one("SELECT id FROM users WHERE email = ?", [email]))
      return res.status(409).json({ error: "An account with this email already exists." });
    const hash = await bcrypt.hash(password, 10);
    run("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)", [name, email, hash]);
    const user = one("SELECT id,name,email FROM users WHERE email = ?", [email]);
    req.session.userId = user.id;
    res.status(201).json({ user });
  });
  app.post("/api/auth/login", async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = one("SELECT * FROM users WHERE email = ?", [email]);
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: "Incorrect email or password." });
    req.session.userId = user.id;
    res.json({ user: cleanUser(user) });
  });
  app.post("/api/auth/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
  app.get("/api/auth/me", (req, res) => {
    const user = req.session.userId ? one("SELECT id,name,email FROM users WHERE id = ?", [req.session.userId]) : null;
    res.json({ user });
  });

  app.get("/api/cart", requireAuth, (req, res) => {
    res.json(rows(`SELECT p.id,p.name,p.price,p.image,p.stock,c.quantity,
      (p.price*c.quantity) AS subtotal FROM cart_items c
      JOIN products p ON p.id=c.product_id WHERE c.user_id=? ORDER BY c.id DESC`, [req.session.userId]));
  });
  app.post("/api/cart", requireAuth, (req, res) => {
    const productId = Number(req.body.productId);
    const quantity = Math.max(1, Math.min(20, Number(req.body.quantity) || 1));
    const product = one("SELECT * FROM products WHERE id=?", [productId]);
    if (!product) return res.status(404).json({ error: "Product not found." });
    const existing = one("SELECT quantity FROM cart_items WHERE user_id=? AND product_id=?", [req.session.userId, productId]);
    const nextQty = (existing?.quantity || 0) + quantity;
    if (nextQty > product.stock) return res.status(400).json({ error: `Only ${product.stock} item(s) available in stock.` });
    if (existing) run("UPDATE cart_items SET quantity=? WHERE user_id=? AND product_id=?", [nextQty, req.session.userId, productId]);
    else run("INSERT INTO cart_items(user_id,product_id,quantity) VALUES(?,?,?)", [req.session.userId, productId, quantity]);
    res.json({ ok: true });
  });
  app.patch("/api/cart/:productId", requireAuth, (req, res) => {
    const qty = Number(req.body.quantity);
    const productId = Number(req.params.productId);
    const product = one("SELECT stock FROM products WHERE id=?", [productId]);
    if (!product) return res.status(404).json({ error: "Product not found." });
    if (!Number.isInteger(qty) || qty < 1 || qty > product.stock) return res.status(400).json({ error: "Invalid quantity or stock limit reached." });
    run("UPDATE cart_items SET quantity=? WHERE user_id=? AND product_id=?", [qty, req.session.userId, productId]);
    res.json({ ok: true });
  });
  app.delete("/api/cart/:productId", requireAuth, (req, res) => {
    run("DELETE FROM cart_items WHERE user_id=? AND product_id=?", [req.session.userId, Number(req.params.productId)]);
    res.json({ ok: true });
  });

  app.get("/api/pincode/:pin", async (req, res) => {
    const pin = String(req.params.pin);
    if (!/^[1-9][0-9]{5}$/.test(pin)) return res.status(400).json({ error: "Enter a valid 6-digit PIN code." });
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, { signal: AbortSignal.timeout(7000) });
      if (!response.ok) throw new Error("PIN service unavailable");
      const data = await response.json();
      const post = data?.[0]?.PostOffice?.[0];
      if (!post) return res.status(404).json({ error: "PIN code not found. Please enter district and state manually." });
      res.json({ district: post.District, state: post.State, city: post.Block && post.Block !== "NA" ? post.Block : post.District });
    } catch {
      res.status(503).json({ error: "PIN lookup is temporarily unavailable. Please enter district and state manually." });
    }
  });

  app.post("/api/orders", requireAuth, (req, res) => {
    const { fullName, phone, address, city, district, state, pincode, paymentMethod } = req.body;
    if (![fullName, phone, address, city, district, state, pincode, paymentMethod].every(v => String(v || "").trim()))
      return res.status(400).json({ error: "Please complete all delivery and payment fields." });
    if (!/^[1-9][0-9]{5}$/.test(String(pincode))) return res.status(400).json({ error: "Enter a valid 6-digit PIN code." });
    if (!/^[6-9]\d{9}$/.test(String(phone))) return res.status(400).json({ error: "Enter a valid 10-digit Indian mobile number." });
    if (!["COD", "UPI", "CARD"].includes(paymentMethod)) return res.status(400).json({ error: "Choose a valid demo payment method." });
    const cart = rows(`SELECT p.id,p.name,p.price,p.stock,c.quantity FROM cart_items c
      JOIN products p ON p.id=c.product_id WHERE c.user_id=?`, [req.session.userId]);
    if (!cart.length) return res.status(400).json({ error: "Your cart is empty." });
    for (const item of cart) if (item.quantity > item.stock) return res.status(400).json({ error: `${item.name} is out of stock.` });
    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const paymentStatus = paymentMethod === "COD" ? "Pay on delivery" : "Demo payment";
    run(`INSERT INTO orders(user_id,total,payment_method,payment_status,full_name,phone,address,city,district,state,pincode)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      [req.session.userId,total,paymentMethod,paymentStatus,fullName,phone,address,city,district,state,pincode]);
    const orderId = one("SELECT last_insert_rowid() AS id").id;
    const itemStmt = db.prepare("INSERT INTO order_items(order_id,product_id,product_name,price,quantity) VALUES(?,?,?,?,?)");
    for (const item of cart) {
      itemStmt.run([orderId,item.id,item.name,item.price,item.quantity]);
      db.run("UPDATE products SET stock=stock-? WHERE id=?", [item.quantity,item.id]);
    }
    itemStmt.free();
    db.run("DELETE FROM cart_items WHERE user_id=?", [req.session.userId]);
    persist();
    res.status(201).json({ ok: true, orderId, total });
  });
  app.get("/api/orders", requireAuth, (req, res) => {
    res.json(rows("SELECT id,total,payment_method,payment_status,status,created_at FROM orders WHERE user_id=? ORDER BY id DESC", [req.session.userId]));
  });
  app.get("/api/orders/:id", requireAuth, (req, res) => {
    const order = one("SELECT * FROM orders WHERE id=? AND user_id=?", [Number(req.params.id), req.session.userId]);
    if (!order) return res.status(404).json({ error: "Order not found." });
    order.items = rows("SELECT product_name,price,quantity FROM order_items WHERE order_id=?", [order.id]);
    res.json(order);
  });

  app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
  app.listen(PORT, () => console.log(`CodeAlpha E-commerce running at http://localhost:${PORT}`));
})().catch(err => { console.error("Server startup failed:", err); process.exit(1); });
