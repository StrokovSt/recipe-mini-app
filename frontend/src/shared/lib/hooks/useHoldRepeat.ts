import { type MouseEvent, type PointerEvent, useCallback, useEffect, useRef } from "react";

// Сколько держать кнопку, чтобы действие начало повторяться, и как часто оно повторяется
const HOLD_MS = 400;
const REPEAT_MS = 100;

// Кнопка, которую можно держать: одно нажатие — одно действие, пока держат — действие повторяется.
// Обработчики кладём на саму кнопку. disabled останавливает повтор: дошли до предела
export function useHoldRepeat(action: () => void, disabled: boolean) {
    const actionRef = useRef(action);
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const isRepeatedRef = useRef(false);

    useEffect(() => {
        actionRef.current = action;
    }, [action]);

    const stop = useCallback(() => clearTimeout(timerRef.current), []);

    useEffect(() => {
        if (disabled) stop();
    }, [disabled, stop]);
    useEffect(() => stop, [stop]);

    const repeat = () => {
        isRepeatedRef.current = true;
        timerRef.current = setTimeout(repeat, REPEAT_MS);
        actionRef.current();
    };

    return {
        onPointerDown: ({ button }: PointerEvent) => {
            if (button !== 0) return;
            stop();
            isRepeatedRef.current = false;
            timerRef.current = setTimeout(repeat, HOLD_MS);
        },
        onPointerUp: stop,
        onPointerLeave: stop,
        onPointerCancel: stop,
        // Отпустили после повторов — браузер присылает ещё и обычное нажатие, оно лишнее. С клавиатуры (detail 0) держать нельзя
        onClick: ({ detail }: MouseEvent) => {
            if (!isRepeatedRef.current || detail === 0) action();
        },
    };
}
