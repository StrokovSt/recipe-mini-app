import type { MouseEventHandler } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, useMatch } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import logo from "@/shared/assets/images/logo.webp";
import logoDark from "@/shared/assets/images/logo-dark.webp";
import { AppMenuButton } from "@/widgets/AppMenu";

import styles from "./TabletNav.module.scss";

export function TabletNav({ onAddClick }: { onAddClick: MouseEventHandler<HTMLAnchorElement> }) {
    const { t } = useTranslation(["footer", "common"]);
    const recipe = useMatch(AppRoute.Recipe);

    return (
        <nav className={styles.nav} aria-label={t("library")}>
            <img className={styles.logo} src={logo} alt={t("common:appName")} />
            <img className={styles.dark} src={logoDark} alt={t("common:appName")} />
            <NavLink to={AppRoute.Home} data-onboarding="home" className={recipe ? styles.selected : undefined}>
                {t("collection")}
            </NavLink>
            <NavLink to={AppRoute.Sections} data-onboarding="sections">{t("sections")}</NavLink>
            <NavLink to={AppRoute.AddRecipe} data-onboarding="add" className={styles.add} onClick={onAddClick}>
                <span aria-hidden>＋</span> {t("add")}
            </NavLink>
            <AppMenuButton />
        </nav>
    );
}
