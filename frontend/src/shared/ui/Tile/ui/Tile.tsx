import clsx from "clsx";
import { type ReactNode } from "react";
import { Link } from "react-router-dom";

import { SealButton } from "@/shared/ui/Buttons";
import { Dropdown, type DropdownItem } from "@/shared/ui/Dropdown";

import styles from "./Tile.module.scss";

interface TileProps {
    icon: ReactNode;
    title: string;
    to: string;
    subtitle?: ReactNode;
    linkDescription?: string;
    menu: DropdownItem[];
    menuLabel: string;
    className?: string;
}

// Ссылка и меню разделены, чтобы действия с карточкой не открывали её.
export const Tile = (props: TileProps) => {
    const { icon, title, to, subtitle, linkDescription, menu, menuLabel, className } = props;
    const single = menu.length === 1 ? menu[0] : undefined;

    return (
        <article className={clsx(styles.tile, className)}>
            <Link to={to} className={styles.link} aria-label={title} aria-description={linkDescription}>
                <span className={styles.icon} aria-hidden>{icon}</span>
                <span className={styles.text}>
                    <b>{title}</b>
                    {subtitle && <small>{subtitle}</small>}
                </span>
            </Link>
            {single ? (
                <SealButton aria-label={single.label} onClick={single.onClick}>{single.icon}</SealButton>
            ) : (
                <Dropdown trigger={<SealButton aria-label={menuLabel} />} items={menu} />
            )}
        </article>
    );
};
