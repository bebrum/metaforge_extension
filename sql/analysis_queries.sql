-- Примеры аналитических SQL-запросов по собранным данным

-- 1. Товары с самой низкой актуальной минимальной ценой
WITH latest AS (
  SELECT item_id, MAX(scrape_date) AS last_scrape
  FROM prices
  GROUP BY item_id
)
SELECT
  i.name,
  i.rarity,
  i.item_type,
  p.min_price,
  ROUND(p.avg_price, 2) AS avg_price,
  ROUND(p.median_price, 2) AS median_price,
  p.total_listings,
  p.scrape_date
FROM prices p
JOIN latest l ON p.item_id = l.item_id AND p.scrape_date = l.last_scrape
JOIN items i ON i.id = p.item_id
ORDER BY p.min_price ASC
LIMIT 20;

-- 2. Динамика минимальной цены конкретного товара по дням
SELECT
  DATE(scrape_date) AS date,
  MIN(min_price) AS min_price,
  ROUND(AVG(avg_price), 2) AS avg_price,
  ROUND(AVG(median_price), 2) AS median_price,
  COUNT(*) AS data_points
FROM prices
WHERE item_id = 'coffee-pot'
GROUP BY DATE(scrape_date)
ORDER BY date;

-- 3. Самые частые причины отбраковки объявлений по репутации
SELECT
  reason,
  COUNT(*) AS issues_count,
  ROUND(AVG(total_ratings), 2) AS avg_ratings,
  ROUND(AVG(positive_percentage), 2) AS avg_positive_percentage
FROM reputation_issues
GROUP BY reason
ORDER BY issues_count DESC;

-- 4. Товары, по которым чаще всего встречались ценовые аномалии
SELECT
  item_name,
  COUNT(*) AS anomalies_count,
  MIN(anomaly_price) AS min_anomaly_price,
  ROUND(AVG(median_price), 2) AS avg_median_price
FROM price_anomalies
GROUP BY item_id, item_name
ORDER BY anomalies_count DESC, min_anomaly_price ASC;

-- 5. Качество и длительность сборов данных
SELECT
  DATE(created_at) AS scrape_day,
  COUNT(*) AS scrapes_count,
  ROUND(AVG(total_listings), 2) AS avg_total_listings,
  ROUND(AVG(items_count), 2) AS avg_items_saved,
  ROUND(AVG(duration_ms) / 1000.0, 2) AS avg_duration_sec
FROM scrape_stats
GROUP BY DATE(created_at)
ORDER BY scrape_day DESC;
