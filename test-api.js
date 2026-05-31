const axios = require('axios');
const config = require('./config');

async function testRealAPI() {
  console.log('🌐 ТЕСТ РЕАЛЬНОГО API METAФORGE');
  console.log('='.repeat(50));

  try {
    const url = `${config.metaforge.baseUrl}${config.metaforge.endpoints.listings}`;
    const limit = Math.min(config.metaforge.params.limit, 20);

    console.log(`📡 Быстрый запрос к API (limit=${limit})...`);

    const response = await axios.get(url, {
      params: {
        ...config.metaforge.params,
        limit
      },
      timeout: 10000
    });

    const listings = response.data.data || [];
    console.log(`✅ Успех! Получено: ${listings.length} объявлений`);

    if (listings.length > 0) {
      console.log('\n🔍 Примеры объявлений:');
      listings.slice(0, 3).forEach((item, index) => {
        console.log(`   ${index + 1}. ${item.item?.name || item.item_id}: ${item.price} семян`);
      });
    }

    console.log('\n🎯 API отвечает, можно запускать сбор данных через npm run scrape');
  } catch (error) {
    console.error('❌ Ошибка теста API:', error.message);

    if (error.code === 'ECONNABORTED') {
      console.log('⚠️ Таймаут запроса. Попробуйте уменьшить METAFORGE_LIMIT или проверить соединение');
    }
  }
}

testRealAPI();
