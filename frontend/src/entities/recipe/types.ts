export interface GetRecipesProps {
    categoryId?: string;
    search?: string;
    tagIds?: string[];
}

// Порядок рецептов в коллекции. Без него сначала недавние
export type RecipeSort = 'time' | 'name';

// Что выбрано в коллекции: по этому рецепты отбирают и сортируют, это же хранится в адресе главной
export interface CollectionFilters extends GetRecipesProps {
    sort?: RecipeSort;
}
