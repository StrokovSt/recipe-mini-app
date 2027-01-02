// Сколько места занимает полоса прокрутки: на компьютере с мышью около 10px, на телефоне и макбуке 0.
// Из CSS этого не узнать, поэтому кладём в переменную. По ней поле справа становится уже ровно на полосу (stable-scroll.scss).
// Меряем то самое место, которое браузер оставляет под полосу по scrollbar-gutter.
// Замер остаётся на странице: полосы могут стать тонкими поверх содержимого и вернуться, пока она открыта,
// и со старым числом поле справа было бы уже левого.
// Содержимое выше самого замера: когда полосы возвращаются, Chrome пересчитывает только то, что правда прокручивается
export const initScrollbarWidth = () => {
    const probe = document.createElement("div");
    probe.ariaHidden = "true";
    probe.style.cssText = "position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;width:100px;height:10px;overflow:hidden auto;scrollbar-gutter:stable";
    const content = probe.appendChild(document.createElement("div"));
    content.style.height = "20px";
    document.body.append(probe);

    const measure = () => {
        const width = probe.offsetWidth - content.offsetWidth;
        document.documentElement.style.setProperty("--size-scrollbar-gutter", `${width}px`);
    };
    measure();
    new ResizeObserver(measure).observe(content);
};
