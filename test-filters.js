console.log('🧪 ТЕСТ ФИЛЬТРАЦИИ ЦЕН ДЛЯ METAФORGE');
console.log('='.repeat(50));

const mockAPIResponse = {
  data: [
    { item_id: 'tempest-i-recipe', price: 3300, quantity: 1, user_id: 'user1' },
    { item_id: 'tempest-i-recipe', price: 3400, quantity: 1, user_id: 'user2' },
    { item_id: 'tempest-i-recipe', price: 3200, quantity: 1, user_id: 'user3' },
    { item_id: 'tempest-i-recipe', price: 100, quantity: 1, user_id: 'user-error' },
    { item_id: 'tempest-i-recipe', price: 0, quantity: 1, user_id: 'user-zero' },
    { item_id: 'tempest-i-recipe', price: 1500, quantity: 1, user_id: 'user-low' },
    { item_id: 'wolfpack', price: 400, quantity: 2, user_id: 'user-wolf' },
    { item_id: 'wolfpack', price: 450, quantity: 1, user_id: 'user-wolf2' }
  ]
};

const config = {
  minValidPrice: 1,
  anomalyThreshold: 0.3,
  minListingsForAnalysis: 3
};

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function testFilter(listings) {
  console.log(`📥 Входные данные: ${listings.length} объявлений\n`);

  const nonZero = listings.filter((listing) => listing.price >= config.minValidPrice);
  const zeroCount = listings.length - nonZero.length;
  console.log(`1️⃣  Удалено нулевых/отрицательных цен: ${zeroCount}`);

  const itemsMap = new Map();
  nonZero.forEach((listing) => {
    if (!itemsMap.has(listing.item_id)) itemsMap.set(listing.item_id, []);
    itemsMap.get(listing.item_id).push(listing);
  });
  console.log(`2️⃣  Уникальных товаров: ${itemsMap.size}`);

  let validCount = 0;
  let anomalyCount = 0;

  itemsMap.forEach((itemListings, itemId) => {
    console.log(`\n   🔹 Товар: ${itemId} (${itemListings.length} объявлений)`);

    if (itemListings.length < config.minListingsForAnalysis) {
      console.log('      ⚠️  Слишком мало данных для анализа, берем все');
      validCount += itemListings.length;
      return;
    }

    const itemMedian = median(itemListings.map((listing) => listing.price));
    const threshold = itemMedian * config.anomalyThreshold;

    console.log(`      📊 Медианная цена: ${itemMedian}`);
    console.log(`      🚨 Порог аномалии: ${threshold.toFixed(0)} (${config.anomalyThreshold * 100}% от медианы)`);

    itemListings.forEach((listing) => {
      if (listing.price < threshold) {
        anomalyCount += 1;
        console.log(`         🚨 АНОМАЛИЯ: ${listing.price} (пользователь: ${listing.user_id})`);
      } else {
        validCount += 1;
        console.log(`         ✅ Нормально: ${listing.price}`);
      }
    });
  });

  console.log('\n' + '='.repeat(50));
  console.log('📊 ИТОГОВАЯ СТАТИСТИКА:');
  console.log(`   Всего объявлений: ${listings.length}`);
  console.log(`   Нулевых цен: ${zeroCount}`);
  console.log(`   Валидных цен: ${validCount}`);
  console.log(`   Аномалий: ${anomalyCount}`);

  return {
    total: listings.length,
    zero: zeroCount,
    valid: validCount,
    anomalies: anomalyCount
  };
}

console.log('🎯 Тест 1: Проверка логики фильтрации\n');
testFilter(mockAPIResponse.data);

console.log('\n\n' + '='.repeat(50));
console.log('🎯 Тест 2: Проверка граничных случаев\n');

[
  { item_id: 'edge-item', price: 1, quantity: 1, user_id: 'min-price' },
  { item_id: 'edge-item', price: 1000000, quantity: 1, user_id: 'max-price' },
  { item_id: 'edge-item', price: -10, quantity: 1, user_id: 'negative' },
  { item_id: 'edge-item', price: 0, quantity: 10, user_id: 'zero-many' }
].forEach((item, index) => {
  const isValid = item.price >= config.minValidPrice;
  console.log(`   ${index + 1}. ${item.price} семян: ${isValid ? '✅' : '❌'} ${isValid ? '' : '(пропущено)'}`);
});

console.log('\n✅ Тестирование завершено!');
