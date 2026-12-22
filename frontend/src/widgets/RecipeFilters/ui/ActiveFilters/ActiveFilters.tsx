import { AnimatePresence, m } from 'motion/react';
import { type Dispatch, type SetStateAction, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { Category, Tag } from '@recipe/common';

import { getCategoryIcon } from '@/entities/category';
import type { CollectionFilters } from '@/entities/recipe/types';
import CloseIcon from '@/shared/assets/icons/icon-close.svg?react';
import ResetIcon from '@/shared/assets/icons/icon-reset.svg?react';
import { TRANSITION_BASE, TRANSITION_PAGE } from '@/shared/config/animation';

import styles from './ActiveFilters.module.scss';

// С какого числа фильтров в конце ряда появляется «Сбросить всё»
const CLEAR_ALL_MIN_COUNT = 2;

const COLLAPSED = { height: 0, opacity: 0 };
const EXPANDED = { height: 'auto', opacity: 1 };
const CHIP_HIDDEN = { opacity: 0, scale: 0.8 };
const CHIP_VISIBLE = { opacity: 1, scale: 1 };

interface ActiveFiltersProps {
    desktop: boolean;
    preserveHeight?: boolean;
    categories: Category[];
    tags: Tag[];
    filters: CollectionFilters;
    setFilters: Dispatch<SetStateAction<CollectionFilters>>;
    // Фильтров не осталось: фокусу нужно другое место
    onFocusLost: () => void;
}

// Применённые категория и теги под поиском: нажатие на чипс сразу убирает фильтр
const ActiveFilters = (props: ActiveFiltersProps) => {
    const { categories, tags, filters, setFilters, desktop, onFocusLost } = props;
    const { t } = useTranslation('filters');
    const listRef = useRef<HTMLDivElement>(null);
    const prevIdsRef = useRef<string[]>([]);

    const category = categories.find(({ id }) => id === filters.categoryId);
    // Теги в порядке выбора
    const selectedTags = (filters.tagIds ?? []).flatMap((tagId) => tags.filter(({ id }) => id === tagId));
    const count = (category ? 1 : 0) + selectedTags.length;
    const showReset = desktop ? Boolean(filters.search || filters.categoryId || filters.tagIds?.length) : count >= CLEAR_ALL_MIN_COUNT;
    const CategoryIcon = category && getCategoryIcon(category.iconName);

    // Снятый чипс гаснет и исчезает вместе с фокусом. Переводим фокус на соседний, а после последнего — на кнопку фильтров
    useEffect(() => {
        const ids = [...(category ? [category.id] : []), ...selectedTags.map(({ id }) => id)];
        const prevIds = prevIdsRef.current;
        prevIdsRef.current = ids;

        const focusedId = document.activeElement?.getAttribute('data-filter');
        if (!focusedId || ids.includes(focusedId)) return;

        const nextId = prevIds.slice(prevIds.indexOf(focusedId)).find((id) => ids.includes(id)) ?? ids[ids.length - 1];
        const next = nextId && listRef.current?.querySelector<HTMLElement>(`[data-filter="${nextId}"]`);
        if (next) next.focus();
        else onFocusLost();
    });

    const handleCategoryRemove = () => {
        setFilters((prev) => ({ ...prev, categoryId: undefined }));
    };

    const handleTagRemove = (tagId: string) => {
        setFilters((prev) => {
            const tagIds = prev.tagIds?.filter((id) => id !== tagId) ?? [];

            return { ...prev, tagIds: tagIds.length > 0 ? tagIds : undefined };
        });
    };

    const handleClearAll = () => {
        onFocusLost();
        setFilters((prev) => ({ search: desktop ? undefined : prev.search, sort: prev.sort }));
    };

    const chipMotion = {
        layout: 'position' as const,
        initial: CHIP_HIDDEN,
        animate: CHIP_VISIBLE,
        exit: CHIP_HIDDEN,
        transition: TRANSITION_BASE,
    };

    return (
        <AnimatePresence initial={false}>
            {(count > 0 || showReset) && (
                <m.div
                    className={styles.collapse}
                    initial={COLLAPSED}
                    animate={EXPANDED}
                    // Пока гаснет пустая выдача, сохраняем её центр на прежнем месте.
                    exit={props.preserveHeight ? { opacity: 0, transition: TRANSITION_PAGE } : COLLAPSED}
                    transition={TRANSITION_BASE}
                >
                    <div className={styles.list} ref={listRef}>
                        <AnimatePresence mode="popLayout" initial={false}>
                            {category && CategoryIcon && (
                                <m.button
                                    key={category.id}
                                    type="button"
                                    className={styles.chip}
                                    data-filter={category.id}
                                    aria-label={t('removeFilter', { name: category.name })}
                                    onClick={handleCategoryRemove}
                                    {...chipMotion}
                                >
                                    <CategoryIcon className={styles.icon} aria-hidden />
                                    <span className={styles.label}>{category.name}</span>
                                    <CloseIcon className={styles.remove} aria-hidden />
                                </m.button>
                            )}

                            {selectedTags.map((tag) => (
                                <m.button
                                    key={tag.id}
                                    type="button"
                                    className={styles.chip}
                                    data-filter={tag.id}
                                    aria-label={t('removeFilter', { name: tag.name })}
                                    onClick={() => handleTagRemove(tag.id)}
                                    {...chipMotion}
                                >
                                    <span className={styles.label}>#{tag.name}</span>
                                    <CloseIcon className={styles.remove} aria-hidden />
                                </m.button>
                            ))}

                            {showReset && (
                                <m.button
                                    key="clear-all"
                                    type="button"
                                    className={`${styles.chip} ${styles['chip--clear']}`}
                                    onClick={handleClearAll}
                                    {...chipMotion}
                                >
                                    {desktop && <ResetIcon className={styles.remove} aria-hidden />}
                                    {t('clearAll')}
                                </m.button>
                            )}
                        </AnimatePresence>
                    </div>
                </m.div>
            )}
        </AnimatePresence>
    );
};

export default ActiveFilters;
