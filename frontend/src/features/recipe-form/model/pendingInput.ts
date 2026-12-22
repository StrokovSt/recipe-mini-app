import { createContext, useContext } from "react";

// Введённое, но ещё не добавленное в форму: функции, которые это добавят.
// Форма вызывает их перед сохранением, сменой раздела и выходом, чтобы набранная строка не пропала
export type PendingInput = Set<() => void>;

export const PendingInputContext = createContext<PendingInput>(new Set());

export const usePendingInput = () => useContext(PendingInputContext);

// Каждую зовём один раз: сохранение с ошибкой следом меняет раздел и заберёт строку снова
export const flushPending = (pending: PendingInput) =>
    [...pending].forEach((flush) => {
        pending.delete(flush);
        flush();
    });
