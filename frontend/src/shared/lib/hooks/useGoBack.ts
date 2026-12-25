import { useNavigate } from "react-router-dom";

// Номер записи в истории приложения: роутер считает их сам, у первой страницы 0.
// location.key не подходит: после перенаправления на первой же странице он уже не "default"
const hasPreviousPage = () => (window.history.state?.idx ?? 0) > 0;

// «Назад» внутри приложения. Страницу открыли по ссылке или из закладки — истории в приложении нет,
// и navigate(-1) увёл бы на прошлый сайт или ничего не сделал: тогда ведём на fallback (обычно главную)
export const useGoBack = (fallback: string) => {
    const navigate = useNavigate();

    return () => {
        if (hasPreviousPage()) navigate(-1);
        else navigate(fallback, { replace: true });
    };
};
