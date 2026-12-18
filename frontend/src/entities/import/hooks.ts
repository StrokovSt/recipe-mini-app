import { useQuery } from "@tanstack/react-query";

import { importApi } from "./api";

export const IMPORT_KEYS = {
    all: ["imports"] as const,
    lists: () => [...IMPORT_KEYS.all, "list"] as const,
};

// Пока что-то распознаётся, список обновляется сам: так после перезагрузки страницы видно, что импорт закончился
const POLL_INTERVAL = 4000;

// Импорты, которые приложение ещё не забрало: идут, готовы или с ошибкой. Живут на сервере, переживают перезагрузку
export function useImports({ enabled = true } = {}) {
    return useQuery({
        queryKey: IMPORT_KEYS.lists(),
        queryFn: importApi.getAll,
        enabled,
        refetchInterval: (query) => (query.state.data?.some((item) => item.status === "pending") ? POLL_INTERVAL : false),
    });
}
