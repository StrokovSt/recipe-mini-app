import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import logo from "@/shared/assets/images/logo.webp";
import logoDark from "@/shared/assets/images/logo-dark.webp";
import { AppMenuButton } from "@/widgets/AppMenu";

import styles from "./HomeHeading.module.scss";

interface HomeHeadingProps {
    count?: string;
    filtered?: boolean;
    // Дополнительные кнопки слева от меню
    actions?: ReactNode;
    // Кнопки неактивны, пока грузится список рецептов
    disabled?: boolean;
}

export function HomeHeading(props: HomeHeadingProps) {
    const { actions, disabled, count, filtered } = props;
    const { t } = useTranslation(["common", "home"]);

    return (
        <div className={styles.heading} data-compact={!!actions}>
            <h1 className={styles.title}>
                <img className={styles.logo} src={logo} alt={t("appName")} loading="lazy" />
                <img className={styles.logoDark} src={logoDark} alt={t("appName")} loading="lazy" />
            </h1>
            {count && !actions && (
                <div className={styles.count}>
                    <span>{filtered ? t("home:found") : t("home:inBook")}</span>
                    <strong>{count}</strong>
                </div>
            )}
            <div className={styles.actions}>
                {actions}
                <AppMenuButton disabled={disabled} />
            </div>
        </div>
    );
}
