import { type Ref, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import type { Recipe } from "@recipe/common";

import { AppRoute, buildRoute } from "@/app/router/routes";
import { getCategoryIcon, getCategoryIconName } from "@/entities/category";
import { getCardCover, getRecipeSource, getYoutubeId, resolveVideo, useRecipe, useTelegramVideo } from "@/entities/recipe";
import { ApiError } from "@/shared/api";
import { useIsHiddenBehind, useWakeLock } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { scrollNextOnWheel } from "@/shared/lib/scroll";
import { IconButton } from "@/shared/ui/Buttons";
import { CategoryComponent } from "@/shared/ui/CategoryComponent";
import { useLoader } from "@/shared/ui/GlobalLoader";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { PageHeader, usePageHeaderBar } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { Spinner } from "@/shared/ui/Spinner";
import { BookNotFound, BookPage } from "@/widgets/BookPage";

import { useCookingProgress } from "../model/useCookingProgress";
import { useReader } from "../model/useReader";
import { ReadButton } from "./ReadButton/ReadButton";
import { RecipeActions } from "./RecipeActions/RecipeActions";
import { RecipeContent } from "./RecipeContent/RecipeContent";
import { RecipeHero } from "./RecipeHero/RecipeHero";
import { RecipeInfo } from "./RecipeInfo/RecipeInfo";
import { RecipeReader } from "./RecipeReader/RecipeReader";
import { SourceBadge } from "./SourceBadge/SourceBadge";
import { useRecipeLightbox } from "./useRecipeLightbox";

import styles from "./RecipePage.module.scss";

// Плашка источника внизу обложки вместе с отступом. Дошла до шапки — та снова непрозрачная, чтобы надписи не легли друг на друга
const COVER_REST = 44;

const RecipePage = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation(["recipe", "common"]);
    const mode = useLayoutMode();
    const isWide = mode === "wide";
    const isDesktop = mode === "desktop" || isWide;
    const { data: recipe, isLoading, error, isFetching, refetch } = useRecipe(id!);
    // «Повторить» после ошибки тоже показывает котика
    useLoader(isLoading || (!recipe && isFetching));

    const [cover, setCover] = useState<HTMLElement | null>(null);
    const isCoverHidden = useIsHiddenBehind(cover, usePageHeaderBar(), COVER_REST);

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
            <BookPage title={t("pageTitle")} className={styles.page} header={<PageHeader className={styles.header}>{backButton}</PageHeader>}>
                {error instanceof ApiError && error.status === 404 ? (
                    <BookNotFound kind="recipe" />
                ) : (
                    <LoadErrorMessage error={error} onRetry={() => refetch()} />
                )}
            </BookPage>
        );
    }

    return (
        <BookPage
            title={recipe.title}
            className={styles.page}
            width="overview"
            fill
            header={
                <PageHeader className={styles.header} overMedia={!!cover && !isCoverHidden}>
                    {/* Категория есть на карточке, в шапке её не повторяем */}
                    <p className={styles.title}>{t("pageTitle")}</p>
                    {backButton}
                </PageHeader>
            }
        >
            {isDesktop && <PageTitle title={recipe.title} />}
            <RecipeBody recipe={recipe} coverRef={setCover} isDesktop={isDesktop} isWide={isWide} />
        </BookPage>
    );
};

interface RecipeBodyProps {
    recipe: Recipe;
    coverRef?: Ref<HTMLDivElement>;
    isDesktop: boolean;
    isWide?: boolean;
    tablet?: boolean;
}

function RecipeBody({ recipe, coverRef, isDesktop, isWide, tablet }: RecipeBodyProps) {
    useWakeLock();
    // Очень широкий экран: ингредиенты и шаги в своей колонке, как в редакторе
    const [contentColumn, setContentColumn] = useState<HTMLElement | null>(null);
    const hasText = recipe.steps.length > 0 || recipe.ingredients.some((group) => group.items.length > 0);
    const hasContentColumn = isWide && hasText;
    const { openLightbox, lightbox } = useRecipeLightbox();
    const progress = useCookingProgress(recipe.id, recipe.servings ?? 1);
    const reader = useReader();
    // В рецепте «только видео» читать нечего
    const onRead = hasText ? reader.open : undefined;

    const images = recipe.media.filter((m) => m.type === "image");
    const video = recipe.media.find((m) => m.type === "video");
    // Ролик YouTube: из поля видео или из ссылки на оригинал (импорт с YouTube сохраняет только обложку)
    const youtubeUrl = resolveVideo(video?.url, recipe.sourceUrl, recipe.hideSourceVideo);
    const youtubeId = getYoutubeId(youtubeUrl) ?? undefined;
    const telegram = useTelegramVideo(recipe.sourceUrl, !youtubeUrl && !recipe.hideSourceVideo);
    const videoUrl = youtubeId ? undefined : video?.url ?? telegram.url;
    const cover = images[0];
    const source = getRecipeSource(recipe);
    const CategoryIcon = getCategoryIcon(recipe.category.iconName);
    const category = (
        <CategoryComponent
            label={recipe.category.name}
            icon={<CategoryIcon aria-hidden />}
            colorKey={getCategoryIconName(recipe.category.iconName).toLowerCase()}
        />
    );
    const categoryLink = <Link to={buildRoute.homeByCategory(recipe.categoryId)}>{category}</Link>;
    const totalTime = (recipe.prepTime ?? 0) + (recipe.cookTime ?? 0);

    // Обложка или видео: одни и те же на странице и в режиме чтения
    const hero = {
        title: recipe.title,
        placeholder: cover && getCardCover(cover.url),
        imageUrl: cover?.url,
        videoUrl,
        onVideoError: video ? undefined : telegram.refresh,
        youtubeId,
        shorts: youtubeUrl?.includes("/shorts/"),
    };
    const photos = images.map((image) => image.url);

    return (
        <>
            {/* Компьютер: фото слева стоит на месте, прокручиваются карточки справа. На телефоне обёрток нет */}
            <div className={styles.layout}>
                <div className={styles.aside}>
                    <RecipeHero
                        ref={coverRef}
                        {...hero}
                        source={source}
                        onImageClick={(button) => openLightbox(photos, 0, button)}
                    />
                </div>
                <div className={styles.main}>
                    {/* Очень широкий экран: у обеих карточек шапка на одном уровне, слева в ней категория, справа вкладки */}
                    {isWide && <div className={styles.columnHeader} onWheel={scrollNextOnWheel}>{categoryLink}</div>}
                    <div className={styles.scroll}>
                        {/* Без обложки плашке источника негде лежать — ставим её над названием */}
                        {!cover && !videoUrl && !youtubeId && source && <SourceBadge source={source} />}

                        <RecipeInfo
                            // На компьютере и планшете название над карточкой
                            title={isDesktop || tablet ? undefined : recipe.title}
                            category={isWide ? undefined : isDesktop ? categoryLink : category}
                            description={recipe.description}
                            time={totalTime}
                            tags={recipe.tags.map(({ tag }) => tag)}
                            nutrition={recipe}
                            actions={(isDesktop || tablet) && <RecipeActions recipe={recipe} onRead={tablet ? undefined : onRead} />}
                            // На планшете строка кнопок уже полная, поэтому «Читать» наверху, как на телефоне
                            menu={tablet ? onRead && <ReadButton onClick={onRead} /> : !isDesktop && <RecipeActions recipe={recipe} onRead={onRead} isMenu />}
                        />

                        <RecipeContent
                            key={recipe.id}
                            continuous={tablet}
                            container={hasContentColumn ? contentColumn : undefined}
                            ingredients={recipe.ingredients}
                            steps={recipe.steps}
                            progress={progress}
                            onPhotoClick={openLightbox}
                        />
                    </div>
                </div>
                {hasContentColumn && <div ref={setContentColumn} className={styles.main} />}
            </div>

            {lightbox}

            <RecipeReader
                isOpen={reader.isOpen}
                onClose={reader.close}
                recipe={recipe}
                time={totalTime}
                source={source}
                hero={hero}
                photos={photos}
                progress={progress}
            />
        </>
    );
}

export function TabletRecipe({ id }: { id: string }) {
    const { data: recipe, isLoading, refetch, error } = useRecipe(id);
    const { state, search } = useLocation();
    const navigate = useNavigate();
    const back = () => {
        if (state?.fromList) navigate(-1);
        else navigate({ pathname: AppRoute.Home, search }, { replace: true });
    };

    return (
        <div className={recipe ? styles.reader : styles.readerState}>
            <div className={styles.bar}>
                <PageTitle title={recipe?.title} onBack={back} />
            </div>
            {recipe ? <RecipeBody recipe={recipe} isDesktop={false} tablet />
                : isLoading ? <Spinner inline />
                    : error instanceof ApiError && error.status === 404
                        ? <BookNotFound kind="recipe" />
                        : <LoadErrorMessage error={error} onRetry={() => refetch()} />}
        </div>
    );
}

export default RecipePage;
