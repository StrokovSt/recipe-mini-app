// Черновики, последние правки которых ещё не дошли до сервера: форму закрыли, пока не было связи.
// Функция досохраняет черновик и отвечает, получилось ли
const pendingSaves = new Map<string, () => Promise<boolean>>();

export const setPendingSave = (id: string, save: () => Promise<boolean>) => pendingSaves.set(id, save);

export const clearPendingSave = (id: string) => pendingSaves.delete(id);

// Перед открытием черновика: иначе с сервера придёт версия без последних правок, а потом они перезапишут новые
export async function flushPendingSave(id: string) {
    const save = pendingSaves.get(id);
    if (save && !(await save())) throw new Error("Network Error");
}
