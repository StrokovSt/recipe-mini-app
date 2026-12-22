import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Tag } from "@recipe/common";

import { updateRecipeReferences } from "@/entities/recipe";

import { tagApi } from "./api";

export const TAG_KEYS = {
    all: ["tags"] as const,
    lists: () => [...TAG_KEYS.all, "list"] as const,
};

export const tagsQuery = {
    queryKey: TAG_KEYS.lists(),
    queryFn: tagApi.getAll,
};

export function useTags() {
    return useQuery(tagsQuery);
}

export function useCreateTag() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (name: string) => tagApi.create(name),
        // Ждём свежий список: котик или кнопка заняты, пока новый тег не появится в нём
        onSuccess: () => queryClient.invalidateQueries({ queryKey: TAG_KEYS.lists() }),
    });
}

export function useRenameTag() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, name }: { id: string; name: string }) => tagApi.rename(id, name),
        onSuccess: (_, { id, name }) => {
            updateRecipeReferences(queryClient, recipe => {
                if (!recipe.tags.some(item => item.tagId === id)) return recipe;
                const tags = recipe.tags.map(item => item.tagId === id
                    ? { ...item, tag: { ...item.tag, name } }
                    : item);
                return { ...recipe, tags };
            });
            return queryClient.invalidateQueries({ queryKey: TAG_KEYS.lists() });
        },
    });
}

export function useDeleteTag() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => tagApi.delete(id),
        onSuccess: (_, id) => {
            updateRecipeReferences(queryClient, recipe => {
                const tags = recipe.tags.filter(item => item.tagId !== id);
                return tags.length === recipe.tags.length ? recipe : { ...recipe, tags };
            });
            queryClient.setQueryData<Tag[]>(TAG_KEYS.lists(), (tags) => tags?.filter((tag) => tag.id !== id));
            queryClient.invalidateQueries({ queryKey: TAG_KEYS.lists() });
        },
    });
}
