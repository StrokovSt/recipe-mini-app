import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import { useCategories } from "@/entities/category";
import { filtersToSearch } from "@/entities/recipe";
import { useTags } from "@/entities/tag";
import { useLayoutMode } from "@/shared/lib/layout";
import { Message, MessageButton } from "@/shared/ui/Message";
import { PageHeader } from "@/shared/ui/PageHeader";
import { TitlePlaceContext } from "@/shared/ui/PageTitle";
import { PageWrapper } from "@/shared/ui/PageWrapper";
import { RecipeFilters } from "@/widgets/RecipeFilters";

// Вне коллекции переходим к результатам только после подтверждения поиска или фильтров.
function CollectionHeader() {
    const navigate = useNavigate();
    const [search, setSearch] = useState<HTMLDivElement | null>(null);
    const [open, setOpen] = useState(false);
    const { data: categories = [] } = useCategories();
    const { data: tags = [] } = useTags();

    return (
        <>
            <PageHeader searchRef={setSearch} />
            {search && (
                <RecipeFilters
                    desktop
                    submitOnly
                    barContainer={search}
                    categories={categories}
                    tags={tags}
                    filters={{}}
                    isOpen={open}
                    onOpenChange={setOpen}
                    setFilters={action => {
                        const next = typeof action === "function" ? action({}) : action;
                        navigate({ pathname: AppRoute.Home, search: filtersToSearch(next).toString() });
                    }}
                />
            )}
        </>
    );
}

export function BookNotFound({ kind }: { kind: "page" | "recipe" }) {
    const { t } = useTranslation(["common", "recipe", "footer"]);
    const navigate = useNavigate();
    const isRecipe = kind === "recipe";

    return (
        <Message
            illustration={isRecipe ? "warning" : "lost"}
            title={isRecipe ? t("recipe:notFound.title") : t("notFound.title")}
            text={isRecipe ? t("recipe:notFound.text") : t("notFound.text")}
            action={
                <>
                    <MessageButton label={t("footer:collection")} onClick={() => navigate(AppRoute.Home)} />
                    <MessageButton secondary label={t("footer:add")} onClick={() => navigate(AppRoute.AddRecipe)} />
                </>
            }
        />
    );
}

interface BookPageProps extends Omit<ComponentProps<typeof PageWrapper>, "book"> {
    // Компьютер: страница, где рецепты не ищут. Вместо поиска в шапке её название с кнопками, и контент начинается выше
    noSearch?: boolean;
}

export function BookPage({ header, noSearch, ...props }: BookPageProps) {
    const mode = useLayoutMode();
    const desktop = mode === "desktop" || mode === "wide";

    const [titlePlace, setTitlePlace] = useState<HTMLDivElement | null>(null);

    const desktopHeader = noSearch ? <PageHeader titleRef={setTitlePlace} /> : <CollectionHeader />;

    // Обёртка одна для всех раскладок: иначе при смене ширины окна страница создавалась бы заново и теряла введённое
    return (
        <TitlePlaceContext value={desktop && noSearch ? titlePlace : undefined}>
            <PageWrapper {...props} book={desktop} header={desktop ? desktopHeader : header} />
        </TitlePlaceContext>
    );
}
