import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateSettings } from "@/entities/user";
import MoonIcon from "@/shared/assets/icons/icon-moon.svg?react";
import SunIcon from "@/shared/assets/icons/icon-sun.svg?react";
import { getTheme, setTheme, type Theme } from "@/shared/lib/theme";
import type { SegmentedOption } from "@/shared/ui/SegmentedControl";

// Тема для переключателя: варианты, выбранная и смена с сохранением в профиль
export const useThemeSetting = () => {
    const { t } = useTranslation("settings");
    const [value, setValue] = useState<Theme>(getTheme);
    const { mutate: updateSettings } = useUpdateSettings();

    const options: SegmentedOption<Theme>[] = [
        { id: "light", label: t("appearance.light"), icon: <SunIcon /> },
        { id: "dark", label: t("appearance.dark"), icon: <MoonIcon /> },
    ];

    const onChange = (next: Theme) => {
        // Выбранная тема уже на экране: повторное нажатие только мигнуло бы переходом
        if (next === value) return;

        setTheme(next);
        setValue(next);
        updateSettings({ theme: next });
    };

    return { options, value, onChange };
};
