import clsx from "clsx";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation, useMatch, useSearchParams } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import { getCategoryIcon, useCategories } from "@/entities/category";
import { useMe } from "@/entities/user";
import { AddRecipeLink } from "@/features/add-recipe";
import CollectionIcon from "@/shared/assets/icons/icon-collection.svg?react";
import DraftIcon from "@/shared/assets/icons/icon-edit.svg?react";
import SectionsIcon from "@/shared/assets/icons/icon-sections.svg?react";
import logo from "@/shared/assets/images/logo.webp";
import logoDark from "@/shared/assets/images/logo-dark.webp";
import { usePageHeaderBar } from "@/shared/ui/PageHeader";
import { AppMenu } from "@/widgets/AppMenu";

import styles from "./SideNav.module.scss";

interface SideNavProps {
    hasAction: boolean;
}

export function SideNav({ hasAction }: SideNavProps) {
    const { t } = useTranslation(["footer", "common", "recipeForm", "home"]);
    const [expanded, setExpanded] = useState(true);
    const { data: user } = useMe();
    const bar = usePageHeaderBar();
    const { pathname } = useLocation();
    const [params] = useSearchParams();
    const categorySelected = expanded && pathname === AppRoute.Home && params.has("category");
    const recipe = useMatch(AppRoute.Recipe);
    const draft = useMatch(AppRoute.Draft);
    const links = [
        { to: AppRoute.Home, icon: CollectionIcon, label: t("collection"), target: "home", active: recipe },
        { to: AppRoute.Drafts, icon: DraftIcon, label: t("recipeForm:drafts.title"), active: draft },
        { to: AppRoute.Sections, icon: SectionsIcon, label: t("sections"), target: "sections" },
    ];

    return (
        <>
            {bar && createPortal(
                <>
                    <div className={styles.brand}>
                        <button
                            type="button"
                            aria-controls="desktop-library"
                            aria-label={expanded ? t("collapse") : t("expand")}
                            aria-expanded={expanded}
                            onClick={() => setExpanded(!expanded)}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                                <rect x="3" y="4" width="18" height="16" rx="3" />
                                <path d="M9 4v16" />
                            </svg>
                        </button>
                        <Link to={AppRoute.Home} aria-label={t("common:appName")}>
                            <img className={styles.logo} src={logo} alt="" />
                            <img className={styles.dark} src={logoDark} alt="" />
                        </Link>
                    </div>
                    <div className={styles.profile}>
                        <AppMenu desktop />
                    </div>
                </>,
                bar
            )}
            <div className={styles.margin} aria-hidden="true" lang="ja">
                家庭料理の記録<span>心</span>
            </div>
            <aside id="desktop-library" data-expanded={expanded} className={styles.side}>
                {!hasAction && pathname !== AppRoute.AddRecipe && <AddRecipeLink compact={!expanded} />}
                <nav aria-label={t("library")}>
                    {links.map(({ to, icon: Icon, label, target, active }) => (
                        <NavLink
                            key={to}
                            to={to}
                            data-onboarding={target}
                            aria-label={expanded ? undefined : label}
                            title={expanded ? undefined : label}
                            className={({ isActive }) => clsx(
                                styles.link,
                                (isActive || active) && !(target === "home" && categorySelected) && styles.active
                            )}
                        >
                            <Icon aria-hidden />
                            <span>{label}</span>
                            {target === "home" && user && <small>{user.recipeCount}</small>}
                        </NavLink>
                    ))}
                </nav>
                <CategoryLinks expanded={expanded} search={pathname === AppRoute.Home ? params : undefined} />
            </aside>
        </>
    );
}

function CategoryLinks({ expanded, search }: { expanded: boolean; search?: URLSearchParams }) {
    const { t } = useTranslation("home");
    const { data: categories = [] } = useCategories();
    const selected = search?.get("category");

    const populated = categories.filter(category => category.recipeCount !== 0);
    if (!populated.length) return null;

    return (
        <nav className={styles.categories} aria-label={t("categories")} inert={!expanded}>
            <h2>{t("categories")}</h2>
            {populated.map(({ id, name, iconName, recipeCount }) => {
                const Icon = getCategoryIcon(iconName);
                const params = new URLSearchParams(search);
                if (id === selected) params.delete("category");
                else params.set("category", id);

                return (
                    <Link
                        key={id}
                        to={{ pathname: AppRoute.Home, search: params.toString() }}
                        replace={!!search}
                        aria-current={id === selected || undefined}
                        className={clsx(styles.link, id === selected && styles.active)}
                    >
                        <Icon aria-hidden />
                        <span>{name}</span>
                        {recipeCount != null && <small>{recipeCount}</small>}
                    </Link>
                );
            })}
        </nav>
    );
}
