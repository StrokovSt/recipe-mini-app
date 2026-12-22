import clsx from "clsx";
import { type ReactNode } from "react";
import { Link } from "react-router-dom";

import MoreIcon from "@/shared/assets/icons/icon-more.svg?react";
import { Dropdown, type DropdownItem } from "@/shared/ui/Dropdown";

import styles from "./Tile.module.scss";

interface TileProps {
    icon: ReactNode;
    title: string;
    to: string;
    subtitle?: ReactNode;
    menu: DropdownItem[];
    menuLabel: string;
    className?: string;
}

// Ссылка и меню разделены, чтобы действия с карточкой не открывали её.
export const Tile = (props: TileProps) => {
    const { icon, title, to, subtitle, menu, menuLabel, className } = props;
    const single = menu.length === 1 ? menu[0] : undefined;
    // Кружок кистью рисуется при наведении, одинаково у «⋯» и у единственного действия
    const trigger = (
        <>
            {single?.icon ?? <MoreIcon aria-hidden />}
            <svg className={styles.ring} viewBox="0 0 40 40" fill="none" aria-hidden>
                <circle cx="20" cy="20" r="18.5" pathLength="1" />
            </svg>
        </>
    );

    return (
        <article className={clsx(styles.tile, className)}>
            <Link to={to} className={styles.link} aria-label={title}>
                <span className={styles.icon} aria-hidden>{icon}</span>
                <span className={styles.text}>
                    <b>{title}</b>
                    {subtitle && <small>{subtitle}</small>}
                </span>
            </Link>
            {single ? (
                <button type="button" className={styles.seal} aria-label={single.label} onClick={single.onClick}>
                    {trigger}
                </button>
            ) : (
                <Dropdown
                    trigger={
                        <button type="button" className={styles.seal} aria-label={menuLabel}>
                            {trigger}
                        </button>
                    }
                    items={menu}
                />
            )}
        </article>
    );
};
