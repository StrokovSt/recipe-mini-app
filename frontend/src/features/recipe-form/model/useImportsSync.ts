import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useImports } from "@/entities/import";

import { syncFinishedImports } from "./useImportRecipe";

// Следит за импортами на сервере: рецепт, распознанный пока страницу перезагружали или на другом устройстве,
// сам становится черновиком. Список обновляется, только пока что-то распознаётся
export function useImportsSync() {
    const queryClient = useQueryClient();
    const { data } = useImports();

    useEffect(() => {
        if (data) syncFinishedImports(data, queryClient);
    }, [data, queryClient]);
}
