# MetaForge Price Tracker

Небольшой backend/data-проект для сбора и анализа цен с MetaForge Marketplace(Arc Raiders) и упрощения торговли на сайте. Проект собирает объявления через API, фильтрует подозрительные цены и продавцов с плохой/неполной репутацией, агрегирует данные по товарам и сохраняет историю в SQLite.

## Что внутри

- `server.js` — Express API для просмотра товаров, истории цен и статистики.
- `scraper.js` — сборщик объявлений с пагинацией и паузами между запросами.
- `database.js` — работа с SQLite: создание таблиц, сохранение цен, получение истории.
- `config.js` — настройки API, фильтров, базы и расписания.
- `sql/schema.sql` — структура базы данных.
- `sql/analysis_queries.sql` — примеры аналитических SQL-запросов.
- `docs/data_dictionary.md` — описание таблиц и полей.
- `data/metaforge_sample.db` — небольшая sample-база для демонстрации без обращения к внешнему API.

## Стек

- Node.js
- Express
- SQLite
- Axios
- node-cron

## Быстрый запуск

```bash
npm install
npm start
```

По умолчанию сервер использует sample-базу:

```text
./data/metaforge_sample.db
```

После запуска доступны endpoints:

```text
GET  /api/health
GET  /api/items?limit=20
GET  /api/prices/:itemId?days=30
GET  /api/graph/:itemId?days=7
GET  /api/stats/reputation?days=30
GET  /api/stats/summary
POST /api/scrape/now
```

Пример:

```bash
curl "http://localhost:3000/api/items?limit=10"
```

## Запуск сбора данных

Разовый сбор:

```bash
npm run scrape
```

Или через API:

```bash
curl -X POST http://localhost:3000/api/scrape/now
```

Чтобы писать в отдельную рабочую базу, можно указать переменную окружения:

```bash
DB_PATH=./data/metaforge.db npm run scrape
```

Автоматический сбор по cron выключен по умолчанию, чтобы при обычном запуске проект не обращался к внешнему API без необходимости. Включить можно так:

```bash
ENABLE_CRON=true npm start
```

Расписание по умолчанию — раз в час:

```text
0 * * * *
```

## Логика обработки данных

1. Скрипт постранично получает объявления из API MetaForge.
2. Отбрасывает объявления с ценой ниже минимального порога.
3. Проверяет репутацию продавца: минимальное количество отзывов и минимальный процент положительных оценок.
4. Для каждого товара считает медиану цены.
5. Слишком низкие цены относительно медианы отправляет в журнал аномалий.
6. По валидным объявлениям сохраняет агрегаты: минимальную цену, среднюю, медиану, количество объявлений.

## Полезные команды

```bash
npm run test:filters   # локальный тест логики фильтрации на mock-данных
npm run test:api       # короткая проверка доступности внешнего API
npm run check          # синтаксическая проверка основных JS-файлов
```


SQL-примеры лежат в `sql/analysis_queries.sql`, пример результата — в `sample_output.txt`.
