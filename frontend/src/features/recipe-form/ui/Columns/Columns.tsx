import type { ReactNode, Ref } from "react";

import styles from "./Columns.module.scss";

interface Column {
    id: string;
    isHidden?: boolean;
    content: ReactNode;
    // Очень широкий экран: переключатель внутри колонки и то, что под ним прокручивается
    tabs?: ReactNode;
    scrollRef?: Ref<HTMLDivElement>;
}

interface ColumnsProps {
    columns: Column[];
    // Компьютер: переключатель разделов над содержимым
    tabs?: ReactNode;
    // Что прокручивается, когда колонки сложены в одну карточку
    scrollRef?: Ref<HTMLDivElement>;
}

// Рецепт справа от обложки: на очень широком экране в две колонки, на компьютере в одной карточке,
// на планшете и телефоне просто столбиком. Разметка одна на все размеры: когда окно меняют,
// поля формы остаются на месте вместе с тем, что в них открыто и загружается
export const Columns = ({ columns, tabs, scrollRef }: ColumnsProps) => (
    <div className={styles.card}>
        <div className={styles.scroll} ref={scrollRef}>
            {tabs && <div className={styles.tabs}>{tabs}</div>}
            {columns.map(({ id, isHidden, content, tabs: columnTabs, scrollRef: columnRef }) => (
                <div key={id} className={styles.column} hidden={isHidden}>
                    <div className={styles.content} ref={columnRef}>
                        {columnTabs && <div className={styles.tabs}>{columnTabs}</div>}
                        {content}
                    </div>
                </div>
            ))}
        </div>
    </div>
);
