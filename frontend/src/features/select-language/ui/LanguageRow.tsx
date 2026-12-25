import { type ReactNode, useState } from "react";

import ChevronIcon from "@/shared/assets/icons/icon-chevron-right.svg?react";
import { BottomSheet } from "@/shared/ui/BottomSheet";

import styles from "./LanguageRow.module.scss";

interface LanguageRowProps {
    code: string;
    name: string;
    hint: string;
    sheetTitle: string;
    sheetSubtitle: string;
    // Список языков в шторке. close вызывают после выбора
    children: (close: () => void) => ReactNode;
}

// Строка с текущим языком; по нажатию открывает шторку со списком языков
export const LanguageRow = ({ code, name, hint, sheetTitle, sheetSubtitle, children }: LanguageRowProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const close = () => setIsOpen(false);

    return (
        <>
            <button type="button" className={styles.current} onClick={() => setIsOpen(true)}>
                <span className={styles.code}>{code}</span>
                <span className={styles.name}>{name}</span>
                <span className={styles.english}>{hint}</span>
                <ChevronIcon className={styles.mark} />
            </button>

            <BottomSheet isOpen={isOpen} onClose={close} title={sheetTitle} subtitle={sheetSubtitle}>
                {children(close)}
            </BottomSheet>
        </>
    );
};
