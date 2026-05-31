-- Схема SQLite-базы для проекта MetaForge Price Tracker

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT,
  value INTEGER,
  rarity TEXT,
  item_type TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT NOT NULL,
  price INTEGER NOT NULL,
  quantity INTEGER DEFAULT 1,
  min_price INTEGER,
  avg_price REAL,
  median_price REAL,
  price_std REAL,
  trimmed_avg REAL,
  total_listings INTEGER,
  reliable_users_count INTEGER,
  scrape_date DATETIME DEFAULT CURRENT_TIMESTAMP,
  is_anomaly BOOLEAN DEFAULT FALSE,
  anomaly_reason TEXT,
  FOREIGN KEY (item_id) REFERENCES items (id)
);

CREATE TABLE IF NOT EXISTS price_anomalies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT,
  item_name TEXT,
  anomaly_price INTEGER,
  median_price INTEGER,
  threshold INTEGER,
  user_id TEXT,
  reason TEXT,
  scrape_date DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reputation_issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT,
  item_name TEXT,
  price INTEGER,
  user_id TEXT,
  total_ratings INTEGER,
  positive_percentage REAL,
  reason TEXT,
  scrape_date DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS scrape_stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  total_listings INTEGER,
  items_count INTEGER,
  prices_count INTEGER,
  anomalies_count INTEGER,
  reputation_issues_count INTEGER DEFAULT 0,
  zero_prices_count INTEGER DEFAULT 0,
  duration_ms INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_prices_item_id ON prices(item_id);
CREATE INDEX IF NOT EXISTS idx_prices_date ON prices(scrape_date);
CREATE INDEX IF NOT EXISTS idx_anomalies_item_id ON price_anomalies(item_id);
CREATE INDEX IF NOT EXISTS idx_reputation_date ON reputation_issues(scrape_date);
CREATE INDEX IF NOT EXISTS idx_reputation_reason ON reputation_issues(reason);
