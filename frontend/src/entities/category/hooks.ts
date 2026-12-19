import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Category } from "@recipe/common";

import { RECIPE_KEYS, updateRecipeReferences } from "@/entities/recipe";

import { categoryApi } from "./api";

export const CATEGORY_KEYS = {
    all: ["categories"] as const,
    lists: () => [...CATEGORY_KEYS.all, "list"] as const,
};

export const categoriesQuery = {
    queryKey: CATEGORY_KEYS.lists(),
    queryFn: categoryApi.getAll,
};

export function useCategories() {
    return useQuery(categoriesQuery);
}

export function useCreateCategory() {
    const queryClient = useQueryClient();

    return useMutation({mutationFn: ({name, iconName}: {
            name: string;
            iconName: string;
        }) => categoryApi.create(name, iconName),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: CATEGORY_KEYS.lists(),
            });
        },
    });
}

export function useUpdateCategory() {
    const queryClient = useQueryClient();

    return useMutation({mutationFn: ({id,...data}: {
            id: string;
            name?: string;
            iconName?: string;
        }) => categoryApi.update(id, data),

        onSuccess: (_, { id, ...changes }) => {
            updateRecipeReferences(queryClient, recipe => recipe.categoryId === id
                ? { ...recipe, category: { ...recipe.category, ...changes } }
                : recipe);
            queryClient.invalidateQueries({ queryKey: CATEGORY_KEYS.lists() });
        },
    });
}

export function useDeleteCategory() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => categoryApi.delete(id),
        onSuccess: (_, id) => {
            const categories = queryClient.getQueryData<Category[]>(CATEGORY_KEYS.lists());
            const fallback = categories?.find(category => category.isDefault);
            if (fallback) {
                updateRecipeReferences(queryClient, recipe => recipe.categoryId === id
                    ? { ...recipe, categoryId: fallback.id, category: fallback }
                    : recipe);
            } else {
                queryClient.invalidateQueries({ queryKey: RECIPE_KEYS.all });
            }
            queryClient.invalidateQueries({ queryKey: CATEGORY_KEYS.lists() });
        },
    });
}
