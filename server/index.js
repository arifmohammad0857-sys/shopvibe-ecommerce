import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { db, initDb } from './db.js';

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'shopvibe-dev-secret-change-in-prod';

app.use(cors());
app.use(express.json());

initDb();

db.exec(`
  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Auth middleware
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ==================== AUTH ROUTES ====================
app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name.trim(), normalizedEmail, passwordHash, 'customer');

  const user = {
    id: Number(result.lastInsertRowid),
    name: name.trim(),
    email: normalizedEmail,
    role: 'customer'
  };
  const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
  res.status(201).json({ user, token });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role
  };
  const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
  res.json({ user, token });
});

app.post('/api/auth/google', async (req, res) => {
  const { credential } = req.body || {};
  if (!credential) {
    return res.status(400).json({ error: 'Google credential is required' });
  }

  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Invalid Google token' });
    }
    const payload = await verifyRes.json();

    const expectedClientId = process.env.GOOGLE_CLIENT_ID;
    if (expectedClientId && payload.aud !== expectedClientId) {
      return res.status(401).json({ error: 'Google token audience mismatch' });
    }
    if (payload.email_verified !== 'true' || !payload.email) {
      return res.status(401).json({ error: 'Google email is not verified' });
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    let row = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);

    if (!row) {
      const displayName = (payload.name || normalizedEmail.split('@')[0]).trim();
      const randomHash = bcrypt.hashSync(`${Date.now()}-${Math.random()}`, 10);
      const result = db
        .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run(displayName, normalizedEmail, randomHash, 'customer');
      row = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role
    };
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
    res.json({ user, token });
  } catch (err) {
    console.error('Google auth error:', err);
    res.status(500).json({ error: 'Failed to verify Google sign-in' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(normalizedEmail);

  if (!user) {
    return res.json({ message: 'If an account exists with that email, a reset link has been sent.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);
  db.prepare('INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, ?)').run(
    user.id,
    token,
    expiresAt
  );

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const resetUrl = `${clientUrl}/reset-password?token=${token}`;

  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT || 587),
        secure: false,
        auth: { user: smtpUser, pass: smtpPass }
      });

      await transporter.sendMail({
        from: `"ShopVibe Support" <${smtpUser}>`,
        to: user.email,
        subject: 'Reset your ShopVibe password',
        html: `
          <p>Hi ${user.name},</p>
          <p>Click the link below to reset your ShopVibe password. This link expires in 1 hour.</p>
          <p><a href="${resetUrl}">${resetUrl}</a></p>
          <p>If you didn't request this, you can safely ignore this email.</p>
        `
      });

      return res.json({ message: 'Password reset link sent to your email.' });
    } catch (err) {
      console.error('Email send error:', err);
      return res.status(500).json({ error: 'Failed to send reset email. Check SMTP settings.' });
    }
  }

  console.log(`[DEV] Password reset link for ${user.email}: ${resetUrl}`);
  return res.json({
    message: 'SMTP not configured yet — use the dev reset link below.',
    devResetUrl: resetUrl
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { token, newPassword } = req.body || {};
  if (!token || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Valid token and password (min 6 chars) are required' });
  }

  const record = db
    .prepare('SELECT * FROM password_resets WHERE token = ?')
    .get(token);

  if (!record || new Date(record.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Reset link is invalid or has expired' });
  }

  const passwordHash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, record.user_id);
  db.prepare('DELETE FROM password_resets WHERE id = ?').run(record.id);

  res.json({ message: 'Password has been reset successfully. You can now sign in.' });
});

app.get('/api/auth/me', authenticate, (req, res) => {
  const user = db
    .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
    .get(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json({ user });
});

// ==================== PRODUCT ROUTES ====================
app.get('/api/products', (req, res) => {
  const { search, category, sort, featured } = req.query;
  let query = 'SELECT * FROM products WHERE 1=1';
  const params = [];

  if (search) {
    query += ' AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ?)';
    const term = `%${String(search).trim().toLowerCase()}%`;
    params.push(term, term);
  }

  if (category && category !== 'All') {
    query += ' AND category = ?';
    params.push(String(category));
  }

  if (featured === 'true' || featured === '1') {
    query += ' AND featured = 1';
  }

  if (sort === 'price_asc') {
    query += ' ORDER BY price ASC';
  } else if (sort === 'price_desc') {
    query += ' ORDER BY price DESC';
  } else if (sort === 'name_asc') {
    query += ' ORDER BY name ASC';
  } else {
    query += ' ORDER BY featured DESC, id DESC';
  }

  const products = db.prepare(query).all(...params);
  res.json({ products });
});

app.get('/api/products/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(req.params.id));
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }
  res.json({ product });
});

app.post('/api/products', authenticate, requireAdmin, (req, res) => {
  const { name, description, price, stock, category, image_url, featured } = req.body || {};
  if (!name || price === undefined || stock === undefined || !category) {
    return res.status(400).json({ error: 'Name, price, stock, and category are required' });
  }

  const numPrice = Number(price);
  const numStock = Number(stock);
  if (Number.isNaN(numPrice) || numPrice < 0 || Number.isNaN(numStock) || numStock < 0) {
    return res.status(400).json({ error: 'Price and stock must be non-negative numbers' });
  }

  const result = db
    .prepare(
      'INSERT INTO products (name, description, price, stock, category, image_url, featured) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      name.trim(),
      (description || '').trim(),
      numPrice,
      Math.floor(numStock),
      category.trim(),
      (image_url || '').trim() || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
      featured ? 1 : 0
    );

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ product });
});

app.put('/api/products/:id', authenticate, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Product not found' });
  }

  const { name, description, price, stock, category, image_url, featured } = req.body || {};
  const numPrice = price !== undefined ? Number(price) : existing.price;
  const numStock = stock !== undefined ? Number(stock) : existing.stock;

  if (Number.isNaN(numPrice) || numPrice < 0 || Number.isNaN(numStock) || numStock < 0) {
    return res.status(400).json({ error: 'Price and stock must be non-negative numbers' });
  }

  db.prepare(
    `UPDATE products
     SET name = ?, description = ?, price = ?, stock = ?, category = ?, image_url = ?, featured = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).run(
    name !== undefined ? name.trim() : existing.name,
    description !== undefined ? description.trim() : existing.description,
    numPrice,
    Math.floor(numStock),
    category !== undefined ? category.trim() : existing.category,
    image_url !== undefined ? image_url.trim() : existing.image_url,
    featured !== undefined ? (featured ? 1 : 0) : existing.featured,
    id
  );

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product });
});

app.delete('/api/products/:id', authenticate, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Product not found' });
  }

  try {
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    res.json({ message: 'Product deleted' });
  } catch {
    res.status(409).json({ error: 'Cannot delete product that is part of existing orders' });
  }
});

// ==================== ORDER ROUTES ====================
app.post('/api/orders', authenticate, (req, res) => {
  const { items, shipping_address, payment_method } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order must contain at least one item' });
  }
  if (!shipping_address || !shipping_address.trim()) {
    return res.status(400).json({ error: 'Shipping address is required' });
  }

  try {
    db.exec('BEGIN IMMEDIATE');

    let totalAmount = 0;
    const resolvedItems = [];

    for (const item of items) {
      const productId = Number(item.product_id);
      const quantity = Number(item.quantity);
      if (!productId || !quantity || quantity < 1) {
        throw new Error('Invalid item in cart');
      }

      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      if (!product) {
        throw new Error(`Product #${productId} not found`);
      }
      if (product.stock < quantity) {
        throw new Error(`Insufficient stock for ${product.name} (available: ${product.stock})`);
      }

      totalAmount += product.price * quantity;
      resolvedItems.push({
        product_id: product.id,
        quantity,
        price_at_order: product.price
      });

      db.prepare('UPDATE products SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        quantity,
        product.id
      );
    }

    const orderResult = db
      .prepare(
        'INSERT INTO orders (user_id, total_amount, status, shipping_address, payment_method) VALUES (?, ?, ?, ?, ?)'
      )
      .run(
        req.user.id,
        Number(totalAmount.toFixed(2)),
        'pending',
        shipping_address.trim(),
        (payment_method || 'card').trim()
      );

    const orderId = Number(orderResult.lastInsertRowid);
    const insertItem = db.prepare(
      'INSERT INTO order_items (order_id, product_id, quantity, price_at_order) VALUES (?, ?, ?, ?)'
    );
    for (const ri of resolvedItems) {
      insertItem.run(orderId, ri.product_id, ri.quantity, ri.price_at_order);
    }

    db.exec('COMMIT');

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    res.status(201).json({ order });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err.message || 'Failed to place order' });
  }
});

app.get('/api/orders/my', authenticate, (req, res) => {
  const orders = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id);

  const itemsStmt = db.prepare(`
    SELECT oi.*, p.name AS product_name, p.image_url
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ?
  `);

  const enriched = orders.map((o) => ({
    ...o,
    items: itemsStmt.all(o.id)
  }));

  res.json({ orders: enriched });
});

app.get('/api/orders', authenticate, requireAdmin, (req, res) => {
  const orders = db
    .prepare(`
      SELECT o.*, u.name AS customer_name, u.email AS customer_email
      FROM orders o
      JOIN users u ON u.id = o.user_id
      ORDER BY o.created_at DESC
    `)
    .all();

  const itemsStmt = db.prepare(`
    SELECT oi.*, p.name AS product_name, p.image_url
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ?
  `);

  const enriched = orders.map((o) => ({
    ...o,
    items: itemsStmt.all(o.id)
  }));

  res.json({ orders: enriched });
});

app.patch('/api/orders/:id/status', authenticate, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  const allowed = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Order not found' });
  }

  db.prepare('UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  res.json({ order });
});

// ==================== ADMIN STATS ====================
app.get('/api/admin/stats', authenticate, requireAdmin, (req, res) => {
  const revenueRow = db
    .prepare("SELECT COALESCE(SUM(total_amount), 0) AS total_revenue FROM orders WHERE status != 'cancelled'")
    .get();
  const orderCount = db.prepare('SELECT COUNT(*) AS count FROM orders').get().count;
  const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;

  res.json({
    totalRevenue: Number(revenueRow.total_revenue.toFixed(2)),
    totalOrders: orderCount,
    totalProducts: productCount,
    totalUsers: userCount
  });
});

app.listen(PORT, () => {
  console.log(`ShopVibe API server running on http://localhost:${PORT}`);
});
