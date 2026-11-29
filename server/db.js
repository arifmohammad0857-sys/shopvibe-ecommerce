import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, 'ecommerce.db');

export const db = new DatabaseSync(dbPath);

export function initDb() {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL CHECK(price >= 0),
      stock INTEGER NOT NULL CHECK(stock >= 0),
      category TEXT NOT NULL,
      image_url TEXT,
      featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total_amount REAL NOT NULL CHECK(total_amount >= 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled')),
      shipping_address TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'card',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE NO ACTION
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      price_at_order REAL NOT NULL CHECK(price_at_order >= 0),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE NO ACTION,
      UNIQUE (order_id, product_id)
    );
  `);

  // Seed users if empty
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)'
    );
    insertUser.run(
      'admin@shopvibe.com',
      bcrypt.hashSync('admin123', 10),
      'Alex Morgan (Admin)',
      'admin'
    );
    insertUser.run(
      'customer@shopvibe.com',
      bcrypt.hashSync('customer123', 10),
      'Jordan Lee',
      'customer'
    );
  }

  // Seed products if empty
  const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
  if (productCount === 0) {
    const insertProduct = db.prepare(
      'INSERT INTO products (name, description, price, stock, category, image_url, featured) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    const sampleProducts = [
      [
        'Studio Wireless ANC Headphones',
        'Active noise-cancelling over-ear headphones with 40-hour battery life, spatial audio, and plush memory foam earcups.',
        249.99,
        24,
        'Electronics',
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
        1
      ],
      [
        'Minimalist Mechanical Keyboard',
        'Compact 75% hot-swappable mechanical keyboard with aluminum chassis, PBT keycaps, and tri-mode wireless connectivity.',
        159.00,
        18,
        'Electronics',
        'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80',
        1
      ],
      [
        'Smart Fitness Watch Pro',
        'AMOLED display smartwatch with GPS, heart rate & SpO2 tracking, 14-day battery, and 5ATM water resistance.',
        199.50,
        32,
        'Electronics',
        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
        0
      ],
      [
        'Portable 4K Action Camera',
        'Waterproof 4K60 action camera with horizon leveling, dual screens, and voice control for every adventure.',
        299.00,
        12,
        'Electronics',
        'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=800&q=80',
        0
      ],
      [
        'Merino Wool Crewneck Sweater',
        'Ultra-soft 100% Australian merino wool sweater. Breathable, temperature-regulating, and tailored for everyday wear.',
        118.00,
        40,
        'Fashion',
        'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=800&q=80',
        1
      ],
      [
        'Classic Leather Chelsea Boots',
        'Handcrafted full-grain leather Chelsea boots with Goodyear welt construction and cushioned cork footbed.',
        225.00,
        15,
        'Fashion',
        'https://images.unsplash.com/photo-1638247025967-b4e38f787b76?auto=format&fit=crop&w=800&q=80',
        0
      ],
      [
        'Organic Cotton Oversized Hoodie',
        'Heavyweight 450gsm organic French terry cotton hoodie with dropped shoulders and double-lined hood.',
        88.00,
        55,
        'Fashion',
        'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=800&q=80',
        0
      ],
      [
        'Ceramic Pour-Over Coffee Set',
        'Matte-glazed stoneware pour-over dripper and matching carafe for clean, balanced specialty coffee at home.',
        64.00,
        28,
        'Home & Living',
        'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80',
        1
      ],
      [
        'Nordic Oak Desk Lamp',
        'Stepless dimmable LED desk lamp crafted from solid white oak and brushed aluminum with warm-to-cool color tuning.',
        110.00,
        20,
        'Home & Living',
        'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
        0
      ],
      [
        'Linen Throw Blanket',
        'Stonewashed European flax linen throw blanket. Lightweight, breathable, and softens with every wash.',
        79.00,
        35,
        'Home & Living',
        'https://images.unsplash.com/photo-1580301762395-21ce84d00bc6?auto=format&fit=crop&w=800&q=80',
        0
      ],
      [
        'Everyday Carry Tech Backpack',
        '22L water-resistant ballistic nylon backpack with suspended 16" laptop sleeve, magnetic sternum strap, and luggage pass-through.',
        145.00,
        22,
        'Accessories',
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
        1
      ],
      [
        'Polarized Acetate Sunglasses',
        'Italian cellulose acetate frames with CR-39 polarized UV400 lenses and five-barrel stainless steel hinges.',
        135.00,
        30,
        'Accessories',
        'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=800&q=80',
        0
      ]
    ];

    for (const p of sampleProducts) {
      insertProduct.run(...p);
    }
  }
}
