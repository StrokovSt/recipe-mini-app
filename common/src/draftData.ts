import type { IngredientGroup, MediaInput, ParsedRecipe, RecipeStep } from "./recipe";

// Значения формы рецепта в черновике. Черновик из распознанного рецепта собирает сервер
// (бот, фоновый импорт), открывает и правит приложение — поэтому формат общий
export interface RecipeDraftValues {
    title: string;
    description: string | null;
    categoryId: string | null;
    ingredients: IngredientGroup[];
    steps: RecipeStep[];
    prepTime: number | null;
    cookTime: number | null;
    servings: number | null;
    calories: number | null;
    protein: number | null;
    fat: number | null;
    carbs: number | null;
    tagIds: string[];
    cover: string | null;
    video: string | null;
    hideSourceVideo?: boolean;
}

// Что лежит в черновике на сервере
export interface RecipeDraftData {
    values: RecipeDraftValues;
    sourceUrl: string;
    // Фото, с которого распознали рецепт. Удаляется вместе с черновиком
    sourceImage?: string | null;
}

// Пустая форма нового рецепта: одна пустая строка ингредиента и один пустой шаг, одна порция
export const EMPTY_DRAFT_VALUES: RecipeDraftValues = {
    title: "",
    description: null,
    categoryId: null,
    ingredients: [{ title: null, items: [{ name: "", amount: null, unit: null }] }],
    steps: [{ text: "", images: [] }],
    prepTime: null,
    cookTime: null,
    servings: 1,
    calories: null,
    protein: null,
    fat: null,
    carbs: null,
    tagIds: [],
    cover: null,
    video: null,
};

// В форме обложка — одна картинка, на сервере это первая картинка в media
export const getCover = (media: MediaInput[]): string | null =>
    media.find((item) => item.type === "image")?.url ?? null;

// Видео у рецепта одно: первое видео в media
export const getVideo = (media: MediaInput[]): string | null =>
    media.find((item) => item.type === "video")?.url ?? null;

// Распознанный ИИ рецепт как значения формы. Если ИИ не нашёл ингредиенты или шаги,
// в форме остаётся пустая строка, как при ручном создании
export const parsedToDraftValues = (data: ParsedRecipe): RecipeDraftValues => ({
    ...EMPTY_DRAFT_VALUES,
    title: data.title,
    description: data.description,
    categoryId: data.categoryId,
    ingredients: data.ingredients.length > 0 ? data.ingredients : EMPTY_DRAFT_VALUES.ingredients,
    steps: data.steps.length > 0 ? data.steps : EMPTY_DRAFT_VALUES.steps,
    prepTime: data.prepTime,
    cookTime: data.cookTime,
    servings: data.servings ?? EMPTY_DRAFT_VALUES.servings,
    calories: data.calories,
    protein: data.protein,
    fat: data.fat,
    carbs: data.carbs,
    tagIds: data.tags,
    cover: getCover(data.media),
    video: getVideo(data.media),
});

export const parsedToDraftData = (data: ParsedRecipe): RecipeDraftData => ({
    values: parsedToDraftValues(data),
    sourceUrl: data.sourceUrl,
    sourceImage: data.sourceImage ?? null,
});
