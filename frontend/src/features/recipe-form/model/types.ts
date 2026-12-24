import type { DraftOrigin, ParsedRecipe } from "@recipe/common";

import type { RecipeFormValues } from "./schema";

// Откуда рецепт, если его распознал ИИ; без него «other» и пустая ссылка
export type RecipeFormSource = Pick<ParsedRecipe, "source" | "sourceUrl" | "sourceImage">;

export type FormSectionId = "main" | "ingredients" | "steps";

// Поле формы, к которому ведёт пустое место в предпросмотре (data-field). У ингредиентов и шагов — первое поле раздела
export type FormFieldId = "title" | "description" | "time" | "tags" | "nutrition" | "ingredients" | "steps";

// Форма или предпросмотр рецепта
export type EditorView = "edit" | "preview";

export interface EditorScreen {
    section: FormSectionId;
    view: EditorView;
}

// Чем закончилось сохранение. leave уходит со страницы так, чтобы «Назад» не вернула в сохранённую форму
export interface SubmitCallbacks {
    leave: (go: () => void) => void;
    onError: (error: unknown) => void;
}

// Черновик, в который форма сохраняется сама. id нет, пока черновик не создан
export interface RecipeFormDraft {
    id?: string;
    origin: DraftOrigin;
    // Черновик только что создан импортом, без действия пользователя: при уходе спрашиваем даже без правок
    isImported?: boolean;
}

// Что лежит в черновике на сервере
export interface RecipeDraftData {
    values: RecipeFormValues;
    sourceUrl: string;
    sourceImage?: string | null;
}

export interface RecipeFormProps {
    // Заголовок и подзаголовок в шапке страницы
    title: string;
    subtitle?: string;
    defaultValues?: Partial<RecipeFormValues>;
    submitLabel?: string;
    // onError — сохранить не удалось: форма объяснит это в окне
    onSubmit?: (values: RecipeFormValues, callbacks: SubmitCallbacks) => void;
    isPending?: boolean;
    source?: RecipeFormSource;
    // Фото, с которого распознали рецепт: файл с этого устройства или ссылка из черновика
    sourceImage?: File | string | null;
    // Только для нового рецепта: форма автоматически сохраняется в черновик
    draft?: RecipeFormDraft;
}

// Состояние роутера при переходе с импорта на форму создания, если черновик создать не удалось
export interface RecipeDraftState {
    parsed?: ParsedRecipe;
    sourceImage?: File;
    // Переход с импорта в созданный черновик
    isImported?: boolean;
}
