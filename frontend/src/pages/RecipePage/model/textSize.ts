import { storage } from "@/shared/lib/storage";

// Размер текста в режиме чтения, сами размеры — в RecipeReader.module.scss. Помним на устройстве: у телефона и компьютера он свой
export const TEXT_SIZES = ["smallest", "smaller", "small", "normal", "large", "huge"] as const;

export type TextSize = (typeof TEXT_SIZES)[number];

const STORAGE_KEY = "readerTextSize";

export const getTextSize = (): TextSize => {
    const saved = storage.get(STORAGE_KEY);
    return TEXT_SIZES.find((size) => size === saved) ?? "normal";
};

export const saveTextSize = (size: TextSize) => storage.set(STORAGE_KEY, size);
