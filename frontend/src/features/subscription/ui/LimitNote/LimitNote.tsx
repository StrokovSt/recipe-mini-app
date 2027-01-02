import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { MonthlyImports } from "@recipe/common";

import { RegularButton } from "@/shared/ui/Buttons";

import { canBuy } from "../../lib/canBuy";
import { formatRenewal } from "../../lib/formatRenewal";
import { PlusSheet } from "../PlusSheet/PlusSheet";

import styles from "./LimitNote.module.scss";

// Распознавания на месяц закончились: стоит на месте поля для ссылки
export const LimitNote = ({ imports }: { imports: MonthlyImports }) => {
    const { t, i18n } = useTranslation("subscription");
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className={styles.note} role="status">
            <p>
                <strong>{t("limit.title", { limit: imports.limit })}</strong>
                {t("limit.text", { date: formatRenewal(imports.renewsAt, i18n.language), limit: imports.limit })}
            </p>
            {canBuy() && (
                <>
                    <RegularButton type="button" label={t("limit.buy")} onClick={() => setIsOpen(true)} />
                    <PlusSheet isOpen={isOpen} onClose={() => setIsOpen(false)} />
                </>
            )}
        </div>
    );
};
