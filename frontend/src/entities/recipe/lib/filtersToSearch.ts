import type { CollectionFilters } from "../types";

// Фильтры коллекции → параметры адреса главной (?search=…&category=…&tag=…&sort=…). Обратное — в HomePage
export function filtersToSearch(filters: CollectionFilters): URLSearchParams {
    const params = new URLSearchParams();

    if (filters.search) params.set("search", filters.search);
    if (filters.categoryId) params.set("category", filters.categoryId);
    filters.tagIds?.forEach((id) => params.append("tag", id));
    if (filters.sort) params.set("sort", filters.sort);

    return params;
}
