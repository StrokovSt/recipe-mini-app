// Сколько места занимает полоса прокрутки: на компьютере с мышью около 10px, на телефоне и макбуке 0.
// Из CSS этого не узнать, поэтому кладём в переменную. По ней поле справа становится уже ровно на полосу (stable-scroll.scss)
export const initScrollbarWidth = () => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;width:100px;height:100px;overflow:scroll";
    document.body.append(probe);
    const width = probe.offsetWidth - probe.clientWidth;
    probe.remove();
    document.documentElement.style.setProperty("--size-scrollbar-gutter", `${width}px`);
};
