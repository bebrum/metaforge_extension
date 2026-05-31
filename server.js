const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const config = require('./config');
const db = require('./database');
const MetaForgeScraper = require('./scraper');

const app = express();
const scraper = new MetaForgeScraper();

app.use(cors());
app.use(express.json());

function parsePositiveInt(value, defaultValue, maxValue = 365) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return defaultValue;
  return Math.min(parsed, maxValue);
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    version: '1.0.0',
    database: config.database.filename
  });
});

app.get('/api/items', async (req, res) => {
  try {
    const search = req.query.search || '';
    const limit = parsePositiveInt(req.query.limit, 50, 200);
    const items = await db.getItems(search, limit);

    res.json({
      count: items.length,
      items
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/prices/:itemId', async (req, res) => {
  try {
    const { itemId } = req.params;
    const days = parsePositiveInt(req.query.days, 7, 365);
    const history = await db.getPriceHistory(itemId, days);

    res.json({
      item_id: itemId,
      days,
      current_price: history.length > 0 ? history[history.length - 1].min_price : 0,
      history
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/graph/:itemId', async (req, res) => {
  try {
    const { itemId } = req.params;
    const days = parsePositiveInt(req.query.days, 7, 30);
    const priceData = await db.getPriceHistory(itemId, days);

    if (!priceData || priceData.length === 0) {
      return res.json({
        item_id: itemId,
        prices: generateStableDemoPrices(itemId),
        current_price: 0,
        min_7d: 0,
        max_7d: 0,
        is_demo: true,
        message: 'Нет исторических данных'
      });
    }

    const prices = priceData.map((day) => day.min_price || day.avg_price || 0);
    const finalPrices = padPrices(prices, days);

    res.json({
      item_id: itemId,
      prices: finalPrices,
      current_price: finalPrices[finalPrices.length - 1] || 0,
      min_7d: Math.min(...finalPrices),
      max_7d: Math.max(...finalPrices),
      history_days: priceData.length,
      is_demo: false,
      last_update: new Date().toISOString(),
      real_data_points: prices.length
    });
  } catch (error) {
    res.status(500).json({
      item_id: req.params.itemId,
      error: error.message
    });
  }
});

app.get('/api/stats/reputation', async (req, res) => {
  try {
    const days = parsePositiveInt(req.query.days, 7, 365);
    const stats = await db.getReputationStats(days);
    const totalIssues = stats.reduce((sum, row) => sum + row.count, 0);

    res.json({
      days,
      total_issues: totalIssues,
      by_reason: stats,
      filters: config.reputationFilters
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/stats/summary', async (req, res) => {
  try {
    const summary = await db.getScrapeSummary();
    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/scrape/now', async (req, res) => {
  try {
    console.log('🔄 Ручной запуск сбора данных...');
    const result = await scraper.scrapeAllListings();

    res.json({
      success: true,
      message: 'Сбор данных завершен',
      result,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

function generateStableDemoPrices(itemId) {
  let seed = itemId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  let current = 300 + (seed % 2700);
  const prices = [current];

  for (let i = 0; i < 6; i += 1) {
    seed = (seed * 9301 + 49297) % 233280;
    const random = seed / 233280;
    const changePercent = (random - 0.5) * 0.15;
    current = Math.max(50, Math.round(current * (1 + changePercent)));
    prices.push(current);
  }

  return prices;
}

function padPrices(prices, targetLength) {
  if (prices.length >= targetLength) return prices;
  if (prices.length === 0) return generateStableDemoPrices('default');

  const padded = [...prices];
  const lastPrice = prices[prices.length - 1];

  while (padded.length < targetLength) padded.push(lastPrice);
  return padded;
}

function startServer() {
  const PORT = config.server.port;

  app.listen(PORT, () => {
    console.log(`🚀 Сервер запущен: http://${config.server.host}:${PORT}`);
    console.log(`📊 API: http://${config.server.host}:${PORT}/api`);
    console.log(`💾 База данных: ${config.database.filename}`);

    if (config.scrapeOnStart) {
      setTimeout(async () => {
        try {
          console.log('\n🔧 Первоначальный сбор данных...');
          await scraper.scrapeAllListings();
          console.log('✅ Первоначальный сбор завершен\n');
        } catch (error) {
          console.error('❌ Ошибка первоначального сбора:', error.message);
        }
      }, 2000);
    }

    if (config.enableCron) {
      console.log(`⏰ Автосбор включен, cron: ${config.schedule}`);
      cron.schedule(config.schedule, async () => {
        console.log(`\n⏰ [${new Date().toLocaleTimeString()}] Автоматический сбор...`);
        try {
          await scraper.scrapeAllListings();
        } catch (error) {
          console.error('❌ Ошибка автоматического сбора:', error.message);
        }
      });
    } else {
      console.log('⏸️ Автосбор выключен. Для запуска используйте POST /api/scrape/now или npm run scrape');
    }
  });
}

process.on('SIGINT', () => {
  console.log('\n🛑 Остановка сервера...');
  db.close();
  process.exit(0);
});

if (require.main === module) {
  startServer();
}

module.exports = app;
