import { type ComponentType, type Dispatch, lazy, type SetStateAction, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { useCategories } from "@/entities/category";
import { filtersToSearch, useRecipes } from '@/entities/recipe';
import type { CollectionFilters } from '@/entities/recipe/types';
import { useTags } from '@/entities/tag';
import { useMe } from '@/entities/user';
import { Onboarding } from '@/features/onboarding';
import ResetIcon from '@/shared/assets/icons/icon-reset.svg?react';
import { useIsHiddenBehind } from '@/shared/lib/hooks';
import { useLayoutMode } from '@/shared/lib/layout';
import { useLoader } from '@/shared/ui/GlobalLoader';
import { LoadErrorMessage, MessageButton } from '@/shared/ui/Message';
import { PageHeader, usePageHeaderBar } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { PageWrapper } from '@/shared/ui/PageWrapper';
import { SectionHeading } from '@/shared/ui/SectionHeading';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { FilterButton, getActiveFilterCount, RecipeFilters } from '@/widgets/RecipeFilters';
import { RecipeList } from '@/widgets/RecipeList';

import { CategoryStrip } from './CategoryStrip/CategoryStrip';
import { EmptyActions } from './EmptyActions/EmptyActions';
import { HomeHeading } from './HomeHeading/HomeHeading';
import { TabletPanes } from './TabletPanes';

import styles from './HomePage.module.scss';

// Один элемент на все отрисовки: список обёрнут в memo и не перерисовывается из-за новых кнопок
const EMPTY_ACTIONS = <EmptyActions />;

// Форма и схема валидации нужны только на компьютере с доступным импортом.
const QuickImport = lazy(() => import('./QuickImport').then(m => ({ default: m.QuickImport })));

function DesktopImport() {
    const { data: user } = useMe();
    if (!user || user.aiEnabled === false || (user.recipeLimit != null && user.recipeCount >= user.recipeLimit)) return null;

    return (
        <Suspense fallback={<div className={styles.importPlaceholder} aria-hidden />}>
            <QuickImport />
        </Suspense>
    );
}

const HomePage = ({ reader }: { reader?: ComponentType<{ id: string }> }) => {
    // Поиск, категория и теги живут в адресе: на главную ведут плитки разделов, а после возврата назад всё на месте
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const { id } = useParams();

    const filters = useMemo<CollectionFilters>(() => {
        const tagIds = searchParams.getAll('tag');
        const sort = searchParams.get('sort');

        return {
            search: searchParams.get('search') ?? undefined,
            categoryId: searchParams.get('category') ?? undefined,
            tagIds: tagIds.length > 0 ? tagIds : undefined,
            sort: sort === 'time' || sort === 'name' ? sort : undefined,
        };
    }, [searchParams]);

    const setFilters: Dispatch<SetStateAction<CollectionFilters>> = (action) => {
        const next = typeof action === 'function' ? action(filters) : action;
        const params = filtersToSearch(next);

        if (params.toString() === searchParams.toString()) return;
        if (reader && id) navigate({ pathname: '/', search: params.toString() }, { replace: true });
        else setSearchParams(params, { replace: true });
    };
    const [isFiltersOpen, setIsFiltersOpen] = useState(false);
    const { t, i18n } = useTranslation(['home', 'sections', 'filters']);
    // Компьютер: поиск в шапке, под ней ряд категорий, заголовок раздела и живая сетка
    const mode = useLayoutMode();
    const isDesktop = mode === 'desktop' || mode === 'wide';
    const [searchSlot, setSearchSlot] = useState<HTMLDivElement | null>(null);
    const { data: recipes, isLoading: isRecipesLoading, error, isError, isPaused, isFetching, refetch } = useRecipes(filters);
    const orderedRecipes = useMemo(() => {
        if (!recipes || !filters.sort) return recipes;
        if (filters.sort === 'time') {
            const duration = (r: typeof recipes[number]) => ((r.prepTime ?? 0) + (r.cookTime ?? 0)) || Infinity;
            return [...recipes].sort((a, b) => duration(a) - duration(b));
        }
        const collator = new Intl.Collator(i18n.language, { sensitivity: 'base', numeric: true });
        return [...recipes].sort((a, b) => collator.compare(a.title, b.title));
    }, [recipes, filters.sort, i18n.language]);
    const { data: categories = [], isLoading: isCategoriesLoading } = useCategories();
    const { data: tags = [], isLoading: isTagsLoading } = useTags();
    // Страница появляется целиком, когда пришли и рецепты, и разделы с тегами: иначе ряды разделов и тегов вставали бы позже и сдвигали сетку
    const isLoading = isRecipesLoading || isCategoriesLoading || isTagsLoading;

    // Когда поиск с фильтрами уходит под шапку, кнопка фильтров появляется в шапке
    const headerBar = usePageHeaderBar();
    const [searchBar, setSearchBar] = useState<HTMLDivElement | null>(null);
    const isFiltersHidden = useIsHiddenBehind(searchBar, headerBar);

    // Список не пришёл (сервер не ответил или нет сети): вместо «Рецептов пока нет» — ошибка и «Повторить»
    const isFailed = !recipes && (isError || isPaused);

    // Глобальный котик: первая загрузка списка (страница ждёт за ним) и «Повторить» после ошибки.
    // Фильтры отбирают рецепты из уже загруженного списка, им котик не нужен
    useLoader(isLoading || (isFailed && isFetching), {
        label: t('loadingTitle'),
        description: t('loadingText'),
    });
    if (isLoading) {
        return isDesktop || reader ? null : (
            <PageHeader>
                <HomeHeading disabled />
            </PageHeader>
        );
    }

    const hasFilters = Boolean(filters.search) || getActiveFilterCount(filters) > 0;
    const recipeCount = recipes && t('sections:recipeCount', { count: recipes.length });
    const title = hasFilters ? t('searchCookbook') : t('cookbook');

    const resetFilters = (
        <MessageButton
            icon={<ResetIcon aria-hidden />}
            label={t('allRecipes')}
            onClick={() => {
                // Кнопка исчезнет вместе с сообщением, фокус остаётся на странице
                document.querySelector('main')?.focus({ preventScroll: true });
                setFilters({ sort: filters.sort });
            }}
        />
    );

    const search = (
        <RecipeFilters
            ref={mode === 'phone' ? setSearchBar : undefined}
            categories={categories}
            tags={tags}
            setFilters={setFilters}
            filters={filters}
            isOpen={isFiltersOpen}
            onOpenChange={setIsFiltersOpen}
            barContainer={searchSlot}
            desktop={isDesktop}
            preserveFilterHeight={recipes?.length === 0}
        />
    );

    if (reader) {
        return (
            <TabletPanes title={title} reader={reader} id={id} firstId={orderedRecipes?.[0]?.id}>
                <PageHeader searchRef={setSearchSlot}>
                    <SectionHeading title={title} hint={recipeCount} />
                </PageHeader>
                {search}
                {isFailed ? <LoadErrorMessage error={error} onRetry={() => refetch()} /> : (
                    <RecipeList
                        recipes={orderedRecipes ?? []}
                        isFiltered={hasFilters}
                        emptyAction={EMPTY_ACTIONS}
                        filteredAction={resetFilters}
                        selection={{ id, search: searchParams.toString() }}
                    />
                )}
            </TabletPanes>
        );
    }

    return (
        <PageWrapper
            title={title}
            book={isDesktop}
            className={styles.page}
            header={
                isDesktop ? (
                    <PageHeader searchRef={setSearchSlot} />
                ) : (
                    <PageHeader>
                        <HomeHeading
                            count={recipeCount}
                            filtered={hasFilters}
                            actions={
                                isFiltersHidden && (
                                    <FilterButton
                                        round
                                        className={styles.filterButton}
                                        activeCount={getActiveFilterCount(filters)}
                                        onClick={() => setIsFiltersOpen(true)}
                                    />
                                )
                            }
                        />
                    </PageHeader>
                )
            }
        >
            {isDesktop && (
                <>
                    <PageTitle
                        title={title}
                        hint={recipes?.length ? recipeCount : undefined}
                    >
                        <SegmentedControl
                            variant="book"
                            label={t('sorting')}
                            options={(['recent', 'time', 'name'] as const).map(id => ({ id, label: t(id) }))}
                            value={filters.sort ?? 'recent'}
                            onChange={next => setFilters(prev => ({ ...prev, sort: next === 'recent' ? undefined : next }))}
                        />
                    </PageTitle>
                    <DesktopImport />
                    <CategoryStrip categories={categories} filters={filters} setFilters={setFilters} />
                </>
            )}
            {search}
            {isFailed ? (
                <LoadErrorMessage error={error} onRetry={() => refetch()} />
            ) : (
                <RecipeList
                    recipes={orderedRecipes ?? []}
                    isFiltered={hasFilters}
                    emptyAction={EMPTY_ACTIONS}
                    isBento={isDesktop}
                    filteredAction={resetFilters}
                />
            )}
            <Onboarding />
        </PageWrapper>
    );
};

export default HomePage;
