import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";

import { buildRoute } from "@/app/router/routes";
import { useRecipe, useUpdateRecipe } from "@/entities/recipe";
import { EMPTY_FORM_VALUES, getCover, getVideo, RecipeForm, type RecipeFormValues, type SubmitCallbacks, toMedia } from "@/features/recipe-form";
import { ApiError } from "@/shared/api";
import { useGoBack } from "@/shared/lib/hooks";
import { PAGE_LOADER, useLoader } from "@/shared/ui/GlobalLoader";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { BookNotFound, BookPage } from "@/widgets/BookPage";

const EditRecipePage = () => {
    const { id } = useParams<{ id: string }>();
    // Правят со страницы рецепта: после сохранения возвращаемся на неё же, а не открываем вторую поверх формы
    const goBack = useGoBack(buildRoute.recipe(id!));
    const { t } = useTranslation("recipeForm");

    const { data: recipe, isLoading, error, isFetching, refetch } = useRecipe(id!);
    // Страница без данных пуста: котик сразу, без обычной задержки, иначе видна голая шапка
    useLoader(isLoading || (!recipe && isFetching), PAGE_LOADER);
    const { mutate: updateRecipe, isPending } = useUpdateRecipe();

    if (isLoading) return null;
    // 404 — рецепта нет. Другая ошибка или нет сети — рецепт есть, но не загрузился
    if (!recipe) {
        return (
            <BookPage title={t("form.editTitle")}>
                {error instanceof ApiError && error.status === 404 ? (
                    <BookNotFound kind="recipe" />
                ) : (
                    <LoadErrorMessage error={error} onRetry={() => refetch()} />
                )}
            </BookPage>
        );
    }

    const handleSubmit = (values: RecipeFormValues, { leave, onError }: SubmitCallbacks) => {
        updateRecipe(
            {
                id: recipe.id,
                title: values.title,
                description: values.description?.trim() || null,
                categoryId: values.categoryId,
                ingredients: values.ingredients,
                steps: values.steps,
                prepTime: values.prepTime ?? null,
                cookTime: values.cookTime ?? null,
                servings: values.servings ?? null,
                calories: values.calories ?? null,
                protein: values.protein ?? null,
                fat: values.fat ?? null,
                carbs: values.carbs ?? null,
                tags: values.tagIds,
                media: toMedia(values.cover, values.video, recipe.media),
                hideSourceVideo: values.hideSourceVideo,
            },
            { onSuccess: () => leave(goBack), onError }
        );
    };

    return (
        <BookPage title={t("form.editTitle")} width="overview" fill>
            <RecipeForm
                key={recipe.id}
                source={{ source: recipe.source, sourceUrl: recipe.sourceUrl }}
                title={t("form.editTitle")}
                subtitle={recipe.title}
                defaultValues={{
                    title: recipe.title,
                    description: recipe.description,
                    categoryId: recipe.categoryId,
                    // Рецепт без ингредиентов или шагов: в форме одна пустая строка, как в новом
                    ingredients: recipe.ingredients.length > 0 ? recipe.ingredients : EMPTY_FORM_VALUES.ingredients,
                    steps: recipe.steps.length > 0 ? recipe.steps : EMPTY_FORM_VALUES.steps,
                    prepTime: recipe.prepTime,
                    cookTime: recipe.cookTime,
                    servings: recipe.servings ?? undefined,
                    calories: recipe.calories,
                    protein: recipe.protein,
                    fat: recipe.fat,
                    carbs: recipe.carbs,
                    tagIds: recipe.tags.map((t) => t.tagId),
                    cover: getCover(recipe.media),
                    video: getVideo(recipe.media),
                    hideSourceVideo: recipe.hideSourceVideo,
                }}
                onSubmit={handleSubmit}
                isPending={isPending}
                submitLabel={t("submitEdit")}
            />
        </BookPage>
    );
};

export default EditRecipePage;
