// Распознаваний в месяц на бесплатном плане. С Kokoro Плюс остаётся только суточный лимит
export const FREE_IMPORTS_PER_MONTH = 10;

// Распознаваний на человека за сутки: каждое стоит денег, а лимит запросов за 15 минут пропускал бы почти тысячу
export const IMPORTS_PER_DAY = 30;

// Распознаваний за сутки на всех: потолок расходов, если кто-то заведёт много аккаунтов. Меняется и без новой версии,
// переменной IMPORTS_PER_DAY_TOTAL на сервере
export const getTotalImportsPerDay = () => Number(process.env.IMPORTS_PER_DAY_TOTAL) || 300;
// С этой доли общего лимита предупреждаем хозяина
export const TOTAL_WARNING_SHARE = 0.8;

// Столько раз подряд прислали не рецепт — распознавание для этого человека на паузе
export const MISSES_BEFORE_PAUSE = 5;
export const PAUSE_MS = 60 * 60 * 1000;
