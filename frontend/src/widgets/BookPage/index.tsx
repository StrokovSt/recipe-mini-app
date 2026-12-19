import { type ComponentProps, useState } from "react";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import { useCategories } from "@/entities/category";
import { filtersToSearch } from "@/entities/recipe";
import { useTags } from "@/entities/tag";
import { useLayoutMode } from "@/shared/lib/layout";
import { PageHeader } from "@/shared/ui/PageHeader";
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

export function BookPage({ header, ...props }: Omit<ComponentProps<typeof PageWrapper>, "book">) {
    const mode = useLayoutMode();
    const desktop = mode === "desktop" || mode === "wide";

    return <PageWrapper {...props} book={desktop} header={desktop ? <CollectionHeader /> : header} />;
}
