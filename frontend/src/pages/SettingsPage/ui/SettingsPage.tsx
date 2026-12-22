import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AppRoute } from "@/app/router";
import { useUpdateSettings } from "@/entities/user";
import { LanguageSelect } from "@/features/select-language";
import MoonIcon from "@/shared/assets/icons/icon-moon.svg?react";
import SunIcon from "@/shared/assets/icons/icon-sun.svg?react";
import { getAnimations, setAnimations } from "@/shared/lib/animations";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { getTheme, setTheme, type Theme } from "@/shared/lib/theme";
import { IconButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { SectionCard } from "@/shared/ui/SectionCard";
import { SegmentedControl, type SegmentedOption } from "@/shared/ui/SegmentedControl";
import { Switch } from "@/shared/ui/Switch";
import { AppMenuButton } from "@/widgets/AppMenu";
import { BookPage } from "@/widgets/BookPage";

import { ThemePicker } from "./ThemePicker/ThemePicker";

import styles from "./SettingsPage.module.scss";

const SettingsPage = () => {
    const { t } = useTranslation(["settings", "common"]);
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";
    const goBack = useGoBack(AppRoute.Home);
    const [theme, setThemeState] = useState<Theme>(getTheme);
    const [animations, setAnimationsState] = useState(getAnimations);
    const { mutate: updateSettings } = useUpdateSettings();

    const themeOptions: SegmentedOption<Theme>[] = [
        { id: "light", label: t("appearance.light"), icon: <SunIcon /> },
        { id: "dark", label: t("appearance.dark"), icon: <MoonIcon /> },
    ];

    const handleThemeChange = (next: Theme) => {
        // Выбранная тема уже на экране: повторное нажатие только мигнуло бы переходом
        if (next === theme) return;

        setTheme(next);
        setThemeState(next);
        updateSettings({ theme: next });
    };

    const handleAnimationsChange = (enabled: boolean) => {
        setAnimations(enabled);
        setAnimationsState(enabled);
        updateSettings({ animations: enabled });
    };

    const languageCard = (
        <SectionCard mark="二" title={t("language.title")} description={t("language.description")}>
            <LanguageSelect />
        </SectionCard>
    );

    const motionCard = (
        <SectionCard mark="三" title={t("motion.title")} description={t("motion.description")}>
            <Switch
                label={t("motion.animations")}
                description={animations ? t("motion.on") : t("motion.off")}
                checked={animations}
                onChange={handleAnimationsChange}
            />
        </SectionCard>
    );

    return (
        <BookPage
            title={t("title")}
            width="overview"
            header={
                <PageHeader className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{t("title")}</h1>
                        <p className={styles.subtitle}>{t("subtitle")}</p>
                    </div>
                    {/* Телефон: страница из меню, вместо «Назад» тот же бургер. Внизу остаётся навигация */}
                    {mode === "phone" ? (
                        <AppMenuButton className={styles.back} />
                    ) : (
                        <IconButton
                            icon="back"
                            round
                            className={styles.back}
                            type="button"
                            aria-label={t("common:back")}
                            onClick={goBack}
                        />
                    )}
                </PageHeader>
            }
        >
            {isDesktop && <PageTitle title={t("title")} />}

            {isDesktop ? (
                <div className={styles.cards}>
                    <SectionCard
                        mark="一"
                        title={t("appearance.title")}
                        description={t("appearance.description")}
                        className={styles.appearance}
                    >
                        <ThemePicker
                            options={themeOptions}
                            value={theme}
                            onChange={handleThemeChange}
                            label={t("appearance.title")}
                        />
                    </SectionCard>
                    {languageCard}
                    {motionCard}
                </div>
            ) : (
                <>
                    <SectionCard mark="一" title={t("appearance.title")} description={t("appearance.description")}>
                        <SegmentedControl options={themeOptions} value={theme} onChange={handleThemeChange} />
                    </SectionCard>
                    {languageCard}
                    {motionCard}
                </>
            )}
        </BookPage>
    );
};

export default SettingsPage;
