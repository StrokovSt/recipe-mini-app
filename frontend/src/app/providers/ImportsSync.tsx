import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useImports } from "@/entities/import";

// Следит за импортами на сервере: рецепт, распознанный, пока страницу перезагружали или на другом устройстве,
// сам становится черновиком. Код формы рецепта (он нужен, чтобы собрать черновик) качается, только когда такой
// импорт есть: на старте приложения он не нужен
export function ImportsSync() {
    const queryClient = useQueryClient();
    const { data } = useImports();

    useEffect(() => {
        if (!data?.some((item) => item.status === "done")) return;
        import("@/features/recipe-form").then(({ syncFinishedImports }) => syncFinishedImports(data, queryClient));
    }, [data, queryClient]);

    return null;
}
