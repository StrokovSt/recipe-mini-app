import { useFormContext, useWatch } from "react-hook-form";

import { dropEmptyRows, type RecipeFormValues } from "./schema";
import type { FormSectionId } from "./types";

// Разделы формы: что уже заполнено и где ошибка
export const useSections = () => {
    const { control, formState: { errors } } = useFormContext<RecipeFormValues>();
    const [groups, rows] = useWatch({ control, name: ["ingredients", "steps"] });
    const { ingredients, steps } = dropEmptyRows({ ingredients: groups, steps: rows });

    return {
        products: ingredients.reduce((count, group) => count + group.items.length, 0),
        steps: steps.length,
        photos: steps.reduce((count, step) => count + step.images.length, 0),
        // В «Основном» все поля, кроме ингредиентов и шагов: название, время, порции, КБЖУ
        hasError: (id: FormSectionId) => id === "main"
            ? Object.keys(errors).some(key => key !== "ingredients" && key !== "steps")
            : !!errors[id],
    };
};
