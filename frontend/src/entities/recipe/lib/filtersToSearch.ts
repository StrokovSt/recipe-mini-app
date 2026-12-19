import type { GetRecipesProps } from "../types";

// Фильтры коллекции → параметры адреса главной (?search=…&category=…&tag=…). Обратное — в HomePage
export function filtersToSearch(filters: GetRecipesProps): URLSearchParams {
    const params = new URLSearchParams();

    if (filters.search) params.set("search", filters.search);
    if (filters.categoryId) params.set("category", filters.categoryId);
    filters.tagIds?.forEach((id) => params.append("tag", id));

    return params;
}
