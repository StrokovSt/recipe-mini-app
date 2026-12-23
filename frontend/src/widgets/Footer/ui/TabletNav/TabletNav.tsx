import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { NavLink, useMatch } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import { AddRecipeLink } from "@/features/add-recipe";
import logo from "@/shared/assets/images/logo.webp";
import logoDark from "@/shared/assets/images/logo-dark.webp";
import { AppMenuButton } from "@/widgets/AppMenu";

import { useScrollTopOnActive } from "../../lib/useScrollTopOnActive";

import styles from "./TabletNav.module.scss";

export function TabletNav() {
    const { t } = useTranslation(["footer", "common"]);
    const recipe = useMatch(AppRoute.Recipe);
    const scrollTopOnActive = useScrollTopOnActive();

    return (
        <nav className={styles.nav} aria-label={t("library")}>
            <img className={styles.logo} src={logo} alt={t("common:appName")} />
            <img className={styles.dark} src={logoDark} alt={t("common:appName")} />
            <NavLink
                to={AppRoute.Home}
                data-onboarding="home"
                onClick={scrollTopOnActive(AppRoute.Home)}
                className={clsx(styles.tab, recipe && styles.selected)}
            >
                {t("collection")}
            </NavLink>
            <NavLink
                to={AppRoute.Sections}
                data-onboarding="sections"
                onClick={scrollTopOnActive(AppRoute.Sections)}
                className={styles.tab}
            >
                {t("sections")}
            </NavLink>
            <AddRecipeLink compact={false} />
            <AppMenuButton />
        </nav>
    );
}
