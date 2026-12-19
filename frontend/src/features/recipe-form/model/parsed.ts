import { type ParsedRecipe, parsedToDraftValues } from "@recipe/common";

import type { RecipeFormValues } from "./schema";

// Распознанный ИИ рецепт как начальные значения формы. Тот же формат сервер кладёт в черновик из импорта
export const parsedToFormValues = (data: ParsedRecipe): RecipeFormValues => parsedToDraftValues(data);
