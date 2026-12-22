import clsx from 'clsx';
import { memo, type MouseEvent, type ReactNode, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useViewTransitionState } from 'react-router-dom';

import type { Recipe } from '@recipe/common';

import { buildRoute } from '@/app/router/routes';
import { getCategoryIcon, getCategoryIconName } from '@/entities/category';
import { getYoutubeId, OpenRecipeContext, rememberCardCover, resolveVideo, useFormatDuration } from '@/entities/recipe';
import ClockIcon from '@/shared/assets/icons/icon-clock.svg?react';
import { getImageSrcSet, getImageUrl } from '@/shared/lib/image';

import type { BentoLayout } from '../../lib/getBentoPlacements';

import styles from './RecipeItem.module.scss';

// Копии обложки с шагом 50px, от 200 до 750 с учётом плотности пикселей.
const COVER_WIDTHS = Array.from({ length: 12 }, (_, index) => 200 + index * 50);
// Сетка RecipeList: поля по 16px (до 360px — по 12px), зазор 16px, до четырёх колонок
const COVER_SIZES = [
    '(min-width: 1200px) max(350px, 17vw)',
    '(max-width: 359px) calc((100vw - 24px) * 0.4)',
    '(min-width: 768px) and (orientation: landscape) 110px',
    '(min-width: 768px) calc((100vw - 84px) / 3)',
    '(min-width: 720px) calc((100vw - 80px) / 4)',
    '(min-width: 544px) calc((100vw - 64px) / 3)',
    '(min-width: 361px) calc((100vw - 48px) / 2)',
    'calc((100vw - 40px) / 2)',
].join(', ');
// Живая сетка компьютера: колонка до ~390px, фото широкой карточки ~440px, высокой — на две строки (680px)
// и обрезается по бокам, поэтому шире
const BENTO_COVER_SIZES: Record<BentoLayout, string> = { small: '390px', wide: '440px', tall: '520px' };

// Вид карточки в живой сетке компьютера: обычная, широкая (фото слева, текст справа), высокая (на две строки)
export type RecipeItemLayout = 'regular' | BentoLayout;

interface RecipeItemProps {
    recipe: Recipe;
    isEager?: boolean;
    isPriority?: boolean;
    layout?: RecipeItemLayout;
    // Вариант края бумаги и формы мазка под временем (цвет мазка — цвет категории)
    brush?: number;
    selection?: { id?: string; search: string };
    selected?: boolean;
    // Обложка вырастает из карточки в страницу рецепта, а после «Назад» возвращается в неё
    isGrowing?: boolean;
}

// Место обложки на карточке. Отдельный компонент: начало и конец перехода перерисовывают только его, а не всю карточку.
// У карточки без фото id не передаём: значок категории в обложку не превращается
const Cover = ({ id, children }: { id?: string; children: ReactNode }) => {
    const isOpening = useViewTransitionState(buildRoute.recipe(id ?? '')) && !!id;

    return <div className={styles.media} data-recipe-cover={isOpening || undefined}>{children}</div>;
};

const RecipeItem = (props: RecipeItemProps) => {
    const { recipe, isEager = false, isPriority = false, layout = 'regular', brush = 1, isGrowing = false } = props;
    const { t } = useTranslation('common');
    const openRecipe = useContext(OpenRecipeContext);
    const formatDuration = useFormatDuration();
    const { id, title, description, steps, prepTime, cookTime, servings, source, media, category } = recipe;

    const cover = media.find((item) => item.type === 'image');
    const video = resolveVideo(media.find(item => item.type === 'video')?.url, recipe.sourceUrl, recipe.hideSourceVideo);
    const isShorts = video?.includes('/shorts/') && !!getYoutubeId(video);
    const coverSizes = layout === 'regular' ? COVER_SIZES : BENTO_COVER_SIZES[layout];
    const PlaceholderIcon = getCategoryIcon(category.iconName);
    const summary = layout === 'wide' || layout === 'tall' ? description ?? steps[0]?.text : null;
    const time = (prepTime ?? 0) + (cookTime ?? 0);
    // Цвет заглушки без обложки совпадает с плиткой категории.
    const theme = getCategoryIconName(category.iconName).toLowerCase();

    const to = { pathname: buildRoute.recipe(id), search: props.selection?.search };
    const replace = !!props.selection?.id;
    const state = { fromList: true };

    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
        if (cover) rememberCardCover(cover.url, event.currentTarget.querySelector('img'));

        // Новая вкладка и другие особые нажатия остаются браузеру
        if (!isGrowing || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openRecipe(to, { replace, state });
    };

    return (
        <Link
            to={to}
            replace={replace}
            aria-current={props.selected ? 'true' : undefined}
            state={state}
            onClick={handleClick}
            className={clsx(styles.card, styles[layout], styles[theme])}
            data-brush={brush}
        >
            <div className={styles.paper}>
                <Cover id={cover && id}>
                    {cover ? (
                        <img
                            key={`${cover.url}-${isShorts}`}
                            src={getImageUrl(cover.url, COVER_WIDTHS[COVER_WIDTHS.length - 1])}
                            srcSet={getImageSrcSet(cover.url, COVER_WIDTHS)}
                            sizes={isShorts ? '750px' : coverSizes}
                            data-shorts={isShorts ? 'pending' : undefined}
                            onLoad={isShorts ? ({ currentTarget: image }) => {
                                if (image.naturalWidth > image.naturalHeight) image.dataset.shorts = 'crop';
                                else delete image.dataset.shorts;
                            } : undefined}
                            alt=""
                            loading={isEager ? 'eager' : 'lazy'}
                            // Большое фото Chrome раскодирует отдельно от отрисовки: при наведении на соседнюю карточку
                            // страница перерисовывалась, и фото на мгновение пропадало
                            decoding={layout === 'wide' || layout === 'tall' ? 'sync' : undefined}
                            fetchPriority={isPriority ? 'high' : undefined}
                            className={styles.image}
                        />
                    ) : (
                        <PlaceholderIcon className={styles.placeholder} aria-hidden />
                    )}
                    {source === 'telegram' && (
                        <span className={styles.badge}>TG</span>
                    )}
                </Cover>

                <div className={styles.body}>
                    <h3 className={styles.title}>{title}</h3>
                    {summary && <p className={styles.description}>{summary}</p>}

                    {(time > 0 || !!servings) && (
                        <div className={styles.meta}>
                            {time > 0 && <span><ClockIcon aria-hidden />{formatDuration(time)}</span>}
                            {!!servings && <span>{t('servingsShort', { count: servings })}</span>}
                        </div>
                    )}
                </div>
            </div>
        </Link>
    );
};

export default memo(RecipeItem);
