import clsx from 'clsx';
import { AnimatePresence, m, type MotionStyle } from 'motion/react';
import { memo, type ReactNode, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Recipe } from '@recipe/common';

import { TRANSITION_PAGE } from '@/shared/config/animation';
import { getAnimations } from '@/shared/lib/animations';
import { getBrushShape } from '@/shared/lib/brush';
import { useLandscape, useLayoutMode } from '@/shared/lib/layout';
import { useAfterCat } from '@/shared/ui/Cat';
import { Message } from '@/shared/ui/Message';

import { getBentoPlacements } from '../lib/getBentoPlacements';
import { useOffscreenCards } from '../lib/useOffscreenCards';
import { CardsMotion } from './CardsMotion';
import RecipeItem from './RecipeItem/RecipeItem';

import styles from './RecipeList.module.scss'

const HIDDEN = { opacity: 0 };
const VISIBLE = { opacity: 1 };
// Обложки первых карточек видны сразу, их грузим без ленивой загрузки. Первая из них — главная картинка
// экрана для Lighthouse (LCP), её браузер качает раньше остальных
const EAGER_COVERS = 4;
// Размер из CSS-переменной в px
const readSize = (element: HTMLElement, name: string) => parseFloat(getComputedStyle(element).getPropertyValue(name));

// Сколько колонок в живой сетке, если в её ширину влезает fit колонок не уже --size-bento-column.
// Меньше min (--size-bento-min-columns) не бывает
const getBentoColumns = (count: number, fit: number, min: number) => {
    // Четыре карточки заполняют два ряда по 3 колонки или один ряд из 5–6 колонок.
    if (count === 4) return fit < 4 ? 3 : Math.min(fit + 1, 6);

    return Math.max(min, fit);
};

interface RecipeListProps {
    recipes: Recipe[];
    // Список отобран поиском или фильтрами: пустой значит «ничего не нашлось», а не «рецептов нет»
    isFiltered?: boolean;
    // Кнопки под сообщением о пустой коллекции (не для «ничего не нашлось»)
    emptyAction?: ReactNode;
    filteredAction?: ReactNode;
    // Компьютер: живая сетка с широкими и высокими карточками
    isBento?: boolean;
    selection?: { id?: string; search: string };
}

const RecipeList = (props: RecipeListProps) => {
    const { recipes, isFiltered = false, emptyAction, isBento = false } = props;
    const { t } = useTranslation('home');
    const isLandscape = useLandscape();
    // На лежащем планшете рецепт открывается рядом со списком, обложке вырастать некуда
    const isGrowing = getAnimations() && !(props.selection && isLandscape);
    const emptyKey = isFiltered ? 'emptyFiltered' : 'empty';
    // Живая сетка: узор строится под число колонок, оно зависит от ширины списка
    const [fitColumns, setFitColumns] = useState(0);
    const [minColumns, setMinColumns] = useState(0);
    const count = recipes.length;
    const contentRef = useRef<HTMLDivElement>(null);
    const isListHidden = useAfterCat(count === 0, contentRef);
    const cardHeight = useOffscreenCards(contentRef, recipes, useLayoutMode() === 'phone');
    const bentoColumns = isBento && fitColumns > 0 ? getBentoColumns(count, fitColumns, minColumns) : 0;
    const placements = bentoColumns > 0 ? getBentoPlacements(count, bentoColumns) : [];

    // Следим за обёрткой той же ширины: сам список сменяется сообщением, когда ничего не нашлось
    const observeBento = useCallback((list: HTMLDivElement | null) => {
        contentRef.current = list;
        if (!list || !isBento) return;

        const measure = () => {
            const gap = readSize(list, '--list-gap');
            setFitColumns(Math.floor((list.clientWidth + gap) / (readSize(list, '--size-bento-column') + gap)));
            setMinColumns(readSize(list, '--size-bento-min-columns'));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(list);

        return () => observer.disconnect();
    }, [isBento]);

    return (
        <div className={styles.content} ref={observeBento}>
            {/* Заголовок не виден, его читает экранный диктор: дальше идёт список рецептов */}
            <h2 className={styles.heading}>{t('title')}</h2>
            <AnimatePresence mode="wait" initial={false}>
                {recipes.length === 0 ? (
                    <m.div
                        key={emptyKey}
                        className={styles.empty}
                        initial={HIDDEN}
                        animate={VISIBLE}
                        exit={HIDDEN}
                        transition={TRANSITION_PAGE}
                    >
                        <Message
                            illustration={isFiltered ? "search" : "empty"}
                            title={t(`${emptyKey}.title`)}
                            text={t(`${emptyKey}.text`)}
                            action={isFiltered ? props.filteredAction : emptyAction}
                        />
                    </m.div>
                ) : (
                    <CardsMotion
                        key="list"
                        isHidden={isListHidden}
                        order={recipes.map(({ id }) => id).join()}
                        className={clsx(styles.list, isBento && styles.bento, cardHeight && styles.offscreen)}
                        style={isBento ? { '--bento-columns': bentoColumns || undefined } as MotionStyle
                            : { '--card-height': cardHeight && `${cardHeight}px` } as MotionStyle}
                    >
                        {recipes.map((recipe, index) => {
                            const placement = placements[index];
                            const layout = placement?.layout ?? 'regular';

                            return (
                                // Обёртку двигает CardsMotion: у самой карточки свой CSS transition на transform
                                <div
                                    key={recipe.id}
                                    data-card={recipe.id}
                                    data-splash-card={index < 8 || undefined}
                                    className={clsx(styles.item, styles[layout])}
                                    style={placement && { gridColumn: placement.column, gridRow: placement.row }}
                                >
                                    <RecipeItem
                                        recipe={recipe}
                                        selection={props.selection}
                                        selected={!!props.selection && (props.selection.id ? recipe.id === props.selection.id : index === 0)}
                                        isEager={index < EAGER_COVERS}
                                        isPriority={index === 0}
                                        layout={layout}
                                        isGrowing={isGrowing}
                                        brush={getBrushShape(index)}
                                    />
                                </div>
                            );
                        })}
                    </CardsMotion>
                )}
            </AnimatePresence>
        </div>
    );
};

export default memo(RecipeList);
