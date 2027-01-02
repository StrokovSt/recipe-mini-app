import { Dialog, DialogPanel } from "@headlessui/react";
import clsx from "clsx";
import { useState } from "react";

import { getTextSize, saveTextSize, type TextSize } from "../../model/textSize";
import { ReaderArticle, type ReaderArticleProps } from "./ReaderArticle";

import styles from "./RecipeReader.module.scss";

interface RecipeReaderProps extends Omit<ReaderArticleProps, "textSize" | "onTextSizeChange"> {
    isOpen: boolean;
}

// Режим чтения: рецепт одной статьёй на весь экран, без вкладок, карточек и меню.
// Это окно поверх страницы рецепта, открытое по адресу (useReader): закрывается «Назад» и по Esc, страница под ним остаётся на месте
export function RecipeReader({ isOpen, onClose, ...article }: RecipeReaderProps) {
    const [textSize, setTextSize] = useState(getTextSize);

    const changeTextSize = (size: TextSize) => {
        setTextSize(size);
        saveTextSize(size);
    };

    return (
        <Dialog open={isOpen} onClose={onClose} className={styles.root}>
            <DialogPanel transition className={clsx(styles.reader, styles[textSize])}>
                <ReaderArticle {...article} textSize={textSize} onTextSizeChange={changeTextSize} onClose={onClose} />
            </DialogPanel>
        </Dialog>
    );
}
