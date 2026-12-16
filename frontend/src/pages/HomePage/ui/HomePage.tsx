import { type ComponentType, type Dispatch, type SetStateAction, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { useCategories } from "@/entities/category";
import { useRecipes } from '@/entities/recipe';
import type { GetRecipesProps } from '@/entities/recipe/types';
import { useTags } from '@/entities/tag';
import { AddRecipeLink } from '@/features/add-recipe';
import { Onboarding } from '@/features/onboarding';
import ResetIcon from '@/shared/assets/icons/icon-reset.svg?react';
import { useIsHiddenBehind } from '@/shared/lib/hooks';
import { useLayoutMode } from '@/shared/lib/layout';
import { useLoader } from '@/shared/ui/GlobalLoader';
import { LoadErrorMessage } from '@/shared/ui/Message';
import { PageHeader, usePageHeaderBar } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { PageWrapper } from '@/shared/ui/PageWrapper';
import { FilterButton, getActiveFilterCount, RecipeFilters } from '@/widgets/RecipeFilters';
import { RecipeList } from '@/widgets/RecipeList';

import { CategoryStrip } from './CategoryStrip/CategoryStrip';
import { EmptyActions } from './EmptyActions/EmptyActions';
import { HomeHeading } from './HomeHeading/HomeHeading';
import { TabletPanes } from './TabletPanes';

import styles from './HomePage.module.scss';

// Один элемент на все отрисовки: список обёрнут в memo и не перерисовывается из-за новых кнопок
const EMPTY_ACTIONS = <EmptyActions />;

const HomePage = ({ reader }: { reader?: ComponentType<{ id: string }> }) => {
    // Поиск, категория и теги живут в адресе: на главную ведут плитки разделов, а после возврата назад всё на месте
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const { id } = useParams();

    const filters = useMemo<GetRecipesProps>(() => {
        const tagIds = searchParams.getAll('tag');

        return {
            search: searchParams.get('search') ?? undefined,
            categoryId: searchParams.get('category') ?? undefined,
            tagIds: tagIds.length > 0 ? tagIds : undefined,
        };
    }, [searchParams]);

    const setFilters: Dispatch<SetStateAction<GetRecipesProps>> = (action) => {
        const next = typeof action === 'function' ? action(filters) : action;
        const params = new URLSearchParams();

        if (next.search) params.set('search', next.search);
        if (next.categoryId) params.set('category', next.categoryId);
        next.tagIds?.forEach((id) => params.append('tag', id));

        if (params.toString() === searchParams.toString()) return;
        if (reader && id) navigate({ pathname: '/', search: params.toString() }, { replace: true });
        else setSearchParams(params, { replace: true });
    };
    const [isFiltersOpen, setIsFiltersOpen] = useState(false);
    const { t } = useTranslation(['home', 'sections', 'filters']);
    // Компьютер: поиск в шапке, под ней ряд категорий, заголовок раздела и живая сетка
    const mode = useLayoutMode();
    const isDesktop = mode === 'desktop' || mode === 'wide';
    const [searchSlot, setSearchSlot] = useState<HTMLDivElement | null>(null);
    const { data: recipes, isLoading: isRecipesLoading, isError, isPaused, isFetching, refetch } = useRecipes(filters);
    const { data: categories = [], isLoading: isCategoriesLoading } = useCategories();
    const { data: tags = [], isLoading: isTagsLoading } = useTags();
    // Страница появляется целиком, когда пришли и рецепты, и разделы с тегами: иначе ряды разделов и тегов вставали бы позже и сдвигали сетку
    const isLoading = isRecipesLoading || isCategoriesLoading || isTagsLoading;

    // Когда поиск с фильтрами уходит под шапку, кнопка фильтров появляется в шапке
    const headerBar = usePageHeaderBar();
    const filtersRef = useRef<HTMLElement>(null);
    const isFiltersHidden = useIsHiddenBehind(filtersRef, headerBar);

    // Список не пришёл (сервер не ответил или нет сети): вместо «Рецептов пока нет» — ошибка и «Повторить»
    const isFailed = !recipes && (isError || isPaused);

    // Глобальный котик: первая загрузка списка (страница ждёт за ним) и «Повторить» после ошибки.
    // Фильтры отбирают рецепты из уже загруженного списка, им котик не нужен
    useLoader(isLoading || (isFailed && isFetching));
    if (isLoading) {
        return isDesktop || reader ? null : (
            <PageHeader>
                <HomeHeading disabled />
            </PageHeader>
        );
    }

    const hasFilters = Boolean(filters.search) || getActiveFilterCount(filters) > 0;

    const search = (
        <RecipeFilters
            ref={filtersRef}
            categories={categories}
            tags={tags}
            setFilters={setFilters}
            filters={filters}
            isOpen={isFiltersOpen}
            onOpenChange={setIsFiltersOpen}
            barContainer={isDesktop ? searchSlot : undefined}
            tablet={!!reader}
        />
    );

    if (reader) {
        return (
            <TabletPanes reader={reader} id={id} firstId={recipes?.[0]?.id}>
                {search}
                {isFailed ? <LoadErrorMessage onRetry={() => refetch()} /> : (
                    <RecipeList
                        recipes={recipes ?? []}
                        isFiltered={hasFilters}
                        emptyAction={EMPTY_ACTIONS}
                        selection={{ id, search: searchParams.toString() }}
                    />
                )}
            </TabletPanes>
        );
    }

    return (
        <PageWrapper
            className={isDesktop && hasFilters && recipes?.length === 0 ? styles.noResults : styles.page}
            header={
                isDesktop ? (
                    <PageHeader search={<div ref={setSearchSlot} className={styles.searchSlot} />} />
                ) : (
                    <PageHeader>
                        <HomeHeading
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
                        inline
                        title={hasFilters ? t('searchCookbook') : t('cookbook')}
                        hint={recipes && recipes.length > 0 ? t('sections:recipeCount', { count: recipes.length }) : undefined}
                    >
                        <AddRecipeLink />
                    </PageTitle>
                    <CategoryStrip categories={categories} filters={filters} setFilters={setFilters} />
                </>
            )}
            {search}
            {isFailed ? (
                <LoadErrorMessage onRetry={() => refetch()} />
            ) : (
                <RecipeList
                    recipes={recipes ?? []}
                    isFiltered={hasFilters}
                    emptyAction={EMPTY_ACTIONS}
                    isBento={isDesktop}
                    filteredAction={isDesktop && (
                        <button type="button" className={styles.reset} onClick={() => setFilters({})}>
                            <ResetIcon aria-hidden />
                            {t('allRecipes')}
                        </button>
                    )}
                />
            )}
            <Onboarding />
        </PageWrapper>
    );
};

export default HomePage;
