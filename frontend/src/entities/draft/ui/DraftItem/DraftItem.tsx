import { memo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import type { DraftSummary } from "@recipe/common";

import DeleteIcon from "@/shared/assets/icons/icon-delete.svg?react";
import EditIcon from "@/shared/assets/icons/icon-edit.svg?react";
import ImageIcon from "@/shared/assets/icons/icon-image.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { Tile } from "@/shared/ui/Tile";

import styles from "./DraftItem.module.scss";

const SECTION_COUNT = 3;

interface DraftItemProps {
    draft: DraftSummary;
    // Куда ведёт плитка
    to: string;
    onDelete: (draft: DraftSummary) => void;
}

const DraftItem = (props: DraftItemProps) => {
    const { draft, to, onDelete } = props;
    const { t, i18n } = useTranslation(["recipeForm", "common"]);
    const navigate = useNavigate();
    const title = draft.title || t("drafts.untitled");

    const updatedAt = new Date(draft.updatedAt);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const isToday = updatedAt.toDateString() === today.toDateString();
    const isYesterday = updatedAt.toDateString() === yesterday.toDateString();
    const day = isToday || isYesterday
        ? new Intl.RelativeTimeFormat(i18n.language, { numeric: "auto" }).format(isToday ? 0 : -1, "day")
        : null;
    const time = day
        ? updatedAt.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" })
        : updatedAt.toLocaleDateString(i18n.language, { day: "numeric", month: "short" });
    // Копия чужого рецепта не распознана ИИ, но и не заполнена вручную: у неё есть importKind
    const manual = draft.origin === "manual" && !draft.importKind;
    const kind = manual ? "manual" : draft.importKind ?? (draft.source === "other" ? "ai" : "url");
    const Icon = manual ? EditIcon : kind === "url" ? LinkIcon : ImageIcon;
    const filled = draft.filledSections;

    return (
        <Tile
            className={manual ? styles.manual : styles.imported}
            icon={<span className={styles.icon}><Icon /></span>}
            title={title}
            linkDescription={filled != null ? t("drafts.progress", { filled, total: SECTION_COUNT }) : undefined}
            subtitle={(
                <>
                    <time dateTime={draft.updatedAt}>{day ? `${day}, ${time}` : time}</time>
                    {" · "}{t(`drafts.origin.${kind}`)}
                    {filled != null && (
                        <span className={styles.track} aria-hidden>
                            <span style={{ width: `${filled / SECTION_COUNT * 100}%` }} />
                        </span>
                    )}
                </>
            )}
            to={to}
            menuLabel={t("drafts.actions", { name: title })}
            menu={[
                { label: t("drafts.resume"), icon: <EditIcon />, onClick: () => navigate(to) },
                { label: t("common:delete"), icon: <DeleteIcon />, danger: true, onClick: () => onDelete(draft) },
            ]}
        />
    );
};

export default memo(DraftItem);
