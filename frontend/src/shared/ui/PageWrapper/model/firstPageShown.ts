// Первая страница готова: котик ушёл, главное изображение загрузилось. После этого можно грузить
// второстепенное, не отбирая сеть у контента
let resolveFirstPageShown: () => void = () => {};

export const firstPageShown = new Promise<void>((resolve) => {
    resolveFirstPageShown = resolve;
});

export const markFirstPageShown = () => resolveFirstPageShown();
