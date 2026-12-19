// Тексты уходят с parse_mode: "HTML": всё, что пришло извне (название рецепта, имя), экранируем
export const escapeHtml = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
