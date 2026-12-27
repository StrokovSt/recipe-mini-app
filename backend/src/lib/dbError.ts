import { Prisma } from "@prisma/client";

// Коды Prisma: https://www.prisma.io/docs/orm/reference/error-reference
const DUPLICATE = "P2002";
const BROKEN_LINK = "P2003";
const NOT_FOUND = "P2025";
// База не отвечает, соединение оборвалось или не дождались свободного
const UNAVAILABLE = ["P1002", "P1008", "P1017", "P2024", "P2028"];

const getCode = (error: unknown) => (error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null);

// Такая запись уже есть: её создал соседний запрос
export const isDuplicate = (error: unknown) => getCode(error) === DUPLICATE;

// Записи, на которую ссылаемся, уже нет: например, категорию удалили, пока сохранялся рецепт
export const isBrokenLink = (error: unknown) => getCode(error) === BROKEN_LINK;

export const isRecordMissing = (error: unknown) => getCode(error) === NOT_FOUND;

// Соединиться не вышло: запрос до базы не дошёл
export const isDbUnreachable = (error: unknown) =>
    error instanceof Prisma.PrismaClientInitializationError || getCode(error) === "P1001";

export const isDbUnavailable = (error: unknown) => isDbUnreachable(error) || UNAVAILABLE.includes(getCode(error) ?? "");

// Соседний запрос успел раньше: создал ту же запись или удалил ту, на которую ссылаемся. Вторая попытка видит уже новые данные
export const retryOnConflict = <T>(action: () => Promise<T>): Promise<T> =>
    action().catch((error) => {
        if (isDuplicate(error) || isBrokenLink(error)) return action();
        throw error;
    });
