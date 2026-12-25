import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";

import { AppRoute, buildRoute } from "@/app/router/routes";
import { useDraft } from "@/entities/draft";
import { useRecipe } from "@/entities/recipe";
import { parsedToFormValues, type RecipeDraftData, type RecipeDraftState, RecipeForm } from "@/features/recipe-form";
import { ApiError } from "@/shared/api";
import { useLoader } from "@/shared/ui/GlobalLoader";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { BookPage } from "@/widgets/BookPage";

// Черновика уже нет. Рецепт получает id своего черновика, поэтому по старой ссылке (например, кнопке в чате с ботом)
// открываем сам рецепт. Рецепта тоже нет — черновик удалили
const MissingDraft = ({ id }: { id: string }) => {
    const { data: recipe, isLoading } = useRecipe(id);
    useLoader(isLoading);

    if (isLoading) return null;
    return <Navigate to={recipe ? buildRoute.recipe(id) : AppRoute.AddRecipe} replace />;
};

// Форма нового рецепта: пустая, открытый черновик или распознанное ИИ, если черновик создать не удалось.
// Форма сама сохраняется в черновик
const CreateRecipePage = () => {
    const { t } = useTranslation("recipeForm");
    const { id: openedId } = useParams<{ id: string }>();
    // Черновик, который создала сама форма, появляется в адресе посреди ввода: берём его только при открытии страницы
    const [searchParams] = useSearchParams();
    const [savedId] = useState(() => searchParams.get("draft"));
    const id = openedId ?? savedId ?? undefined;
    const { parsed, isImported, sourceImage } = (useLocation().state as RecipeDraftState | null) ?? {};
    const { data: draft, isLoading, error, refetch } = useDraft<RecipeDraftData>(id);
    useLoader(!!id && isLoading);

    if (id && isLoading) return null;
    if (id && !draft) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
            return <MissingDraft id={id} />;
        }
        return (
            <BookPage noSearch title={t("form.newTitle")}>
                <LoadErrorMessage error={error} onRetry={() => refetch()} />
            </BookPage>
        );
    }

    const isAi = draft ? draft.origin === "ai" : !!parsed;

    return (
        <BookPage noSearch title={t("form.newTitle")} width="overview" fill>
            <RecipeForm
                key={id ?? "new"}
                sourceImage={sourceImage}
                title={t("form.newTitle")}
                subtitle={isAi ? t("form.aiSubtitle") : t("form.newSubtitle")}
                defaultValues={draft ? draft.data.values : parsed && parsedToFormValues(parsed)}
                source={draft ? { source: draft.source, sourceUrl: draft.data.sourceUrl, sourceImage: draft.data.sourceImage } : parsed}
                draft={{ id: draft?.id, origin: isAi ? "ai" : "manual", isImported: !!draft && isImported }}
                submitLabel={t("submitAdd")}
            />
        </BookPage>
    );
};

export default CreateRecipePage;
