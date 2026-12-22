import type { CollectionFilters } from '@/entities/recipe/types';

// Совпадают ли фильтры и сортировка (порядок тегов не важен)
export const isSameFilters = (a: CollectionFilters, b: CollectionFilters) => {
    const aTagIds = a.tagIds ?? [];
    const bTagIds = b.tagIds ?? [];

    return (
        (a.search ?? '') === (b.search ?? '') &&
        a.categoryId === b.categoryId &&
        a.sort === b.sort &&
        aTagIds.length === bTagIds.length &&
        aTagIds.every((id) => bTagIds.includes(id))
    );
};
