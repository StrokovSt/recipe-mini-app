interface Section {
    name: string;
    baseKey: string | null;
}

const normalize = (name: string) => name.trim().toLowerCase();

// Один и тот же раздел или тег у разных людей: одинаковое название или базовый на разных языках («Супы» и «Soups»)
export const isSameSection = (a: Section, b: Section) =>
    normalize(a.name) === normalize(b.name) || (a.baseKey !== null && a.baseKey === b.baseKey);
