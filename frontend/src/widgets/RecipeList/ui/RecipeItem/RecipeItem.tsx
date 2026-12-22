import clsx from 'clsx';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { Recipe } from '@recipe/common';

import { getCategoryIcon, getCategoryIconName } from '@/entities/category';
import { getYoutubeId, resolveVideo, useFormatDuration } from '@/entities/recipe';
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
}

const RecipeItem = (props: RecipeItemProps) => {
    const { recipe, isEager = false, isPriority = false, layout = 'regular', brush = 1 } = props;
    const { t } = useTranslation('common');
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

    return (
        <Link
            to={{ pathname: `/recipe/${id}`, search: props.selection?.search }}
            replace={!!props.selection?.id}
            aria-current={props.selected ? 'true' : undefined}
            state={{ fromList: true }}
            className={clsx(styles.card, styles[layout], styles[theme])}
            data-brush={brush}
        >
            <div className={styles.paper}>
                <div className={styles.media}>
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
                </div>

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
