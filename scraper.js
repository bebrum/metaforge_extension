const axios = require('axios');
const db = require('./database');
const config = require('./config');

class MetaForgeScraper {
  constructor() {
    this.baseUrl = config.metaforge.baseUrl;
    this.params = config.metaforge.params;
    this.scrapeStartTime = null;
    this.anomaliesForDB = [];
    this.reputationIssuesForDB = [];
  }

  async scrapeAllListings() {
    this.scrapeStartTime = Date.now();
    this.anomaliesForDB = [];
    this.reputationIssuesForDB = [];

    console.log(`🚀 [${new Date().toLocaleTimeString()}] Начинаем сбор данных...`);
    console.log('🎯 Фильтры: цены + репутация пользователей');

    const allListings = await this.scrapeAllPages();

    if (allListings.length === 0) {
      console.log('⚠️ Не удалось собрать данные');
      return this.emptyResult();
    }

    console.log(`📥 Всего собрано: ${allListings.length} объявлений`);

    const filtered = this.filterListings(allListings);

    console.log('\n📊 РЕЗУЛЬТАТЫ ФИЛЬТРАЦИИ:');
    console.log(`✅ Валидных: ${filtered.valid.length}`);
    console.log(`❌ Нулевых/слишком маленьких цен: ${filtered.zeroPrices.length}`);
    console.log(`🚨 Ценовых аномалий: ${filtered.anomalies.length}`);
    console.log(`👤 Проблем с репутацией: ${filtered.reputationIssues.length}`);

    const result = await this.processListings(filtered.valid);

    await db.saveScrapeStats({
      totalListings: allListings.length,
      itemsCount: result.items,
      pricesCount: result.prices,
      anomaliesCount: filtered.anomalies.length,
      reputationIssuesCount: filtered.reputationIssues.length,
      zeroPricesCount: filtered.zeroPrices.length,
      durationMs: Date.now() - this.scrapeStartTime
    });

    console.log(`\n✨ Сбор завершен за ${Date.now() - this.scrapeStartTime}мс`);

    return {
      ...result,
      totalListings: allListings.length,
      anomalies: filtered.anomalies.length,
      reputationIssues: filtered.reputationIssues.length,
      zeroPrices: filtered.zeroPrices.length
    };
  }

  async scrapeAllPages() {
    const allListings = [];
    let page = 1;
    let hasMorePages = true;
    let totalPages = null;

    while (hasMorePages) {
      try {
        console.log(`📄 Страница ${page}...`);

        const response = await axios.get(
          `${this.baseUrl}${config.metaforge.endpoints.listings}`,
          {
            params: { ...this.params, page },
            headers: { 'User-Agent': 'MetaForge-Price-Tracker/1.0' },
            timeout: config.metaforge.requestTimeoutMs
          }
        );

        const data = response.data;

        if (!data.data || data.data.length === 0) {
          console.log('➡️ На странице нет данных, завершаем');
          break;
        }

        allListings.push(...data.data);
        console.log(`   ✅ Получено: ${data.data.length} объявлений`);

        if (data.pagination) {
          totalPages = data.pagination.totalPages || totalPages;
          hasMorePages = Boolean(data.pagination.hasNextPage);
          console.log(`   📊 Пагинация: страница ${data.pagination.page} из ${totalPages || '?'}`);
        } else {
          hasMorePages = data.data.length >= this.params.limit;
        }

        page += 1;
        await this.sleep(config.metaforge.delayBetweenPagesMs);
      } catch (error) {
        console.error(`❌ Ошибка на странице ${page}:`, error.message);

        if (error.response?.status === 429) {
          console.log('⏳ Слишком много запросов, ждем 10 секунд...');
          await this.sleep(10000);
        }

        hasMorePages = false;
      }
    }

    return allListings;
  }

  filterListings(listings) {
    const valid = [];
    const anomalies = [];
    const zeroPrices = [];
    const reputationIssues = [];
    const itemsMap = new Map();

    console.log(`🔍 Начинаем фильтрацию ${listings.length} объявлений...`);

    for (const listing of listings) {
      const itemId = listing.item_id || listing.item?.id;
      if (!itemId) continue;

      if (config.reputationFilters.requireReputation) {
        const reputationCheck = this.checkReputation(listing);
        if (!reputationCheck.isValid) {
          reputationIssues.push({
            ...reputationCheck,
            itemId,
            itemName: listing.item?.name || itemId,
            price: listing.price,
            userId: listing.user_id
          });
          continue;
        }
      }

      if (listing.price < config.priceFilters.minValidPrice) {
        zeroPrices.push({
          itemId,
          price: listing.price,
          itemName: listing.item?.name || itemId,
          userId: listing.user_id
        });
        continue;
      }

      if (!itemsMap.has(itemId)) itemsMap.set(itemId, []);
      itemsMap.get(itemId).push(listing);
    }

    console.log(`📊 После первичной фильтрации: ${Array.from(itemsMap.values()).flat().length} объявлений`);

    for (const [itemId, itemListings] of itemsMap) {
      if (itemListings.length < config.priceFilters.minListingsForAnalysis) {
        valid.push(...itemListings);
        continue;
      }

      const analysis = this.analyzePrices(itemId, itemListings);
      valid.push(...analysis.valid);
      anomalies.push(...analysis.anomalies);
    }

    this.logFilteringResults(zeroPrices, anomalies, reputationIssues);

    return { valid, anomalies, zeroPrices, reputationIssues };
  }

  checkReputation(listing) {
    const reputation = listing.user_reputation;

    if (!reputation) {
      return {
        isValid: false,
        reason: 'Нет данных о репутации',
        totalRatings: 0,
        positivePercentage: 0
      };
    }

    const totalRatings = reputation.total_ratings || 0;
    const positivePercentage = reputation.positive_percentage || 0;

    if (totalRatings < config.reputationFilters.minTotalRatings) {
      return {
        isValid: false,
        reason: `Слишком мало отзывов: ${totalRatings} < ${config.reputationFilters.minTotalRatings}`,
        totalRatings,
        positivePercentage
      };
    }

    if (positivePercentage < config.reputationFilters.minPositivePercentage) {
      return {
        isValid: false,
        reason: `Низкий процент положительных: ${positivePercentage}% < ${config.reputationFilters.minPositivePercentage}%`,
        totalRatings,
        positivePercentage
      };
    }

    return {
      isValid: true,
      reason: 'OK',
      totalRatings,
      positivePercentage
    };
  }

  analyzePrices(itemId, listings) {
    const prices = listings.map((listing) => listing.price).filter(Number.isFinite);
    const median = this.getMedian(prices);
    const anomalyThreshold = median * config.priceFilters.anomalyThreshold;

    const valid = [];
    const anomalies = [];

    for (const listing of listings) {
      if (listing.price < anomalyThreshold) {
        anomalies.push({
          itemId,
          itemName: listing.item?.name || itemId,
          price: listing.price,
          medianPrice: median,
          threshold: anomalyThreshold,
          userId: listing.user_id,
          reason: `Цена ниже ${config.priceFilters.anomalyThreshold * 100}% от медианной`
        });
      } else {
        valid.push(listing);
      }
    }

    return { valid, anomalies };
  }

  getMedian(values) {
    if (values.length === 0) return 0;

    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);

    if (sorted.length % 2 === 0) {
      return (sorted[middle - 1] + sorted[middle]) / 2;
    }

    return sorted[middle];
  }

  getAverage(values) {
    if (values.length === 0) return 0;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  getStandardDeviation(values) {
    if (values.length <= 1) return 0;

    const avg = this.getAverage(values);
    const variance = this.getAverage(values.map((value) => (value - avg) ** 2));
    return Math.sqrt(variance);
  }

  logFilteringResults(zeroPrices, anomalies, reputationIssues) {
    if (config.logAnomalies && zeroPrices.length > 0) {
      console.log(`\n❌ НУЛЕВЫЕ/СЛИШКОМ МАЛЕНЬКИЕ ЦЕНЫ (${zeroPrices.length}):`);
      zeroPrices.slice(0, 3).forEach((price, index) => {
        console.log(`  ${index + 1}. ${price.itemName}: ${price.price} семян (user: ${price.userId})`);
      });
      if (zeroPrices.length > 3) console.log(`  ... и еще ${zeroPrices.length - 3}`);
    }

    if (config.logAnomalies && anomalies.length > 0) {
      console.log(`\n🚨 ЦЕНОВЫЕ АНОМАЛИИ (${anomalies.length}):`);
      anomalies.slice(0, 3).forEach((anomaly, index) => {
        console.log(`  ${index + 1}. ${anomaly.itemName}: ${anomaly.price} семян (медиана: ${anomaly.medianPrice})`);
      });
      if (anomalies.length > 3) console.log(`  ... и еще ${anomalies.length - 3}`);
    }

    if (config.logReputationIssues && reputationIssues.length > 0) {
      console.log(`\n👤 ПРОБЛЕМЫ С РЕПУТАЦИЕЙ (${reputationIssues.length}):`);

      const reasons = {};
      reputationIssues.forEach((issue) => {
        reasons[issue.reason] = (reasons[issue.reason] || 0) + 1;
      });

      Object.entries(reasons).forEach(([reason, count], index) => {
        console.log(`  ${index + 1}. ${reason}: ${count} объявлений`);
      });
    }

    this.anomaliesForDB = anomalies;
    this.reputationIssuesForDB = reputationIssues;
  }

  async processListings(listings) {
    console.log('\n💾 Сохраняем данные в базу...');

    const itemsMap = new Map();

    for (const listing of listings) {
      const itemId = listing.item_id || listing.item?.id;
      if (!itemId) continue;

      if (!itemsMap.has(itemId)) {
        itemsMap.set(itemId, {
          item: listing.item || { id: itemId, name: itemId },
          prices: [],
          quantities: 0,
          listingsCount: 0,
          reliableUsers: new Set()
        });
      }

      const data = itemsMap.get(itemId);
      data.prices.push(listing.price);
      data.quantities += listing.quantity || 1;
      data.listingsCount += 1;
      if (listing.user_id) data.reliableUsers.add(listing.user_id);
    }

    console.log(`📊 Уникальных товаров: ${itemsMap.size}`);

    let savedItems = 0;
    let savedPrices = 0;

    for (const [itemId, data] of itemsMap) {
      try {
        await db.saveItem(data.item);

        const prices = data.prices;
        const min = Math.min(...prices);
        const avg = this.getAverage(prices);
        const median = this.getMedian(prices);
        const priceStd = this.getStandardDeviation(prices);

        await db.savePrice(itemId, {
          price: min,
          quantity: data.quantities,
          min_price: min,
          avg_price: avg,
          median_price: median,
          price_std: priceStd,
          trimmed_avg: avg,
          total_listings: data.listingsCount,
          reliable_users_count: data.reliableUsers.size
        });

        savedItems += 1;
        savedPrices += 1;
      } catch (error) {
        console.error(`❌ Ошибка товара ${itemId}:`, error.message);
      }
    }

    if (this.anomaliesForDB.length > 0) {
      console.log(`💾 Сохраняем ${this.anomaliesForDB.length} аномалий...`);
      for (const anomaly of this.anomaliesForDB) {
        await db.saveAnomaly(anomaly);
      }
    }

    if (this.reputationIssuesForDB.length > 0) {
      console.log(`💾 Сохраняем ${this.reputationIssuesForDB.length} проблем с репутацией...`);
      for (const issue of this.reputationIssuesForDB) {
        await db.saveReputationIssue({
          item_id: issue.itemId,
          item_name: issue.itemName,
          price: issue.price,
          user_id: issue.userId,
          total_ratings: issue.totalRatings,
          positive_percentage: issue.positivePercentage,
          reason: issue.reason
        });
      }
    }

    const deleted = await db.cleanupOldData(config.database.historyDays);
    if (deleted > 0) console.log(`🗑️  Удалено ${deleted} старых записей`);

    console.log(`✅ Сохранено: ${savedItems} товаров, ${savedPrices} записей цен`);
    return { items: savedItems, prices: savedPrices };
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  emptyResult() {
    return {
      items: 0,
      prices: 0,
      totalListings: 0,
      anomalies: 0,
      reputationIssues: 0,
      zeroPrices: 0
    };
  }
}

if (require.main === module) {
  const scraper = new MetaForgeScraper();

  scraper.scrapeAllListings()
    .then((result) => {
      console.log('\nГотово:', result);
      db.close();
    })
    .catch((error) => {
      console.error('Сбор завершился ошибкой:', error.message);
      db.close();
      process.exit(1);
    });
}

module.exports = MetaForgeScraper;
