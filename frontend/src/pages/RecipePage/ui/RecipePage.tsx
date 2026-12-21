import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import type { Recipe } from "@recipe/common";

import { AppRoute, buildRoute } from "@/app/router/routes";
import { getRecipeSource, getYoutubeId, useRecipe } from "@/entities/recipe";
import { ApiError } from "@/shared/api";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton, OutlineButton, RegularButton } from "@/shared/ui/Buttons";
import { PAGE_LOADER, useLoader } from "@/shared/ui/GlobalLoader";
import { MediaLightbox } from "@/shared/ui/MediaLightbox";
import { LoadErrorMessage, Message } from "@/shared/ui/Message";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { Spinner } from "@/shared/ui/Spinner";
import { BookPage } from "@/widgets/BookPage";

import { RecipeActions } from "./RecipeActions/RecipeActions";
import { RecipeContent } from "./RecipeContent/RecipeContent";
import { RecipeHero } from "./RecipeHero/RecipeHero";
import { RecipeInfo } from "./RecipeInfo/RecipeInfo";
import { SourceBadge } from "./SourceBadge/SourceBadge";

import styles from "./RecipePage.module.scss";

const RecipePage = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation(["recipe", "common", "footer"]);
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";
    const { data: recipe, isLoading, error, isFetching, refetch } = useRecipe(id!);
    // «Повторить» после ошибки тоже показывает котика
    // Страница без данных пуста: котик сразу, без обычной задержки, иначе видна голая шапка
    useLoader(isLoading || (!recipe && isFetching), PAGE_LOADER);

    // Открыли из списка: возвращаемся в ту же запись истории, прокрутка и фильтры на месте.
    // Иначе (ссылка, после сохранения) — на главную
    const goBack = () => {
        if ((location.state as { fromList?: boolean } | null)?.fromList) navigate(-1);
        else navigate(AppRoute.Home);
    };

    const backButton = (
        <IconButton
            icon="back"
            round
            className={styles.back}
            type="button"
            aria-label={t("common:back")}
            onClick={goBack}
        />
    );

    if (isLoading) return null;
    // 404 — рецепта нет. Другая ошибка или нет сети — рецепт есть, но не загрузился
    if (!recipe) {
        return (
            <BookPage className={styles.page} header={<PageHeader className={styles.header}>{backButton}</PageHeader>}>
                {error instanceof ApiError && error.status === 404 ? (
                    <Message
                        illustration="warning"
                        title={t("notFound.title")}
                        text={t("notFound.text")}
                        action={
                            <>
                                <RegularButton type="button" label={t("footer:collection")} onClick={() => navigate(AppRoute.Home)} />
                                <OutlineButton type="button" label={t("footer:add")} onClick={() => navigate(AppRoute.AddRecipe)} />
                            </>
                        }
                    />
                ) : (
                    <LoadErrorMessage error={error} onRetry={() => refetch()} />
                )}
            </BookPage>
        );
    }

    return (
        <BookPage
            className={styles.page}
            width="wide"
            header={
                <PageHeader className={styles.header}>
                    <div className={styles.heading}>
                        <p className={styles.title}>{t("pageTitle")}</p>
                        <p className={styles.subtitle}>{recipe.category.name}</p>
                    </div>
                    {backButton}
                </PageHeader>
            }
        >
            {isDesktop && <PageTitle title={recipe.title} />}
            <RecipeBody recipe={recipe} isDesktop={isDesktop} />
        </BookPage>
    );
};

function RecipeBody({ recipe, isDesktop, tablet }: { recipe: Recipe; isDesktop: boolean; tablet?: boolean }) {
    const [isLightboxOpen, setIsLightboxOpen] = useState(false);
    const [lightboxPhotos, setLightboxPhotos] = useState<string[]>([]);
    const [lightboxIndex, setLightboxIndex] = useState(0);

    const images = recipe.media.filter((m) => m.type === "image");
    const video = recipe.media.find((m) => m.type === "video");
    // Ролик YouTube: из поля видео или из ссылки на оригинал (импорт с YouTube сохраняет только обложку)
    const youtubeId = getYoutubeId(video?.url) ?? getYoutubeId(recipe.sourceUrl) ?? undefined;
    const cover = images[0];
    const source = getRecipeSource(recipe);
    const totalTime = (recipe.prepTime ?? 0) + (recipe.cookTime ?? 0);

    // Обложка или фото одного шага на весь экран
    const openLightbox = (photos: string[], index: number) => {
        setLightboxPhotos(photos);
        setLightboxIndex(index);
        setIsLightboxOpen(true);
    };

    return (
        <>
            {/* Компьютер: крупное фото слева стоит на месте, рецепт справа прокручивается. На телефоне обёрток нет */}
            <div className={styles.layout}>
                <div className={styles.aside}>
                    <RecipeHero
                        title={recipe.title}
                        imageUrl={cover?.url}
                        videoUrl={youtubeId ? undefined : video?.url}
                        youtubeId={youtubeId}
                        source={source}
                        onImageClick={() => openLightbox(images.map((image) => image.url), 0)}
                    />
                </div>
                <div className={styles.main}>
                    {/* Без обложки плашке источника негде лежать — ставим её над названием */}
                    {!cover && !video && !youtubeId && source && <SourceBadge source={source} />}

                    <RecipeInfo
                        title={isDesktop ? undefined : recipe.title}
                        category={isDesktop ? (
                            <Link to={buildRoute.homeByCategory(recipe.categoryId)}>{recipe.category.name}</Link>
                        ) : recipe.category.name}
                        description={recipe.description}
                        time={totalTime}
                        tags={recipe.tags.map(({ tag }) => tag)}
                        nutrition={recipe}
                        actions={isDesktop && <RecipeActions recipe={recipe} />}
                        // На планшете «⋯» уже в полосе над рецептом (TabletRecipe)
                        menu={!isDesktop && !tablet && <RecipeActions recipe={recipe} isMenu />}
                    />

                    <RecipeContent
                        continuous={tablet}
                        ingredients={recipe.ingredients}
                        steps={recipe.steps}
                        servings={recipe.servings ?? 1}
                        onPhotoClick={openLightbox}
                    />
                </div>
            </div>

            <MediaLightbox
                isOpen={isLightboxOpen}
                media={lightboxPhotos.map((url) => ({ url, type: "image" }))}
                index={lightboxIndex}
                onClose={() => setIsLightboxOpen(false)}
                onChange={setLightboxIndex}
            />
        </>
    );
}

export function TabletRecipe({ id }: { id: string }) {
    const { data: recipe, isLoading, refetch, error } = useRecipe(id);
    const { t } = useTranslation(["recipe", "footer"]);
    const { state, search } = useLocation();
    const navigate = useNavigate();
    const back = () => {
        if (state?.fromList) navigate(-1);
        else navigate({ pathname: AppRoute.Home, search }, { replace: true });
    };

    return (
        <div className={styles.reader}>
            <div className={styles.tools}>
                <button type="button" className={styles.returnLink} onClick={back}>
                    <span aria-hidden>←</span> {t("footer:collection")}
                </button>
                {recipe && <RecipeActions recipe={recipe} isMenu className={styles.more} />}
            </div>
            {recipe ? <RecipeBody recipe={recipe} isDesktop={false} tablet />
                : isLoading ? <Spinner inline />
                    : error instanceof ApiError && error.status === 404
                        ? <Message illustration="warning" title={t("notFound.title")} text={t("notFound.text")} />
                        : <LoadErrorMessage error={error} onRetry={() => refetch()} />}
        </div>
    );
}

export default RecipePage;
