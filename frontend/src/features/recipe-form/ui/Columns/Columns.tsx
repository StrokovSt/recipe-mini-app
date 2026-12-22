import type { ReactNode, Ref } from "react";

import { scrollNextOnWheel } from "@/shared/lib/scroll";

import styles from "./Columns.module.scss";

interface Column {
    id: string;
    isHidden?: boolean;
    content: ReactNode;
    // Очень широкий экран: шапка колонки (название или вкладки) и то, что под ней прокручивается
    header?: ReactNode;
    scrollRef?: Ref<HTMLDivElement>;
}

interface ColumnsProps {
    columns: Column[];
    // Компьютер: шапка общей карточки с вкладками разделов
    header?: ReactNode;
    // Что прокручивается, когда колонки сложены в одну карточку
    scrollRef?: Ref<HTMLDivElement>;
}

// Рецепт справа от обложки: на очень широком экране в две колонки, на компьютере в одной карточке,
// на планшете и телефоне просто столбиком. Разметка одна на все размеры: когда окно меняют,
// поля формы остаются на месте вместе с тем, что в них открыто и загружается
export const Columns = ({ columns, header, scrollRef }: ColumnsProps) => (
    <div className={styles.card}>
        {header && <div className={styles.header} onWheel={scrollNextOnWheel}>{header}</div>}
        <div className={styles.scroll} ref={scrollRef}>
            {columns.map(({ id, isHidden, content, header: columnHeader, scrollRef: columnRef }) => (
                <div key={id} className={styles.column} hidden={isHidden}>
                    {columnHeader && <div className={styles.header} onWheel={scrollNextOnWheel}>{columnHeader}</div>}
                    <div className={styles.content} ref={columnRef}>{content}</div>
                </div>
            ))}
        </div>
    </div>
);
