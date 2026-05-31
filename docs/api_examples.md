# Примеры API

После запуска сервера:

```bash
npm start
```

Проверка состояния:

```bash
curl http://localhost:3000/api/health
```

Список товаров с актуальными ценами:

```bash
curl "http://localhost:3000/api/items?limit=10"
```

История цен по товару:

```bash
curl "http://localhost:3000/api/prices/coffee-pot?days=30"
```

Данные для графика:

```bash
curl "http://localhost:3000/api/graph/coffee-pot?days=7"
```

Статистика проблем с репутацией:

```bash
curl "http://localhost:3000/api/stats/reputation?days=30"
```

Ручной запуск сбора данных:

```bash
curl -X POST http://localhost:3000/api/scrape/now
```
