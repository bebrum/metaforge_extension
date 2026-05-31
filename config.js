function numberFromEnv(name, defaultValue) {
  const value = process.env[name];
  if (value === undefined || value === '') return defaultValue;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

function boolFromEnv(name, defaultValue) {
  const value = process.env[name];
  if (value === undefined || value === '') return defaultValue;
  return value.toLowerCase() === 'true';
}

module.exports = {
  server: {
    port: numberFromEnv('PORT', 3000),
    host: process.env.HOST || 'localhost'
  },

  metaforge: {
    baseUrl: process.env.METAFORGE_BASE_URL || 'https://metaforge.app/api/arc-raiders',
    endpoints: {
      listings: '/trade/listings'
    },
    params: {
      limit: numberFromEnv('METAFORGE_LIMIT', 80),
      trade_type: process.env.TRADE_TYPE || 'seed',
      listing_type: process.env.LISTING_TYPE || 'sell',
      sortBy: 'created_at',
      sortOrder: 'desc'
    },
    requestTimeoutMs: numberFromEnv('REQUEST_TIMEOUT_MS', 30000),
    delayBetweenPagesMs: numberFromEnv('REQUEST_DELAY_MS', 1500)
  },

  // По умолчанию сервер не долбит API при старте: сбор можно запустить руками.
  schedule: process.env.SCRAPE_CRON || '0 * * * *',
  enableCron: boolFromEnv('ENABLE_CRON', false),
  scrapeOnStart: boolFromEnv('SCRAPE_ON_START', false),

  database: {
    filename: process.env.DB_PATH || './data/metaforge_sample.db',
    historyDays: numberFromEnv('HISTORY_DAYS', 30)
  },

  priceFilters: {
    minValidPrice: numberFromEnv('MIN_VALID_PRICE', 5),
    anomalyThreshold: numberFromEnv('ANOMALY_THRESHOLD', 0.1),
    suspiciousThreshold: numberFromEnv('SUSPICIOUS_THRESHOLD', 0.5),
    minListingsForAnalysis: numberFromEnv('MIN_LISTINGS_FOR_ANALYSIS', 3),
    anomalyAction: process.env.ANOMALY_ACTION || 'skip'
  },

  reputationFilters: {
    minTotalRatings: numberFromEnv('MIN_TOTAL_RATINGS', 10),
    minPositivePercentage: numberFromEnv('MIN_POSITIVE_PERCENTAGE', 95),
    requireReputation: boolFromEnv('REQUIRE_REPUTATION', true)
  },

  logAnomalies: boolFromEnv('LOG_ANOMALIES', true),
  logReputationIssues: boolFromEnv('LOG_REPUTATION_ISSUES', true)
};
