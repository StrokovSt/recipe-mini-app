import type { QueryClient } from "@tanstack/react-query";

import { draftsQuery } from "@/entities/draft";
import { recipesQuery } from "@/entities/recipe";

import { AppRoute } from "./routes";

const LISTS: Partial<Record<string, readonly unknown[]>> = {
    [AppRoute.Home]: recipesQuery.queryKey,
    [AppRoute.Drafts]: draftsQuery.queryKey,
};

// На странице вместо списка карточка с котиком: рецептов или черновиков ещё нет
export const isEmptyPage = (client: QueryClient, pathname: string) => {
    const queryKey = LISTS[pathname];
    return !!queryKey && client.getQueryData<unknown[]>(queryKey)?.length === 0;
};
