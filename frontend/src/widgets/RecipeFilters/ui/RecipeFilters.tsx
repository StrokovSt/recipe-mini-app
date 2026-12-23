import clsx from 'clsx';
import { type Dispatch, type FocusEvent, type KeyboardEvent, memo, type Ref, type SetStateAction, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import type { Category, Tag } from '@recipe/common';

import { getCategoryIcon, getCategoryIconName } from '@/entities/category';
import type { CollectionFilters } from '@/entities/recipe/types';
import { addToSearchHistory, SearchHistory } from '@/features/search-history';
import { useDebouncedCallback } from '@/shared/lib/hooks';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { OutlineButton, RegularButton } from '@/shared/ui/Buttons';
import { CategoryComponent } from '@/shared/ui/CategoryComponent';
import { ExpandableList } from '@/shared/ui/ExpandableList';
import { SearchInput } from '@/shared/ui/Input';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { TagComponent } from '@/shared/ui/Tag';

import { getActiveFilterCount } from '../lib/getActiveFilterCount';
import { isSameFilters } from '../lib/isSameFilters';
import ActiveFilters from './ActiveFilters/ActiveFilters';
import { FilterButton } from './FilterButton/FilterButton';

import styles from './RecipeFilters.module.scss';

// Сколько рядов категорий и тегов видно в свёрнутом фильтре
const COLLAPSED_ROWS = 2;
// Список отбирается прямо на устройстве, поэтому отвечает почти сразу: задержка только сливает быстрый набор (мс)
const SEARCH_DELAY = 150;
// В историю запрос попадает позже, когда человек допечатал: иначе она копила бы обрывки (мс)
const HISTORY_DELAY = 800;

interface RecipeFiltersProps {
    categories: Category[];
    tags: Tag[];
    filters: CollectionFilters;
    setFilters: Dispatch<SetStateAction<CollectionFilters>>;
    // Шторка фильтров управляется снаружи: её открывает и кнопка в шапке страницы
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    // Поиск и кнопка фильтров неактивны, пока грузится список
    disabled?: boolean;
    // На планшете и компьютере поиск в шапке, выбранные фильтры остаются в списке.
    barContainer?: HTMLElement | null;
    desktop: boolean;
    preserveFilterHeight?: boolean;
    // На странице разделов переход в коллекцию только по Enter или выбору из истории.
    submitOnly?: boolean;
    ref?: Ref<HTMLDivElement>;
}

const RecipeFilters = (props: RecipeFiltersProps) => {
    const {categories, tags, filters, setFilters, isOpen, onOpenChange, disabled, barContainer, desktop, ref} = props;
    const { t } = useTranslation(['filters', 'home']);

    const activeCount = getActiveFilterCount(filters);
    const [query, setQuery] = useState(filters.search ?? '');
    const filterButtonRef = useRef<HTMLButtonElement>(null);

    // В шторке правится черновик, в фильтры он попадает только по кнопке «Применить»
    const [draft, setDraft] = useState<CollectionFilters>(filters);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    // Каждое открытие начинается с применённых фильтров, незакрытые правки прошлого раза теряются
    if (isOpen !== prevIsOpen) {
        setPrevIsOpen(isOpen);
        if (isOpen) setDraft(props.submitOnly ? { search: query || undefined } : filters);
    }

    // Список недавних запросов открыт, пока поле поиска в фокусе. Набранный текст (по нему фильтруется список)
    // берём из поля сразу, не дожидаясь задержки поиска, а при смене поиска снаружи (шторка, история) подхватываем при отрисовке
    const [isSearchFocused, setIsSearchFocused] = useState(false);
    const [prevSearch, setPrevSearch] = useState(filters.search);

    if (filters.search !== prevSearch) {
        setPrevSearch(filters.search);
        setQuery(filters.search ?? '');
    }

    const applySearch = (search: string) => {
        setQuery(search);
        setFilters((prev) => ({
            ...prev,
            search: search || undefined,
        }));
    };

    const { run: rememberLater, cancel: cancelRemember } = useDebouncedCallback(addToSearchHistory, HISTORY_DELAY);

    const rememberNow = (search: string) => {
        cancelRemember();
        addToSearchHistory(search);
    };

    // Поиск по ходу набора: список отвечает сразу, а в историю запрос попадает, когда человек остановился
    const handleSearchChange = (search: string) => {
        applySearch(search);
        rememberLater(search);
    };

    // Запрос выбран окончательно: Enter вне коллекции или нажатие в истории
    const handleSearchSubmit = (search: string) => {
        rememberNow(search);
        applySearch(search);
    };

    // Список следит только за самим полем ввода: нажатие на крестик очистки уводит фокус с поля и закрывает список
    const handleSearchFocus = (event: FocusEvent<HTMLLabelElement>) => {
        if (event.target instanceof HTMLInputElement) setIsSearchFocused(true);
    };

    const handleSearchBlur = (event: FocusEvent<HTMLLabelElement>) => {
        if (!(event.target instanceof HTMLInputElement)) return;
        setIsSearchFocused(false);
        // Ушли с поля, например открыли рецепт: запрос закончен, ждать нечего
        if (event.target.value === filters.search) rememberNow(event.target.value);
    };

    // Enter прячет клавиатуру, вместе с ней закрывается список
    const handleSearchKeyDown = (event: KeyboardEvent<HTMLLabelElement>) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
            if (props.submitOnly && event.target.value.trim()) handleSearchSubmit(event.target.value.trim());
            event.target.blur();
        }
    };

    const handleHistoryPick = (search: string) => {
        handleSearchSubmit(search);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };

    const handleCategoryChange = (categoryId: string | undefined) => {
        setDraft((prev) => ({
            ...prev,
            categoryId,
        }));
    };

    const handleTagToggle = (tagId: string) => {
        setDraft((prev) => {
            const currentTagIds = prev.tagIds ?? [];

            const isSelected = currentTagIds.includes(tagId);

            const tagIds = isSelected
                ? currentTagIds.filter((id) => id !== tagId)
                : [...currentTagIds, tagId];

            return {
                ...prev,
                tagIds: tagIds.length > 0 ? tagIds : undefined,
            };
        });
    };

    const handleReset = () => {
        setDraft((prev) => ({ search: prev.search }));
    };

    const handleApply = () => {
        setFilters(draft);
        onOpenChange(false);
    };

    const bar = (
        <div className={styles.bar} ref={ref}>
            <SearchInput
                className={styles.search}
                value={filters.search ?? ""}
                onChange={props.submitOnly ? setQuery : handleSearchChange}
                placeholder={t('searchPlaceholder')}
                disabled={disabled}
                data-onboarding="search"
                delay={SEARCH_DELAY}
                onFocus={handleSearchFocus}
                onBlur={handleSearchBlur}
                onInput={(event) => setQuery((event.target as HTMLInputElement).value)}
                onKeyDown={handleSearchKeyDown}
            />

            <FilterButton
                buttonRef={filterButtonRef}
                className={clsx(styles.filter, desktop && styles.labelled)}
                withLabel={desktop}
                activeCount={activeCount}
                onClick={() => onOpenChange(true)}
                disabled={disabled}
                data-onboarding="filter"
            />

            <SearchHistory isOpen={isSearchFocused} query={query} onPick={handleHistoryPick} />
        </div>
    );

    return (
        <article className={barContainer ? styles.portalled : styles.filters}>
            {barContainer ? createPortal(bar, barContainer) : bar}
            <ActiveFilters
                preserveHeight={props.preserveFilterHeight}
                desktop={desktop}
                categories={categories}
                tags={tags}
                filters={filters}
                setFilters={setFilters}
                onFocusLost={() => filterButtonRef.current?.focus()}
            />

            <BottomSheet
                isOpen={isOpen}
                onClose={() => onOpenChange(false)}
                className={styles.sheet}
                title={t('title')}
                subtitle={t('subtitle')}
                footer={
                    <>
                        <OutlineButton
                            label={t('reset')}
                            onClick={handleReset}
                            disabled={getActiveFilterCount(draft) === 0 && !draft.sort}
                        />
                        <RegularButton
                            label={t('apply')}
                            onClick={handleApply}
                            // Активна, только когда в шторке что-то поменяли
                            disabled={isSameFilters(draft, filters)}
                        />
                    </>
                }
            >
                {/* На компьютере сортировка стоит рядом с заголовком страницы */}
                {!desktop && (
                    <section className={styles.section}>
                        <h3 className={styles.sectionTitle}>{t('home:sorting')}</h3>
                        <SegmentedControl
                            label={t('home:sorting')}
                            options={(['recent', 'time', 'name'] as const).map((id) => ({ id, label: t(`home:${id}`) }))}
                            value={draft.sort ?? 'recent'}
                            onChange={(sort) => setDraft((prev) => ({ ...prev, sort: sort === 'recent' ? undefined : sort }))}
                        />
                    </section>
                )}

                <section className={styles.section}>
                    <h3 className={styles.sectionTitle}>{t('categories')}</h3>
                    <ExpandableList
                        items={categories}
                        rows={COLLAPSED_ROWS}
                        isPinned={(category) => draft.categoryId === category.id}
                        className={styles.categories}
                        renderItem={(category) => {
                            const Icon = getCategoryIcon(category.iconName);

                            return (
                                <CategoryComponent
                                    key={category.id}
                                    label={category.name}
                                    icon={<Icon />}
                                    colorKey={getCategoryIconName(category.iconName).toLowerCase()}
                                    isActive={draft.categoryId === category.id}
                                    onClick={() =>
                                        handleCategoryChange(
                                            draft.categoryId === category.id
                                                ? undefined
                                                : category.id
                                        )
                                    }
                                />
                            );
                        }}
                    />
                </section>

                <section className={styles.section}>
                    <h3 className={styles.sectionTitle}>{t('tags')}</h3>
                    <ExpandableList
                        items={tags}
                        rows={COLLAPSED_ROWS}
                        isPinned={(tag) => draft.tagIds?.includes(tag.id) ?? false}
                        className={styles.tags}
                        renderItem={(tag) => (
                            <TagComponent
                                key={tag.id}
                                tag={tag}
                                clickHandler={handleTagToggle}
                                tagIsActive={draft.tagIds?.includes(tag.id) ?? false}
                            />
                        )}
                    />
                </section>
            </BottomSheet>
        </article>
    );
};

export default memo(RecipeFilters);
