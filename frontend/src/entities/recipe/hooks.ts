import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CreateRecipeDto, Recipe } from "@recipe/common";

import { recipeApi } from "./api";
import { filterRecipes } from "./lib/filterRecipes";
import { isTelegramPost } from "./lib/video";
import type { GetRecipesProps } from "./types";

export const RECIPE_KEYS = {
    all: ["recipes"] as const,
    lists: () => [...RECIPE_KEYS.all, "list"] as const,
    list: (filters: GetRecipesProps) =>
        [...RECIPE_KEYS.lists(), filters] as const,
    details: () => [...RECIPE_KEYS.all, "detail"] as const,
    detail: (id: string) => [...RECIPE_KEYS.details(), id] as const,
    categories: () => [...RECIPE_KEYS.all, "categories"] as const,
};

// Ключи списков тегов и категорий: у них есть счётчик рецептов, его нужно обновлять после изменений рецептов
const TAGS_KEY = ["tags"] as const;
const CATEGORIES_KEY = ["categories"] as const;
// Ключ профиля: в нём число рецептов пользователя, оно меняется при добавлении и удалении
const ME_KEY = ["me"] as const;

// Новый, изменённый или удалённый рецепт кладём в загруженные списки сами, ответом сервера, без второго запроса:
// главная сразу открывается со свежим списком и не моргает. update получает список и его фильтры
const updateRecipeLists = (
    queryClient: QueryClient,
    update: (recipes: Recipe[], filters: GetRecipesProps) => Recipe[],
) => {
    for (const [queryKey, recipes] of queryClient.getQueriesData<Recipe[]>({ queryKey: RECIPE_KEYS.lists() })) {
        if (!recipes) continue;
        const filters = (queryKey[2] ?? {}) as GetRecipesProps;
        queryClient.setQueryData(queryKey, update(recipes, filters));
    }
};

// И список, и ранее открытые карточки хранят копии категорий и тегов.
// Обновляем их вместе, не продлевая срок актуальности остальных данных рецепта.
export function updateRecipeReferences(client: QueryClient, update: (recipe: Recipe) => Recipe) {
    for (const key of [RECIPE_KEYS.lists(), RECIPE_KEYS.details()]) {
        for (const [queryKey, data] of client.getQueriesData<Recipe[] | Recipe>({ queryKey: key })) {
            if (!data) continue;
            const state = client.getQueryState(queryKey);
            const next = Array.isArray(data) ? data.map(update) : update(data);
            if (next === data) continue;
            client.setQueryData(queryKey, next, { updatedAt: state?.dataUpdatedAt });
            if (state?.isInvalidated || state?.fetchStatus === "fetching") {
                client.invalidateQueries({ queryKey, exact: true });
            }
        }
    }
}

// Коллекция личная и небольшая: грузим её один раз целиком, а категорию, теги и поиск отбираем здесь же
// (те же условия, что у сервера). Смена фильтров мгновенная: без запроса, без котика и без мелькания сетки
export const recipesQuery = {
    queryKey: RECIPE_KEYS.list({}),
    queryFn: () => recipeApi.getAll({}),
};

export function useRecipes(filters: GetRecipesProps) {
    return useQuery({
        ...recipesQuery,
        select: (recipes) => filterRecipes(recipes, filters),
    });
}

// Рецепт из уже загруженного списка (списки отдают рецепты целиком) и время, когда список получен.
// Список, который ждёт обновления после изменений, не подходит: рецепт в нём мог устареть
const findInLists = (queryClient: QueryClient, id: string) => {
    for (const [queryKey, recipes] of queryClient.getQueriesData<Recipe[]>({ queryKey: RECIPE_KEYS.lists() })) {
        const recipe = recipes?.find((item) => item.id === id);
        const state = queryClient.getQueryState(queryKey);
        if (recipe && state && !state.isInvalidated) return { recipe, updatedAt: state.dataUpdatedAt };
    }
};

export const recipeQuery = (id: string) => ({
    queryKey: RECIPE_KEYS.detail(id),
    queryFn: () => recipeApi.getById(id),
});

export function useRecipe(id: string) {
    const queryClient = useQueryClient();

    return useQuery({
        ...recipeQuery(id),
        enabled: !!id,
        // Рецепт из списка открывается сразу, без запроса и без сети. Его свежесть считается от загрузки списка
        initialData: () => findInLists(queryClient, id)?.recipe,
        initialDataUpdatedAt: () => findInLists(queryClient, id)?.updatedAt,
    });
}

// Ролик поста Telegram, из которого взят рецепт. Адрес файла временный, в рецепте его не храним.
// Сам он не обновляется: новый адрес посреди просмотра начал бы видео сначала. refresh — если старый перестал открываться
export function useTelegramVideo(sourceUrl?: string, isNeeded = true) {
    const enabled = isNeeded && isTelegramPost(sourceUrl);
    const { data, refetch } = useQuery({
        queryKey: ["telegram-video", sourceUrl],
        queryFn: () => recipeApi.getTelegramVideo(sourceUrl!),
        enabled,
        staleTime: 1000 * 60 * 10,
        refetchOnReconnect: false,
    });

    // Выключенный запрос помнит прошлый ответ: ролик, который убрали из рецепта, не показываем
    return { url: (enabled && data) || undefined, refresh: refetch };
}

export function useCreateRecipe() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (recipe: CreateRecipeDto) => recipeApi.create(recipe),
        onSuccess: (recipe) => {
            // Новый рецепт первым, как сортирует сервер, и только в списки, чьим фильтрам он подходит
            updateRecipeLists(queryClient, (recipes, filters) => [...filterRecipes([recipe], filters), ...recipes]);
            queryClient.setQueryData(RECIPE_KEYS.detail(recipe.id), recipe);
            queryClient.invalidateQueries({ queryKey: RECIPE_KEYS.categories() });
            queryClient.invalidateQueries({ queryKey: TAGS_KEY });
            queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
            queryClient.invalidateQueries({ queryKey: ME_KEY });
        },
    });
}

export function useUpdateRecipe() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, ...data }: Partial<CreateRecipeDto> & { id: string }) =>
            recipeApi.update(id, data),
        onSuccess: (recipe, { id }) => {
            // Рецепт меняем на месте. Если он больше не подходит фильтрам списка — убираем из него
            updateRecipeLists(queryClient, (recipes, filters) =>
                recipes.flatMap((item) => (item.id === id ? filterRecipes([recipe], filters) : [item])),
            );
            queryClient.setQueryData(RECIPE_KEYS.detail(id), recipe);
            // Фильтр мог начать подходить рецепту: такие списки обновятся при следующем открытии
            queryClient.invalidateQueries({ queryKey: RECIPE_KEYS.lists(), refetchType: "none" });
            queryClient.invalidateQueries({ queryKey: TAGS_KEY });
            queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
        },
    });
}

export function useDeleteRecipe() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => recipeApi.delete(id),
        onSuccess: (_, id) => {
            updateRecipeLists(queryClient, (recipes) => recipes.filter((recipe) => recipe.id !== id));
            queryClient.invalidateQueries({ queryKey: TAGS_KEY });
            queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
            queryClient.invalidateQueries({ queryKey: ME_KEY });
        },
    });
}

// Ссылка «Поделиться»: страница появилась — кладём её в рецепт и списки, второе нажатие уже без запроса
export function useShareRecipe() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => recipeApi.share(id),
        onSuccess: ({ telegraphUrl }, id) => {
            const withUrl = (recipe: Recipe) => (recipe.id === id ? { ...recipe, telegraphUrl } : recipe);

            updateRecipeLists(queryClient, (recipes) => recipes.map(withUrl));
            queryClient.setQueryData<Recipe>(RECIPE_KEYS.detail(id), (recipe) => recipe && withUrl(recipe));
        },
    });
}

export function useUploadMedia() {
    return useMutation({
        mutationKey: ["recipe", "uploadMedia"],
        mutationFn: (file: File) => recipeApi.uploadMedia(file),
    });
}
