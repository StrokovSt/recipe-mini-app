import { isLanguage } from "@recipe/common";

import { useMe, useUpdateSettings } from "@/entities/user";
import type { Language } from "@/shared/config/i18n";

// Язык рецептов из аккаунта, null — как в интерфейсе. Пока сервер отвечает, показываем то, что нажали
export const useRecipeLanguage = () => {
    const { data: user } = useMe();
    const { mutate, variables, isPending } = useUpdateSettings();
    const saved = isPending ? variables?.recipeLanguage : user?.recipeLanguage;

    return {
        value: isLanguage(saved) ? saved : null,
        setValue: (recipeLanguage: Language | null) => mutate({ recipeLanguage }),
    };
};
