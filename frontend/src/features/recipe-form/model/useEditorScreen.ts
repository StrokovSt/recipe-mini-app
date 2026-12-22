import { useEffect, useEffectEvent, useRef, useState } from "react";

import { animateScreenChange } from "@/shared/lib/animations";

import type { EditorScreen } from "./types";

// Экран редактора в записи истории: сколько наших записей под ним и что показано
interface ScreenEntry extends EditorScreen {
    depth: number;
}

const HISTORY_KEY = "editorScreen";
const START: ScreenEntry = { section: "main", view: "edit", depth: 0 };

const readEntry = (): ScreenEntry => window.history.state?.[HISTORY_KEY] ?? START;

// Глубина экрана: просмотр открывается поверх формы. Разделы — вкладки, они сменяют друг друга
const getDepth = ({ view }: EditorScreen) => (view === "edit" ? 0 : 1);

// Раздел и просмотр лежат в истории браузера: системная «Назад» возвращает из просмотра в форму,
// а не выбрасывает из неё. Пишем мимо роутера, как useCloseOnBack: адрес не меняется,
// и для роутера это та же страница. После перезагрузки открывается тот же экран
export const useEditorScreen = () => {
    const [entry, setEntry] = useState(readEntry);
    const [routeIndex] = useState(() => window.history.state?.idx);
    // Что сделать, когда история вернётся на нужную запись: history.go срабатывает не сразу
    const afterBackRef = useRef<(() => void) | null>(null);

    // Форма и предпросмотр плавно сменяют друг друга, разделы формы переключаются сразу
    const show = (next: ScreenEntry, isInstant = next.view === entry.view) => {
        if (isInstant) setEntry(next);
        else animateScreenChange(() => setEntry(next));
    };

    const write = (next: ScreenEntry, method: "pushState" | "replaceState", isInstant?: boolean) => {
        window.history[method]({ ...window.history.state, [HISTORY_KEY]: next }, "");
        show(next, isInstant);
    };

    const goBackTo = (depth: number, then: () => void) => {
        const steps = readEntry().depth - depth;
        if (steps <= 0) return then();
        afterBackRef.current = then;
        window.history.go(-steps);
    };

    // isInstant — показать без перехода: например, чтобы сразу прокрутить к ошибке
    const open = (screen: EditorScreen, isInstant?: boolean) => {
        const depth = getDepth(screen);
        if (depth > readEntry().depth) write({ ...screen, depth: readEntry().depth + 1 }, "pushState", isInstant);
        else goBackTo(depth, () => write({ ...screen, depth }, "replaceState", isInstant));
    };

    const handlePopState = useEffectEvent(() => {
        // Ушли на другую страницу. Если роутер переспросит и вернёт сюда, экран останется прежним
        if (window.history.state?.idx !== routeIndex) return;

        const then = afterBackRef.current;
        afterBackRef.current = null;
        if (then) then();
        else show(readEntry());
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
