import { useTranslation } from "react-i18next";

import { useUpdateSettings } from "@/entities/user";
import type { Language } from "@/shared/config/i18n";
import { setLanguage } from "@/shared/lib/i18n";

import { LanguageOptions } from "./LanguageOptions";

interface LanguageListProps {
    compact?: boolean;
    onSelect?: () => void;
}

// Язык интерфейса
export const LanguageList = ({ compact, onSelect }: LanguageListProps) => {
    const { t, i18n } = useTranslation("settings");
    const { mutate: updateSettings } = useUpdateSettings();

    const handleSelect = (language: Language) => {
        onSelect?.();
        if (language === i18n.language) return;

        void setLanguage(language);
        updateSettings({ language });
    };

    return <LanguageOptions label={t("language.title")} value={i18n.language as Language} compact={compact} onSelect={handleSelect} />;
};
