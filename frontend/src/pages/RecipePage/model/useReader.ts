import { useLocation, useNavigate } from "react-router-dom";

const PARAM = "read";

const isReading = (search: string) => new URLSearchParams(search).has(PARAM);

// Режим чтения записан в адресе рецепта (?read): после перезагрузки он открыт, а «Назад» закрывает его и оставляет рецепт.
// Страница под ним та же, её прокрутка и отметки на месте
export function useReader() {
    const { search, state } = useLocation();
    const navigate = useNavigate();

    // Второе нажатие подряд приходит, когда адрес уже сменился, а страница ещё прежняя: смотрим на сам адрес
    const open = () => {
        if (isReading(window.location.search)) return;
        const params = new URLSearchParams(search);
        params.set(PARAM, "1");
        navigate({ search: params.toString() }, { state: { ...state, fromRecipe: true } });
    };

    const close = () => {
        if (!isReading(window.location.search)) return;
        if ((state as { fromRecipe?: boolean } | null)?.fromRecipe) {
            navigate(-1);
            return;
        }
        // Открыли сразу по ссылке: за этой записью истории рецепта нет
        const params = new URLSearchParams(search);
        params.delete(PARAM);
        navigate({ search: params.toString() }, { replace: true, state });
    };

    return { isOpen: isReading(search), open, close };
}
