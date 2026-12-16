import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import AddIcon from "@/shared/assets/icons/icon-add.svg?react";
import { impactHaptic } from "@/shared/lib/haptic";

import styles from "./AddRecipeLink.module.scss";

export function AddRecipeLink({ className }: { className?: string }) {
    const { t } = useTranslation("footer");

    return (
        <Link
            className={clsx(styles.add, className)}
            to={AppRoute.AddRecipe}
            data-onboarding="add"
            onClick={impactHaptic}
        >
            <AddIcon aria-hidden />
            {t("add")}
        </Link>
    );
}
