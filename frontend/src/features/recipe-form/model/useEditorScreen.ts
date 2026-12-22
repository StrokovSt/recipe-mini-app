import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { EditorScreen } from "./types";

// Экран редактора в записи истории: сколько наших записей под ним и что показано
interface ScreenEntry extends EditorScreen {
    depth: number;
}

const HISTORY_KEY = "recipeEditor";
const START: ScreenEntry = { section: null, view: "edit", depth: 0 };

const readEntry = (): ScreenEntry => window.history.state?.[HISTORY_KEY] ?? START;

// Глубина экрана: на телефоне раздел открывается поверх обзора, просмотр и сверка везде поверх формы
const getDepth = ({ section, view }: EditorScreen, isPhone: boolean) =>
    (isPhone && section ? 1 : 0) + (view === "edit" ? 0 : 1);

// Раздел и просмотр лежат в истории браузера: системная «Назад» на телефоне возвращает
// на экран выше, а не выбрасывает из формы. Пишем мимо роутера, как useCloseOnBack: адрес не меняется,
// и для роутера это та же страница. После перезагрузки открывается тот же экран
export const useEditorScreen = (isPhone: boolean) => {
    const [entry, setEntry] = useState(readEntry);
    const [routeIndex] = useState(() => window.history.state?.idx);
    // Что сделать, когда история вернётся на нужную запись: history.go срабатывает не сразу
    const afterBackRef = useRef<(() => void) | null>(null);

    const write = (next: ScreenEntry, method: "pushState" | "replaceState") => {
        window.history[method]({ ...window.history.state, [HISTORY_KEY]: next }, "");
        setEntry(next);
    };

    const goBackTo = (depth: number, then: () => void) => {
        const steps = readEntry().depth - depth;
        if (steps <= 0) return then();
        afterBackRef.current = then;
        window.history.go(-steps);
    };

    const open = (screen: EditorScreen) => {
        const depth = getDepth(screen, isPhone);
        if (depth > readEntry().depth) write({ ...screen, depth: readEntry().depth + 1 }, "pushState");
        else goBackTo(depth, () => write({ ...screen, depth }, "replaceState"));
    };

    const handlePopState = useEffectEvent(() => {
        // Ушли на другую страницу. Если роутер переспросит и вернёт сюда, экран останется прежним
        if (window.history.state?.idx !== routeIndex) return;

        const then = afterBackRef.current;
        afterBackRef.current = null;
        if (then) then();
        else setEntry(readEntry());
    });

    useEffect(() => {
        window.addEventListener("popstate", handlePopState);
        return () => window.removeEventListener("popstate", handlePopState);
    }, []);

    return {
        section: entry.section,
        view: entry.view,
        open,
        // Есть ли куда вернуться внутри редактора
        canGoBack: entry.depth > 0,
        back: () => window.history.back(),
        // Убирает экраны редактора из истории и потом уходит: «Назад» со следующей страницы не вернёт в форму
        leave: (go: () => void) => goBackTo(0, go),
    };
};
