// Случайный id в том же виде, что у базы (cuid): буква «c» и дальше буквы и цифры.
// crypto.randomUUID не подходит: по http в локальной сети (проверка с телефона) его нет
export const createId = () =>
    "c" + Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, "0")).join("");
