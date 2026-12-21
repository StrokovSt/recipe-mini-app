import { useTranslation } from "react-i18next";
import { Link, useMatch } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import AddIcon from "@/shared/assets/icons/icon-add.svg?react";
import { impactHaptic } from "@/shared/lib/haptic";

import styles from "./AddRecipeLink.module.scss";

export function AddRecipeLink({ compact }: { compact: boolean }) {
    const { t } = useTranslation("footer");

    const current = useMatch(AppRoute.AddRecipe);
    const creating = useMatch(AppRoute.CreateRecipe);
    const importing = useMatch(AppRoute.ImportRecipe);

    return (
        <Link
            className={styles.add}
            aria-label={t("add")}
            title={compact ? t("add") : undefined}
            data-compact-link={compact}
            to={AppRoute.AddRecipe}
            data-onboarding="add"
            aria-current={current ? "page" : creating || importing ? "step" : undefined}
            onClick={event => current ? event.preventDefault() : impactHaptic()}
        >
            <AddIcon aria-hidden />
            <span>{t("add")}</span>
        </Link>
    );
}
