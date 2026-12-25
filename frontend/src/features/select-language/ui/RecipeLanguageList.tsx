import { useTranslation } from "react-i18next";

import type { Language } from "@/shared/config/i18n";

import { useRecipeLanguage } from "../model/useRecipeLanguage";
import { LanguageOptions } from "./LanguageOptions";

interface RecipeLanguageListProps {
    compact?: boolean;
    onSelect?: () => void;
}

// Язык рецептов: на нём распознаются новые рецепты и называются базовые разделы и теги
export const RecipeLanguageList = ({ compact, onSelect }: RecipeLanguageListProps) => {
    const { t, i18n } = useTranslation("settings");
    const { value, setValue } = useRecipeLanguage();

    const handleSelect = (language: Language | null) => {
        onSelect?.();
        if (language !== value) setValue(language);
    };

    return (
        <LanguageOptions
            label={t("recipeLanguage.title")}
            value={value}
            auto={{ name: t("recipeLanguage.asInterface"), language: i18n.language }}
            compact={compact}
            onSelect={handleSelect}
        />
    );
};
