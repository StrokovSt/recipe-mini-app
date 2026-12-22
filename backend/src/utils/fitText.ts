// Обрезать до max символов по границе слова: «Очень длинное назв» → «Очень длинное…»
export function clipText(text: string, max: number): string {
    if (text.length <= max) return text;

    const cut = text.slice(0, max - 1);
    const space = cut.lastIndexOf(" ");
    // Одно слово длиннее половины предела режем как есть
    return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

// Разбить на части не длиннее max, ничего не теряя: по концу предложения, иначе по пробелу
export function splitText(text: string, max: number): string[] {
    const parts: string[] = [];
    let rest = text.trim();

    while (rest.length > max) {
        const head = rest.slice(0, max);
        const sentence = Math.max(...[". ", "! ", "? ", "\n"].map((end) => head.lastIndexOf(end)));
        const space = head.lastIndexOf(" ");
        const end = sentence > 0 ? sentence + 1 : space > 0 ? space : max;

        parts.push(rest.slice(0, end).trim());
        rest = rest.slice(end).trim();
    }

    return [...parts, rest].filter(Boolean);
}
