import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";

import { AppRoute, buildRoute } from "@/app/router/routes";
import { useSharedRecipeCopy } from "@/entities/draft";
import { ApiError } from "@/shared/api";
import { useLoader } from "@/shared/ui/GlobalLoader";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { BookPage } from "@/widgets/BookPage";

const TELEGRAPH_PAGE = /^https:\/\/telegra\.ph\/./;

// Импорт по ссылке: страница добавления, ?url= подставит ссылку в поле
const ToImport = () => {
    const { search } = useLocation();
    return <Navigate to={`${AppRoute.AddRecipe}${search}`} replace />;
};

// Рецепт с нашей страницы Telegraph уже готов: копируем его в черновик и сразу открываем
const SharedRecipe = ({ url }: { url: string }) => {
    const { t } = useTranslation("recipeForm");
    const { data: copy, isFetching, error, refetch } = useSharedRecipeCopy(url);
    useLoader(isFetching);

    if (copy) {
        return <Navigate to={"draftId" in copy ? buildRoute.draft(copy.draftId) : buildRoute.recipe(copy.recipeId)} replace />;
    }
    if (isFetching) return null;
    // Чужая статья или рецепт удалили
    if (error instanceof ApiError && error.status === 404) return <ToImport />;

    return (
        <BookPage noSearch title={t("form.newTitle")}>
            <LoadErrorMessage error={error} onRetry={() => refetch()} />
        </BookPage>
    );
};

// /add/import?url= — «Сохранить себе в Kokoro» на страницах Telegraph
const ImportPage = () => {
    const [params] = useSearchParams();
    const url = params.get("url") ?? "";

    return TELEGRAPH_PAGE.test(url) ? <SharedRecipe key={url} url={url} /> : <ToImport />;
};

export default ImportPage;
