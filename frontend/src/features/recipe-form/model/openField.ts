import type { FormFieldId } from "./types";

// Поля помечены data-field. Свёрнутый список («Теги», «КБЖУ») раскрываем. Курсор ставим только с мышью:
// на телефоне сразу выехала бы клавиатура и закрыла форму
export const openField = (id: FormFieldId) => {
    const field = Array.from(document.querySelectorAll<HTMLElement>(`[data-field="${id}"]`)).find((el) => el.checkVisibility());
    if (!field) return;

    field.querySelector<HTMLElement>(':scope > button[aria-expanded="false"]')?.click();
    field.scrollIntoView({ block: "center" });
    if (matchMedia("(pointer: coarse)").matches) return;
    // В следующем кадре: раскрытый список ещё только становится доступным
    const input = field.querySelector<HTMLElement>('input:not([type="file"]), textarea');
    requestAnimationFrame(() => input?.focus({ preventScroll: true }));
};
