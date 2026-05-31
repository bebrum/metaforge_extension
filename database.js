const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const config = require('./config');

class Database {
  constructor(filename = config.database.filename) {
    this.filename = filename;
    this.ensureDatabaseDir(filename);
    this.db = new sqlite3.Database(filename);
    this.init();
  }

  ensureDatabaseDir(filename) {
    const dir = path.dirname(filename);
    if (dir && dir !== '.' && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function onRun(err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  init() {
    this.db.serialize(() => {
      this.db.run(`
        CREATE TABLE IF NOT EXISTS items (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          icon TEXT,
          value INTEGER,
          rarity TEXT,
          item_type TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      this.db.run(`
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
        )
      `);

      this.db.run(`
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
        )
      `);

      this.db.run(`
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
        )
      `);

      this.db.run(`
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
        )
      `);

      this.db.run('CREATE INDEX IF NOT EXISTS idx_prices_item_id ON prices(item_id)');
      this.db.run('CREATE INDEX IF NOT EXISTS idx_prices_date ON prices(scrape_date)');
      this.db.run('CREATE INDEX IF NOT EXISTS idx_anomalies_item_id ON price_anomalies(item_id)');
      this.db.run('CREATE INDEX IF NOT EXISTS idx_reputation_date ON reputation_issues(scrape_date)');
      this.db.run('CREATE INDEX IF NOT EXISTS idx_reputation_reason ON reputation_issues(reason)');
    });
  }

  async saveItem(item) {
    const safeItem = item || {};
    const id = safeItem.id;
    if (!id) throw new Error('item.id is required');

    const sql = `
      INSERT INTO items (id, name, icon, value, rarity, item_type, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        icon = excluded.icon,
        value = excluded.value,
        rarity = excluded.rarity,
        item_type = excluded.item_type,
        updated_at = CURRENT_TIMESTAMP
    `;

    return this.run(sql, [
      id,
      safeItem.name || id,
      safeItem.icon || null,
      safeItem.value || null,
      safeItem.rarity || null,
      safeItem.item_type || null
    ]);
  }

  async savePrice(itemId, priceData) {
    const sql = `
      INSERT INTO prices (
        item_id, price, quantity, min_price, avg_price, median_price,
        price_std, trimmed_avg, total_listings, reliable_users_count,
        is_anomaly, anomaly_reason
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    return this.run(sql, [
      itemId,
      priceData.price,
      priceData.quantity || 1,
      priceData.min_price,
      priceData.avg_price,
      priceData.median_price,
      priceData.price_std || 0,
      priceData.trimmed_avg || priceData.avg_price,
      priceData.total_listings || 1,
      priceData.reliable_users_count || 0,
      priceData.is_anomaly || false,
      priceData.anomaly_reason || null
    ]);
  }

  async saveAnomaly(anomaly) {
    const sql = `
      INSERT INTO price_anomalies (
        item_id, item_name, anomaly_price, median_price, threshold, user_id, reason
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    return this.run(sql, [
      anomaly.itemId,
      anomaly.itemName,
      anomaly.price,
      anomaly.medianPrice,
      anomaly.threshold,
      anomaly.userId,
      anomaly.reason
    ]);
  }

  async saveReputationIssue(issue) {
    const sql = `
      INSERT INTO reputation_issues (
        item_id, item_name, price, user_id, total_ratings, positive_percentage, reason
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    return this.run(sql, [
      issue.item_id,
      issue.item_name,
      issue.price,
      issue.user_id,
      issue.total_ratings,
      issue.positive_percentage,
      issue.reason
    ]);
  }

  async saveScrapeStats(stats) {
    const sql = `
      INSERT INTO scrape_stats (
        total_listings, items_count, prices_count, anomalies_count,
        reputation_issues_count, zero_prices_count, duration_ms
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    return this.run(sql, [
      stats.totalListings,
      stats.itemsCount,
      stats.pricesCount,
      stats.anomaliesCount || 0,
      stats.reputationIssuesCount || 0,
      stats.zeroPricesCount || 0,
      stats.durationMs
    ]);
  }

  async getItems(search = '', limit = 50) {
    const params = [];
    let where = '';

    if (search) {
      where = 'WHERE i.name LIKE ? OR i.id LIKE ?';
      params.push(`%${search}%`, `%${search}%`);
    }

    params.push(limit);

    return this.all(`
      SELECT
        i.id,
        i.name,
        i.rarity,
        i.item_type,
        i.value,
        latest.min_price,
        latest.avg_price,
        latest.median_price,
        latest.total_listings,
        latest.scrape_date
      FROM items i
      LEFT JOIN (
        SELECT p.*
        FROM prices p
        JOIN (
          SELECT item_id, MAX(scrape_date) AS max_date
          FROM prices
          GROUP BY item_id
        ) m ON p.item_id = m.item_id AND p.scrape_date = m.max_date
      ) latest ON latest.item_id = i.id
      ${where}
      ORDER BY latest.scrape_date DESC, i.name ASC
      LIMIT ?
    `, params);
  }

  async getPriceHistory(itemId, days = 7) {
    return this.all(`
      SELECT
        DATE(scrape_date) AS date,
        MIN(min_price) AS min_price,
        AVG(avg_price) AS avg_price,
        AVG(trimmed_avg) AS robust_avg,
        AVG(median_price) AS median_price,
        COUNT(*) AS data_points
      FROM prices
      WHERE item_id = ?
        AND scrape_date >= DATE('now', ?)
        AND is_anomaly = FALSE
      GROUP BY DATE(scrape_date)
      ORDER BY date ASC
    `, [itemId, `-${days} days`]);
  }

  async getReputationStats(days = 7) {
    return this.all(`
      SELECT
        reason,
        COUNT(*) AS count,
        AVG(total_ratings) AS avg_ratings,
        AVG(positive_percentage) AS avg_percentage
      FROM reputation_issues
      WHERE scrape_date >= DATE('now', ?)
      GROUP BY reason
      ORDER BY count DESC
    `, [`-${days} days`]);
  }

  async getScrapeSummary() {
    const latest = await this.get(`
      SELECT *
      FROM scrape_stats
      ORDER BY created_at DESC, id DESC
      LIMIT 1
    `);

    const totals = await this.get(`
      SELECT
        (SELECT COUNT(*) FROM items) AS items_count,
        (SELECT COUNT(*) FROM prices) AS price_rows,
        (SELECT COUNT(*) FROM price_anomalies) AS anomaly_rows,
        (SELECT COUNT(*) FROM reputation_issues) AS reputation_issue_rows
    `);

    return { latest, totals };
  }

  async cleanupOldData(days = 30) {
    const result = await this.run(`
      DELETE FROM prices
      WHERE scrape_date < DATE('now', ?)
    `, [`-${days} days`]);

    return result.changes;
  }

  close() {
    this.db.close();
  }
}

module.exports = new Database();
